# 03 — New Application Audit (`c:\Users\shrio\Downloads\VMC`)

**Framework & Runtime Verified:** React `19.0.0`, TypeScript `~5.8.2`, Vite `6.4.2`, React Router `7.14.2`, Tailwind CSS `3.4.17`, Motion `12.23.24`, Lucide React, `@supabase/supabase-js` `2.105.3`, `jspdf` + `jspdf-autotable`, `html2canvas`, `xlsx`, `nodemailer`.  
**Build / Typecheck Check:** `npm run lint` (`tsc --noEmit`) passed with exit code `0`.  
**Runtime Check:** `npm run dev` served at `http://localhost:3000/` and inspected in read-only mode.

---

## 1. Architecture & Project Structure

```text
c:\Users\shrio\Downloads\VMC\
├── index.html, package.json, tsconfig.json, vite.config.ts, netlify.toml
├── schema.sql                       # Legacy/partial SQL (lags behind live DB)
├── ROADMAP.md, README.md            # Outdated documentation vs live state
├── netlify/functions/send-email.js  # Netlify Gmail SMTP serverless function
├── supabase/functions/send-email/   # Deno Edge Function (Gmail SMTP)
├── scripts/                         # 16 partial SQL scripts + setup/seed/import scripts
└── src/
    ├── App.tsx, main.tsx, index.css
    ├── context/AuthContext.tsx      # Supabase Auth + RBAC ROLE_PERMISSIONS
    ├── layouts/                     # MainLayout.tsx, AdminLayout.tsx, AdminSidebar.tsx
    ├── components/                  # ProtectedRoute, ExportToolbar, SendEmailModal, ComboSelect, etc.
    ├── lib/                         # supabase.ts (3NF types), useSupabase.ts, emailService.ts, gaugeUtils.ts
    └── pages/
        ├── Public & Core: HomePage, AboutPage, ContactPage, LoginPage, PrivacyPage, TermsPage,
        │   QuotationPage, PurchaseOrderPage, MaterialInwardPage, NotFoundPage, UnauthorizedPage
        ├── inward/: InwardBillForm, InwardItemForm, toleranceCalc, InwardChallan, InwardOAModal,
        │   GaugeTagModal, InwardDatasheetModal, CreateJobModal (unused), types
        └── admin/: AdminDashboardHome, PartyRegistrationPage, GaugeInfoPage, NewEquipmentPage,
            EquipmentHistoryPage, UncertaintyRegPage, ScopeRegistrationPage, ThreadSpecPage,
            TaperThreadPage, ReadingMastersPage, InstrumentRepairPage, DialTablePage,
            RateRegisterPage, CustomPORatePage, FirmCreationPage, EmployeesPage, UserManagementPage,
            CalibrationStatusPage (+ calib/CalibCertificate, calib/CalibDatasheet),
            DispatchPage, SalesInvoicePage, ReceiptPage, BulkDataImportPage, PlaceholderPage,
            reports/: CertificateHistoryPage, OutstandingPage, LedgerPage, GSTReportPage,
                      TotalQuotationsPage, TotalPOsPage
```

---

## 2. Routing, Authentication & Authorization Audit

### Public Routes ([MainLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/MainLayout.tsx#L102-L120))
- `/`, `/about`, `/contact`, `/login`, `/privacy`, `/terms`, `*` (`NotFoundPage`).
- **CRITICAL SECURITY DEFECT:** `/quotation`, `/po`, and `/inward` (`L111-L113`) are mounted inside `MainLayout` **without `<ProtectedRoute>`**. Live inspection confirmed an unauthenticated user on `http://localhost:3000/inward` (`02_unauth_inward.png`) reads 9 real `inward_bills`, and `/quotation` and `/po` read `parties`, `quotations`, and `quotation_items` with HTTP `200 OK`.

### Admin Routes ([AdminLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminLayout.tsx#L163-L268) & [AdminSidebar.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminSidebar.tsx#L173-L227))
- Protected at `/admin/*` by `<ProtectedRoute>` in [App.tsx](file:///c:/Users/shrio/Downloads/VMC/src/App.tsx#L22-L26), using `AuthContext` (`admin`, `manager`, `staff`).
- **Hard-reload flash:** Reloading `/admin/*` briefly redirects/flashes `/login` until `supabase.auth.getSession()` resolves.
- **No `*` fallback inside `AdminLayout`:** Navigating to `/admin/inward` renders an empty `<main>` ([07_admin_unmatched_route_blank.png](./screenshots/new/07_admin_unmatched_route_blank.png)) because actual routes live under `/admin/transactions/inward`.
- **Missing Route-Level RBAC Guards:** `party`, `gauge-info`, `new-equipment`, `equipment-hist`, `uncertainty`, `thread-specs`, `taper-thread`, `reading-masters`, `inst-repair`, `dial-table`, `employees`, `purchase-order`, `inward`, `calib-status`, `dispatch`, `cert-history`, `cust-cert-due`, `pending-items`, `lab-inward-reg`, and `data-import` lack `can(user.role, ...)` guards in `AdminLayout.tsx`.
- **Unlinked Routes (No Sidebar Link):** `firm-creation`, `employees`, `quotation`, `purchase-order`, `receipt`, `total-quotations`, `total-pos`, `outstanding`, `ledger`, `sales-gst`, `users`, `data-import`.
- **Mock Sidebar Utilities ([AdminSidebar.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminSidebar.tsx#L105-L128)):** `Data Backup` downloads a 4-line JSON metadata stub (`timestamp, system, url`), not database data. `Change Password` calls browser `prompt()` + `alert()` without calling `supabase.auth.updateUser`.

---

## 3. Live Runtime & Module Audit (`http://localhost:3000/`)

All HTTP Supabase calls during read-only inspection returned `200 OK` with `0` console runtime errors, because the live Supabase database has 31 tables deployed (matching [src/lib/supabase.ts](file:///c:/Users/shrio/Downloads/VMC/src/lib/supabase.ts)) and permissive RLS policies.

| Module / Page | Live Row Count | Key Findings & Verified Defects |
|---|---:|---|
| **AdminDashboardHome** (`/admin`) | KPI summary | Shows `277` parties, `75` gauges, `6` calib_jobs, `0` app_users, `10` invoices (`₹1,770` outstanding), `0` receipts, `5` overdue lab equipments (`06_admin_dashboard.png`). |
| **MaterialInwardPage** (`/admin/transactions/inward`) | `9` bills, `13` items | `handleItemSave` & `handleItemUpdate` (`L426-L473`) never persist `parameters` (the column does not exist in live `inward_items` either). `handleItemUpdate` (`L468`) sends camelCase `manuSrNo` instead of `manu_sr_no`. Hardcodes due date `"30/04/2027"` (`L799`). `InwardBillForm` (`L213`) uses hardcoded `billingFirm` strings instead of `firms` (`0` rows in `firms`). `CreateJobModal.tsx` (`313` lines) is unused. |
| **toleranceCalc.ts** & **InwardItemForm** | — | `calcPlugGauge` uses `K + Y` (`L568`) instead of `K - Y` (`L19` & original `odlimit.js`); `PLUG_TABLE` & `SNAP_TABLE` have shifted `Z`/`Z1` columns for `18-30`..`120-180` mm; `"OD Limit Gauge"` is not in `SNAP_GAUGE_TYPES`, so it uses inside/plug math; no inch (`25.400000025908`) conversion. |
| **CalibrationStatusPage** (`/admin/transactions/calib-status`) | `13` items, `6` generated certs | Queries `calib_jobs?status=eq.generated` only (`L373`). Hardcodes default equipment (`LONG SLIP GAUGE BOX`, `SURFACE PLATE`), `fScopeId="13"`, `fCalibratedBy="Kiran Patil"`. `calcObservedError` (`L716`) outputs `µm` (`(act-dim)*1000`) under an `(MM)` header (`10_admin_calib_form.png`). `handleSaveCertificate` (`L867-L920`) does NOT save `obsRows`, `typeAReadings`, `calib_job_parameters`, `calib_job_readings`, or `calib_job_equipments`. No NABL scope validation, no guard-banded conformity (`obs ± unc`), no Type-A `s(x)`/`u(x)` calculation, no `Next Calibration Date` calculation, dummy `alert()` for Serial Port & Forward buttons, and `buildCalibCertPdfDoc` omits measurement tables. |
| **DispatchPage** (`/admin/transactions/dispatch`) | `11` dispatches | Hardcodes `fallbackJobId = "bdebd555-cceb-4ad9-81bb-ac19c2235204"` (`L122`); packs `{ item_ids: [...] }` JSON inside `tracking_no` (`L245`); includes `"Quick Add Inwarded Item for Testing"` button (`L869`); `Show` page-size `<select>` (`L719`) is unwired; no Edit/Delete. |
| **SalesInvoicePage** (`/admin/transactions/sales-invoice`) | `10` invoices | Packs line items & billing metadata JSON inside `dc_ref` (`L534-L560`); falls back to hardcoded `"Lever Dial"` mock item when `meta.items` is empty (`L702-L717`); `filterFirm`, `filterFrom`, `filterTo` (`L654-L672`) are ignored; defaults outward item `calib_rate` to `150` (`L404`) without looking up `rates` or `custom_po_rates`; print template hardcodes `CGST 9% + SGST 9%` (no IGST). |
| **ReceiptPage** (`/admin/transactions/receipt`) | `0` receipts | Matches `receipts.invoice_ref` instead of `invoice_id` FK; auto-marks `invoices.status = 'paid'`. |
| **QuotationPage** (`/quotation`) | `0` rows | Renders **two** `<SendEmailModal>` instances simultaneously (`L551`, `L1002`); saved load hardcodes `identification/size/hsn: ""` and `repair: 0` (`L114-L119`); does not query `rates`. |
| **PurchaseOrderPage** (`/po`) | `0` rows | `poNumber` & `poDate` are read-only (`L368`, `L372`); collapses line pricing into `unit_rate` without saving `repair`/`discount`/`size`. |
| **PartyRegistrationPage** (`/admin/basic-registration/party`) | `277` parties | Never persists `contactPerson` or `billing_firm_id` (`L212-L228`); hardcodes `billingFirm: "Vikramaditya Metrology"` (`L142`). |
| **ScopeRegistrationPage** (`/admin/basic-registration/scope`) | `84` scopes | Stores `"id. name || code || range"` text in `equipment_use_for_cali[]` / `master_equipment_list` instead of `scope_equipments` junction table; UI typos `"Scop Master"` / `"New Scoop Form"`. |
| **Other Masters (`thread_specs`, `taper_readings`, `inst-repair`, `dial_table`, `rate`, `custom-po`, `reading-masters`)** | `10` / `10` / `4` / `40` / `0` / `0` | Missing Delete on Thread/Taper; Thread & Taper repurpose mismatched columns; `InstrumentRepairPage` & `DialTablePage` pack JSON into `fault_description`/`repair_action`/`remark`; `RateRegisterPage` & `CustomPORatePage` have `0` rows and lack `range_from`/`range_to`. |
| **Reports (`/admin/reports/*`)** | `6` certs, `10` invoices | **4 Miswired Routes:** `cust-cert-due` -> `TotalQuotationsPage`, `lab-inward-reg` -> `OutstandingPage`, `pending-items` -> `TotalPOsPage`, `cert-history` -> `CertificateHistoryPage` (which hardcodes `result: "pass"` at `L177`). `GSTReportPage` month `<select>` is unwired (`L41`) and hardcodes `0.09` CGST/SGST (`L24`). |
| **UserManagementPage** (`/admin/users`) | `0` users | Manages `app_users` rows only; does NOT create/update/disable `auth.users` in Supabase Auth. |

---

## 4. Saved Screenshots (New App)

All 19 runtime screenshots are stored under [./screenshots/new/](./screenshots/new/):
- Public/Unauth: `01_home_public.png`, `02_unauth_inward.png`, `03_unauth_quotation.png`, `04_unauth_po.png`, `05_login_page.png`
- Admin Core: `06_admin_dashboard.png`, `07_admin_unmatched_route_blank.png`, `08_admin_inward.png`, `09_admin_calib_status.png`, `10_admin_calib_form.png`, `11_admin_calib_cert_preview.png`, `12_admin_calib_datasheet_preview.png`, `13_admin_dispatch.png`, `14_admin_sales_invoice.png`
- Masters & Miswired Reports: `15_admin_party_master.png`, `16_admin_scope_master.png`, `17_admin_report_cust_cert_due_miswired.png`, `18_admin_report_lab_inward_reg_miswired.png`, `19_admin_report_pending_items_miswired.png`
