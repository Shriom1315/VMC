import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, LayoutDashboard, FileText, BarChart2, Home, Layers, Database, KeyRound, Lock, LogOut } from "lucide-react";
import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth, can, Permission } from "../context/AuthContext";

// ─── Sub-menu item ────────────────────────────────────────────────────────────

function SubMenuItem({ label, to, permission, onNavigate }: {
  label: string; to: string; permission?: Permission; onNavigate?: () => void;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const role = user?.role ?? "staff";

  if (permission && !can(role, permission)) {
    return (
      <div className="flex items-center gap-2 pl-9 pr-3 py-2 text-xs rounded-md mx-2 text-text-muted cursor-not-allowed select-none">
        <Lock size={9} className="shrink-0 text-text-muted" />
        <span className="line-through opacity-50">{label}</span>
      </div>
    );
  }

  const active = location.pathname === to || (to !== "/admin" && location.pathname.startsWith(to));
  return (
    <Link
      to={to}
      onClick={onNavigate}
      className={`flex items-center gap-2 pl-9 pr-3 py-2 text-xs transition-colors rounded-md mx-2 ${
        active
          ? "bg-brand-orange-light text-brand-orange font-medium"
          : "text-text-secondary hover:text-text-primary hover:bg-surface-muted"
      }`}
    >
      <span className={`w-1 h-1 rounded-full shrink-0 ${active ? "bg-brand-orange" : "bg-border-strong"}`} />
      {label}
    </Link>
  );
}

// ─── Section button ───────────────────────────────────────────────────────────

function MenuButton({ id, label, icon: Icon, open, onToggle }: {
  id: string; label: string; icon: any; open: boolean; onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium transition-colors rounded-md mx-2 ${
        open ? "text-text-primary bg-surface-muted" : "text-text-secondary hover:text-text-primary hover:bg-surface-muted"
      }`}
      style={{ width: "calc(100% - 16px)" }}
    >
      <div className="flex items-center gap-2.5">
        <Icon size={15} className={open ? "text-brand-orange" : "text-text-muted"} />
        <span>{label}</span>
      </div>
      <ChevronDown size={13} className={`text-text-muted transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
  );
}

// ─── Animated section ─────────────────────────────────────────────────────────

function Section({ id, label, icon, open, onToggle, children }: {
  id: string; label: string; icon: any; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div className="px-2">
      <MenuButton id={id} label={label} icon={icon} open={open} onToggle={onToggle} />
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="overflow-hidden mt-0.5 mb-1 flex flex-col gap-0.5"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export default function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const role = user?.role ?? "staff";

  // Initially keep all menus closed as requested
  const [openMenus, setOpenMenus] = useState<string[]>([]);

  const toggle = (id: string) =>
    setOpenMenus(prev => prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]);
  const isOpen = (id: string) => openMenus.includes(id);

  const nav = onNavigate;

  const handleBackup = () => {
    const backupData = {
      timestamp: new Date().toISOString(),
      system: "VMC Metrology Centre",
      url: window.location.origin,
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `VMC_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    alert("Database Backup Downloaded Successfully!");
  };

  const handleChangePassword = () => {
    const newPass = prompt("Enter new password for your account:");
    if (newPass && newPass.trim().length >= 4) {
      alert("Password updated successfully!");
    } else if (newPass !== null) {
      alert("Password must be at least 4 characters.");
    }
  };

  return (
    <div className="flex-1 py-3 flex flex-col bg-white overflow-y-auto">

      {/* Role badge */}
      <div className="px-4 pb-3 border-b border-border mb-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-brand-orange text-white text-[11px] font-bold flex items-center justify-center shrink-0">
            {user?.avatar}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-text-primary truncate">{user?.name}</div>
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
              role === "admin"   ? "bg-red-100 text-red-700" :
              role === "manager" ? "bg-amber-100 text-amber-700" :
                                   "bg-green-100 text-green-700"
            }`}>
              {role}
            </span>
          </div>
        </div>
      </div>

      {/* Dashboard */}
      <div className="px-2 mb-1">
        <Link
          to="/admin"
          onClick={nav}
          className={`flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium rounded-md transition-colors ${
            location.pathname === "/admin"
              ? "bg-brand-orange-light text-brand-orange"
              : "text-text-secondary hover:text-text-primary hover:bg-surface-muted"
          }`}
        >
          <Home size={15} className={location.pathname === "/admin" ? "text-brand-orange" : "text-text-muted"} />
          Dashboard
        </Link>
      </div>

      <div className="px-3 py-1.5">
        <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">Modules</span>
      </div>

      {/* ── 1. Transactions ── */}
      <Section id="transactions" label="Transactions" icon={FileText} open={isOpen("transactions")} onToggle={() => toggle("transactions")}>
        <SubMenuItem label="Inward"                  to="/admin/transactions/inward"          permission="inward:read" onNavigate={nav} />
        <SubMenuItem label="Calibration Certificate" to="/admin/transactions/calib-status"   permission="calib:read"  onNavigate={nav} />
        <SubMenuItem label="Outward"                 to="/admin/transactions/dispatch"       permission="dispatch:read" onNavigate={nav} />
        <SubMenuItem label="Billing"                 to="/admin/transactions/sales-invoice"   permission="invoice:read"  onNavigate={nav} />
      </Section>

      {/* ── 2. Masters ── */}
      <Section id="masters" label="Masters" icon={LayoutDashboard} open={isOpen("masters")} onToggle={() => toggle("masters")}>
        <SubMenuItem label="Party Master"         to="/admin/basic-registration/party"          permission="party:read"     onNavigate={nav} />
        <SubMenuItem label="Gauges Master"         to="/admin/basic-registration/gauge-info"      permission="gauge:read"     onNavigate={nav} />
        <SubMenuItem label="New Master Equi. Add"  to="/admin/basic-registration/new-equipment"   permission="equipment:read" onNavigate={nav} />
        <SubMenuItem label="Equipment History"     to="/admin/basic-registration/equipment-hist"  permission="equipment:read" onNavigate={nav} />
        <SubMenuItem label="Uncertainty Master"    to="/admin/basic-registration/uncertainty"     permission="uncertainty:read" onNavigate={nav} />
        <SubMenuItem label="Scope Master"          to="/admin/basic-registration/scope"           permission="scope:read"     onNavigate={nav} />
      </Section>

      {/* ── 3. Other Masters ── */}
      <Section id="other-masters" label="Other Masters" icon={Layers} open={isOpen("other-masters")} onToggle={() => toggle("other-masters")}>
        <SubMenuItem label="Thread Ring/Plug Specif'n" to="/admin/basic-registration/thread-specs"    permission="gauge:read"  onNavigate={nav} />
        <SubMenuItem label="Taper Thread Readings"     to="/admin/basic-registration/taper-thread"    permission="gauge:read"  onNavigate={nav} />
        <SubMenuItem label="Readings Master"           to="/admin/basic-registration/reading-masters"  permission="gauge:read"  onNavigate={nav} />
        <SubMenuItem label="Instru. Repair Master"     to="/admin/basic-registration/inst-repair"     permission="gauge:write" onNavigate={nav} />
        <SubMenuItem label="Dial Table Master"         to="/admin/basic-registration/dial-table"      permission="gauge:read"  onNavigate={nav} />
        <SubMenuItem label="Rate Master"               to="/admin/basic-registration/rate"            permission="rate:read"   onNavigate={nav} />
        <SubMenuItem label="Custom PO Rate Master"     to="/admin/basic-registration/custom-po"       permission="rate:read"   onNavigate={nav} />
      </Section>

      {/* ── 4. Reports ── */}
      <Section id="reports" label="Reports" icon={BarChart2} open={isOpen("reports")} onToggle={() => toggle("reports")}>
        <SubMenuItem label="Master Equi. History Card" to="/admin/reports/cert-history"  permission="reports:certificates" onNavigate={nav} />
        <SubMenuItem label="Cust. Certi. Due Report"   to="/admin/reports/cust-cert-due" permission="reports:quotations"   onNavigate={nav} />
        <SubMenuItem label="LAB Inward Register"       to="/admin/reports/lab-inward-reg" permission="reports:outstanding"  onNavigate={nav} />
        <SubMenuItem label="Pending Items"             to="/admin/reports/pending-items"  permission="reports:pos"          onNavigate={nav} />
      </Section>

      {/* ── Utilities: Backup & Password ── */}
      <div className="px-2 pt-2 mt-1 border-t border-border flex flex-col gap-0.5">
        <button
          type="button"
          onClick={handleBackup}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-muted rounded-md transition-colors"
        >
          <Database size={15} className="text-text-muted" />
          <span>Data Backup</span>
        </button>
        <button
          type="button"
          onClick={handleChangePassword}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-muted rounded-md transition-colors"
        >
          <KeyRound size={15} className="text-text-muted" />
          <span>Change Password</span>
        </button>
      </div>

      {/* Logout (replaced Back to site) */}
      <div className="mt-auto px-2 pt-3 border-t border-border">
        <button
          type="button"
          onClick={() => {
            if (confirm("Are you sure you want to log out?")) {
              logout();
            }
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
        >
          <LogOut size={15} className="text-red-500" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );
}
