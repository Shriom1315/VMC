/**
 * Supabase Edge Function — manage-users
 * Provisions, updates role, and activates/deactivates Supabase Auth accounts
 * synchronized with `app_users`. Requires caller to hold an `admin` or `manager` JWT.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get("Authorization") ?? "";

    if (!supabaseUrl || !serviceKey || !authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const token = authHeader.replace("Bearer ", "").trim();
    const { data: { user: caller }, error: callerErr } = await adminClient.auth.getUser(token);
    if (callerErr || !caller) {
      return new Response(JSON.stringify({ error: "Invalid session" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerRole = (caller.user_metadata?.role as string) || "staff";
    if (callerRole !== "admin" && callerRole !== "manager") {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === "create") {
      const { name, email, password, role } = body;
      if (!name || !email || !password || password.length < 6) {
        return new Response(JSON.stringify({ error: "Name, email, and password (min 6 chars) are required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (callerRole === "manager" && role !== "staff") {
        return new Response(JSON.stringify({ error: "Managers can only create staff accounts" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name, role },
      });
      if (createErr) throw createErr;

      const { error: dbErr } = await adminClient.from("app_users").insert({
        id: created.user.id,
        name,
        email,
        role,
        status: "active",
        created_by: callerRole,
      });
      if (dbErr) throw dbErr;

      return new Response(JSON.stringify({ success: true, id: created.user.id }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_role") {
      const { id, role } = body;
      if (callerRole === "manager" && role !== "staff") {
        return new Response(JSON.stringify({ error: "Managers can only assign staff role" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: authErr } = await adminClient.auth.admin.updateUserById(id, {
        user_metadata: { role },
      });
      if (authErr) throw authErr;
      const { error: dbErr } = await adminClient.from("app_users").update({ role }).eq("id", id);
      if (dbErr) throw dbErr;
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_status") {
      const { id, status } = body;
      const banDuration = status === "inactive" ? "876000h" : "none";
      const { error: authErr } = await adminClient.auth.admin.updateUserById(id, {
        ban_duration: banDuration,
      });
      if (authErr) throw authErr;
      const { error: dbErr } = await adminClient.from("app_users").update({ status }).eq("id", id);
      if (dbErr) throw dbErr;
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unsupported action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message ?? "Internal error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
