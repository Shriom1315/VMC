import { ReactNode, useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Menu } from "lucide-react";
import { Link, Routes, Route, useLocation, Navigate } from "react-router-dom";
import AdminSidebar from "./AdminSidebar";
import AdminDashboardHome from "../pages/admin/AdminDashboardHome";
import PartyRegistrationPage from "../pages/admin/PartyRegistrationPage";
import CalibrationStatusPage from "../pages/admin/CalibrationStatusPage";
import DispatchPage from "../pages/admin/DispatchPage";
import SalesInvoicePage from "../pages/admin/SalesInvoicePage";
import ReceiptPage from "../pages/admin/ReceiptPage";
import UserManagementPage from "../pages/admin/UserManagementPage";
import CertificateHistoryPage from "../pages/admin/reports/CertificateHistoryPage";
import MasterEquipmentHistoryCardPage from "../pages/admin/reports/MasterEquipmentHistoryCardPage";
import CustomerCertDueReportPage from "../pages/admin/reports/CustomerCertDueReportPage";
import LabInwardRegisterPage from "../pages/admin/reports/LabInwardRegisterPage";
import PendingItemsReportPage from "../pages/admin/reports/PendingItemsReportPage";
import OutstandingPage from "../pages/admin/reports/OutstandingPage";
import LedgerPage from "../pages/admin/reports/LedgerPage";
import GSTReportPage from "../pages/admin/reports/GSTReportPage";
import TotalQuotationsPage from "../pages/admin/reports/TotalQuotationsPage";
import TotalPOsPage from "../pages/admin/reports/TotalPOsPage";
import QuotationPage from "../pages/QuotationPage";
import PurchaseOrderPage from "../pages/PurchaseOrderPage";
import MaterialInwardPage from "../pages/MaterialInwardPage";
import GaugeInfoPage from "../pages/admin/GaugeInfoPage";
import EquipmentHistoryPage from "../pages/admin/EquipmentHistoryPage";
import NewEquipmentPage from "../pages/admin/NewEquipmentPage";
import ScopeRegistrationPage from "../pages/admin/ScopeRegistrationPage";
import UncertaintyRegPage from "../pages/admin/UncertaintyRegPage";
import RateRegisterPage from "../pages/admin/RateRegisterPage";
import CustomPORatePage from "../pages/admin/CustomPORatePage";
import FirmCreationPage from "../pages/admin/FirmCreationPage";
import InstrumentRepairPage from "../pages/admin/InstrumentRepairPage";
import ThreadSpecPage from "../pages/admin/ThreadSpecPage";
import TaperThreadPage from "../pages/admin/TaperThreadPage";
import ReadingMastersPage from "../pages/admin/ReadingMastersPage";
import DialTablePage from "../pages/admin/DialTablePage";
import EmployeesPage from "../pages/admin/EmployeesPage";
import BulkDataImportPage from "../pages/admin/BulkDataImportPage";
import { useAuth, can, Permission } from "../context/AuthContext";

function Breadcrumb() {
  const location = useLocation();
  const parts = location.pathname.replace("/admin", "").split("/").filter(Boolean);
  const labels = parts.map(p => p.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()));

  return (
    <div className="flex items-center gap-1.5 text-xs text-text-secondary">
      <Link to="/admin" className="hover:text-text-primary transition-colors">Dashboard</Link>
      {labels.map((label, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span className="text-border-strong">/</span>
          <span className={i === labels.length - 1 ? "text-text-primary font-medium" : ""}>{label}</span>
        </span>
      ))}
    </div>
  );
}

export default function AdminLayout() {
  const location = useLocation();
  // Desktop (>=768px): open by default. Mobile (<768px): closed by default.
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    if (typeof window !== "undefined") {
      return window.innerWidth >= 768;
    }
    return true;
  });

  // Automatically close sidebar when navigating to a new page on mobile
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, [location.pathname]);

  const { user } = useAuth();
  const role = user?.role ?? "staff";
  const guard = (permission: Permission, element: ReactNode) =>
    can(role, permission) ? element : <Navigate to="/unauthorized" replace />;

  const roleBadgeColor = {
    admin:   "bg-red-100 text-red-700",
    manager: "bg-amber-100 text-amber-700",
    staff:   "bg-green-100 text-green-700",
  }[user?.role ?? "staff"];

  return (
    <div className="h-screen print:h-auto flex font-sans overflow-hidden print:overflow-visible bg-surface-subtle text-text-primary">

      {/* ── Sidebar — fixed overlay on mobile, inline on desktop ── */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            {/* Backdrop — only on mobile */}
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="print:hidden fixed inset-0 bg-black/50 z-30 md:hidden"
              onClick={() => setSidebarOpen(false)}
            />

            {/* Sidebar panel */}
            <motion.div
              key="sidebar"
              initial={{ x: -256, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -256, opacity: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="print:hidden fixed md:relative inset-y-0 left-0 w-64 bg-white border-r border-border flex flex-col shrink-0 overflow-y-auto z-40"
            >
              <div className="px-4 py-4 border-b border-border flex items-center justify-between">
                <Link to="/" className="text-sm font-semibold text-text-primary hover:text-brand-orange transition-colors">
                  Vikramaditya Metrology
                </Link>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="md:hidden text-text-muted hover:text-text-primary transition-colors p-1 rounded hover:bg-surface-muted"
                  aria-label="Close sidebar"
                >
                  ✕
                </button>
              </div>
              <AdminSidebar onNavigate={() => {
                if (window.innerWidth < 768) setSidebarOpen(false);
              }} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface-subtle">
        {/* Admin Header — hidden when printing */}
        <header className="print:hidden bg-white border-b border-border h-14 flex items-center px-4 md:px-6 justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="text-text-secondary hover:text-text-primary transition-colors p-1 rounded hover:bg-surface-muted"
              aria-label="Toggle sidebar"
            >
              <Menu size={18} />
            </button>
            <div className="h-4 w-px bg-border" />
            <Breadcrumb />
          </div>
          {/* User info + logout */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-brand-orange text-white text-[11px] font-bold flex items-center justify-center">
                {user?.avatar}
              </div>
              <div className="hidden md:block">
                <div className="text-xs font-medium text-text-primary leading-none">{user?.name}</div>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${roleBadgeColor}`}>
                  {user?.role}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto print:overflow-visible p-4 md:p-6 print:p-0">
          <Routes>
            {/* Dashboard */}
            <Route path="/" element={<AdminDashboardHome />} />

            {/* Basic Registration */}
            <Route path="/basic-registration/party"           element={guard("party:read", <PartyRegistrationPage />)} />
            <Route path="/basic-registration/gauge-info"      element={guard("gauge:read", <GaugeInfoPage />)} />
            <Route path="/basic-registration/new-equipment"   element={guard("equipment:read", <NewEquipmentPage />)} />
            <Route path="/basic-registration/equipment-hist"  element={guard("equipment:read", <EquipmentHistoryPage />)} />
            <Route path="/basic-registration/uncertainty"     element={guard("uncertainty:read", <UncertaintyRegPage />)} />
            <Route path="/basic-registration/scope"           element={guard("scope:read", <ScopeRegistrationPage />)} />
            <Route path="/basic-registration/thread-specs"    element={guard("gauge:read", <ThreadSpecPage />)} />
            <Route path="/basic-registration/taper-thread"    element={guard("gauge:read", <TaperThreadPage />)} />
            <Route path="/basic-registration/reading-masters" element={guard("gauge:read", <ReadingMastersPage />)} />
            <Route path="/basic-registration/inst-repair"     element={guard("gauge:write", <InstrumentRepairPage />)} />
            <Route path="/basic-registration/dial-table"      element={guard("gauge:read", <DialTablePage />)} />
            <Route path="/basic-registration/rate"            element={guard("rate:read", <RateRegisterPage />)} />
            <Route path="/basic-registration/custom-po"       element={guard("rate:read", <CustomPORatePage />)} />
            <Route path="/basic-registration/firm-creation"   element={guard("firm:read", <FirmCreationPage />)} />
            <Route path="/basic-registration/employees"       element={guard("employees:read", <EmployeesPage />)} />

            {/* Daily Transactions */}
            <Route path="/transactions/quotation"               element={guard("quotation:read", <QuotationPage />)} />
            <Route path="/transactions/purchase-order"          element={guard("po:read", <PurchaseOrderPage />)} />
            <Route path="/transactions/inward"                  element={guard("inward:read", <MaterialInwardPage />)} />
            <Route path="/transactions/calib-status"            element={guard("calib:read", <CalibrationStatusPage />)} />
            <Route path="/transactions/calibration-certificate" element={guard("calib:read", <CalibrationStatusPage />)} />
            <Route path="/transactions/dispatch"                element={guard("dispatch:read", <DispatchPage />)} />
            <Route path="/transactions/outward"                 element={guard("dispatch:read", <DispatchPage />)} />
            <Route path="/transactions/sales-invoice"           element={guard("invoice:read", <SalesInvoicePage />)} />
            <Route path="/transactions/billing"                 element={guard("invoice:read", <SalesInvoicePage />)} />
            <Route path="/transactions/receipt"                 element={guard("receipt:read", <ReceiptPage />)} />

            {/* Reports */}
            <Route path="/reports/total-quotations" element={guard("reports:quotations", <TotalQuotationsPage />)} />
            <Route path="/reports/cust-cert-due"    element={guard("reports:due", <CustomerCertDueReportPage />)} />
            <Route path="/reports/total-pos"        element={guard("reports:pos", <TotalPOsPage />)} />
            <Route path="/reports/pending-items"    element={guard("reports:pending", <PendingItemsReportPage />)} />
            <Route path="/reports/cert-history"     element={guard("reports:equipment_history", <MasterEquipmentHistoryCardPage />)} />
            <Route path="/reports/certificate"      element={guard("reports:certificates", <CertificateHistoryPage />)} />
            <Route path="/reports/outstanding"      element={guard("reports:outstanding", <OutstandingPage />)} />
            <Route path="/reports/lab-inward-reg"   element={guard("reports:inward", <LabInwardRegisterPage />)} />
            <Route path="/reports/ledger"           element={guard("reports:ledger", <LedgerPage />)} />
            <Route path="/reports/sales-gst"        element={guard("reports:gst", <GSTReportPage />)} />

            {/* User Management & Bulk Data Import — admin only */}
            <Route path="/users"       element={guard("users:manage", <UserManagementPage />)} />
            <Route path="/data-import" element={guard("system:import", <BulkDataImportPage />)} />

            {/* Catch-all fallback inside /admin */}
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
