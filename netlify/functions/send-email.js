const nodemailer = require("nodemailer");

exports.handler = async (event, context) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "OK" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Method not allowed" }),
    };
  }

  const gmailUser = (process.env.GMAIL_USER || "").trim();
  const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").trim().replace(/\s+/g, "");

  if (!gmailUser || !gmailPass || gmailUser.includes("your-email")) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({
        error: "GMAIL_USER and GMAIL_APP_PASSWORD are not configured in Netlify Site configuration -> Environment variables!",
      }),
    };
  }

  try {
    let rawBody = event.body || "{}";
    if (event.isBase64Encoded) {
      rawBody = Buffer.from(rawBody, "base64").toString("utf-8");
    }
    const body = JSON.parse(rawBody);
    const { to, subject, html, attachments, isContactInquiry } = body;

    if (!isContactInquiry) {
      const authHeader = event.headers?.authorization || event.headers?.Authorization || "";
      const supabaseUrl = process.env.VITE_SUPABASE_URL;
      const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
      if (!authHeader.startsWith("Bearer ") || !supabaseUrl || !supabaseAnonKey) {
        return { statusCode: 401, headers, body: JSON.stringify({ error: "Authentication required" }) };
      }
      const authRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { Authorization: authHeader, apikey: supabaseAnonKey },
      });
      if (!authRes.ok) {
        return { statusCode: 401, headers, body: JSON.stringify({ error: "Invalid or expired session token" }) };
      }
    }

    if (!to || !subject || !html) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: "Missing required parameters (to, subject, html)" }),
      };
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });

    const mailOptions = {
      from: `"Vikramaditya Metrology" <${gmailUser}>`,
      to: isContactInquiry ? gmailUser : to,
      subject,
      html,
    };

    if (Array.isArray(attachments) && attachments.length > 0) {
      mailOptions.attachments = attachments.map((att) => ({
        filename: att.filename,
        content: Buffer.from(att.content, "base64"),
        contentType: att.type || "application/pdf",
      }));
    }

    await transporter.sendMail(mailOptions);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ success: true, message: `Email sent to ${to}` }),
    };
  } catch (err) {
    console.error("Netlify Gmail SMTP Send Error:", err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message || "Failed to send email via Netlify" }),
    };
  }
};
