# 16 — Final Implementation Checklist & Audit Q&A

---

## 1. Mandatory Pre-Production Checklist

### Security & Access Control
- [ ] Remove `/inward`, `/quotation`, `/po` from unauthenticated `MainLayout`
- [ ] Add `<ProtectedRoute permission=...>` to all 19 unguarded `/admin/*` routes
- [ ] Add `*` fallback route inside `AdminLayout`
- [ ] Drop all `USING (true)` RLS policies and enforce authenticated role-based RLS
- [ ] Verify JWT authorization on `/api/send-email`, Netlify function, and Supabase Edge Function
- [ ] Connect `Change Password` to `supabase.auth.updateUser` and `UserManagementPage` to `auth.admin` Edge Function
- [ ] Replace `Data Backup` stub with real admin-only multi-table export (or remove)

### Database & Migrations
- [ ] Sync checked-in `schema.sql` with live 31-table schema + target extensions
- [ ] Add `inward_item_parameters`, `dispatch_items`, `invoice_items`, `proforma_invoices`, `calib_type_a_readings`, `dial_table_steps`, `instrument_repair_parts`
- [ ] Backfill existing JSON-packed records (`tracking_no`, `dc_ref`, `remark`, `repair_action`, `equipment_use_for_cali`)
- [ ] Add FK, date, and uniqueness indexes (`lab_id`, `inward_bill_id`, `inward_item_id`, `party_id`, `invoice_id`)

### Metrology & Calibration Logic
- [ ] Fix `toleranceCalc.ts` wear limit sign (`K - Y`), shifted `18-30`..`120-180` lookup rows, `SNAP_GAUGE_TYPES`, and `25.400000025908` inch conversion
- [ ] Persist IS 3455 parameters & fix `manu_sr_no` on inward item save/update
- [ ] Add Thread/Taper spec autofill on inward item form
- [ ] Enforce NABL scope range validation before certificate creation
- [ ] Fix observation error unit label `(µm)`, per-type error sign, and `.toFixed(3)` snap rounding
- [ ] Implement guard-banded conformity evaluation (`obs ± unc`) and 5-reading Type-A `s(x)` / `u(x)`
- [ ] Persist observations, Type-A, and master equipment links to `calib_job_parameters`, `calib_job_readings`, `calib_type_a_readings`, `calib_job_equipments`
- [ ] Compute `next_calib_date` from `calib_frequency` and include observation results in PDF certificates

### Outward, Billing & Reports
- [ ] Migrate `DispatchPage` to `dispatch_items` and remove hardcoded `fallbackJobId` & test button
- [ ] Migrate `SalesInvoicePage` to `invoice_items`, wire `rates`/`custom_po_rates`/`party.discount_rate`, wire filters, remove mock `"Lever Dial"`, support `IGST` vs `CGST/SGST`
- [ ] Build & wire all 4 original reports (`Master Equi. History Card`, `Cust. Certi. Due Report`, `LAB Inward Register`, `Pending Items`)
- [ ] Fix `GSTReportPage` month filter & IGST display, and remove duplicate `<SendEmailModal>` in `QuotationPage`
- [ ] Execute full CRUD + calculation + print regression suite (`TC-01`..`TC-26`) on an isolated staging DB

---

## 2. Final Audit Answers (Part 14)

1. **Accessible original pages discovered:** 24 pages/sub-views across 21 sidebar/module items + login + print/detail views (`openchalan`, `open_pi`, `open_outward`, `open_bill`, `print*`).
2. **Successfully inspected:** 24 of 24 (100% visited read-only; `print_invoice/{id}` returned PHP errors on bill `1635` while `print_invoice2/{id}` worked; `dashboard.html` header link returned 404).
3. **Original features identified:** 60 verified functional requirements (`F01`–`F60`).
4. **Correctly implemented (`MATCHED`):** **12** (`20.0%`).
5. **Partially implemented (`PARTIALLY MATCHED`):** **29** (`48.3%`).
6. **Incorrectly implemented (`INCORRECT`):** **12** (`20.0%`).
7. **Missing (`MISSING`):** **7** (`11.7%`).
   - *Implementation Match Percentage:* `12 / 60 × 100 = 20.0%` strict match (`68.3%` combined Matched + Partial; plus `10` extra features in the new app).
8. **Fully functional modules:** Public Marketing pages, `Gauges Master`, `Readings Master`, `Logout`, `ExportToolbar` print/export helpers, and core `Certificate Print` / `Outward Print` layouts (with minor dynamic-firm binding needed).
9. **Modules requiring correction:** Auth/RBAC & RLS, `Material Inward` (`toleranceCalc` + parameter persistence), `Calibration Certificate` (observations, Type-A, conformity, scope guard, PDF), `Outward/Dispatch`, `Billing/Sales Invoice`, `Party`/`Scope`/`Repair`/`Dial`/`Thread`/`Taper`/`Rate`/`Custom PO` Masters, `Quotation`/`PO`, `AdminSidebar` utilities, and all 4 `Reports`.
10. **Is current database schema correct?** **No.** Checked-in SQL (`schema.sql`, `scripts/*.sql`) drifts from the 31-table live Supabase schema, and the live schema lacks 7 essential child tables (`inward_item_parameters`, `dispatch_items`, `invoice_items`, `proforma_invoices`, `calib_type_a_readings`, `dial_table_steps`, `instrument_repair_parts`) while leaving 4 existing normalized tables unused (`calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`, `scope_equipments`) and leaving `USING (true)` RLS open.
11. **Tables and columns needing changes:** `firms`, `parties`, `inward_bills`, `inward_items`, `calib_jobs`, `calib_job_equipments`, `dispatches`, `invoices`, `rates`, `custom_po_rates`, `thread_specs`, `taper_readings`, `dial_table`, `instrument_repairs`, `scopes` (detailed in [06_CORRECTED_TARGET_DATABASE_SCHEMA.md](./06_CORRECTED_TARGET_DATABASE_SCHEMA.md)).
12. **Are foreign-key relationships correct?** **Partially.** Live Supabase has `uuid` FKs across the 31 tables, but `dispatches.job_id` enforces a broken 1:1 link to `calib_jobs` (forcing a hardcoded fallback UUID), `calib_job_equipments` & `scope_equipments` are unused by the UI, and `receipts` matches by text `invoice_ref` instead of `invoice_id`.
13. **Are measurement calculations accurate?** **No.** `toleranceCalc.ts` has a `K + Y` sign error vs `K - Y`, shifted `18-30`..`120-180` `Z`/`Z1` rows, misclassified `"OD Limit Gauge"`, and no inch conversion; `CalibrationStatusPage` outputs `µm` under `(MM)`, omits guard-banded `obs ± unc` conformity, and omits Type-A `s(x)`/`u(x)` calculations.
14. **Is API architecture correct?** **Partially.** PostgREST + Auth + SMTP fallback is modern, but lacks server-side pagination/date filtering, lacks JWT auth on `/api/send-email`, lacks `auth.admin` provisioning, and exposes operational data via open RLS.
15. **Are frontend and backend properly connected?** **Partially.** Read queries return `200 OK`, but critical writes drop child records (`calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`, `inward_item_parameters`, `scope_equipments`) or pack JSON blobs into `tracking_no`/`dc_ref`/`remark`.
16. **Critical (`P0`) bugs:** Unauthenticated `/inward`, `/quotation`, `/po` (`BUG-001`), wide-open `USING (true)` RLS (`BUG-002`), dropped calibration readings/equipment (`BUG-003`), missing guard-banded conformity (`BUG-004`), IS 3455 `toleranceCalc` sign & table bugs (`BUG-005`), dropped inward parameters & `manuSrNo` typo (`BUG-006`), `µm` vs `(MM)` error mismatch & missing Type-A (`BUG-007`), `Dispatch` fallback UUID + JSON `tracking_no` (`BUG-008`), and checked-in SQL vs live DB drift (`BUG-009`).
17. **What should be fixed first?** Lock down routes and RLS (`BUG-001`, `BUG-002`), run the additive DB schema migration & backfill (`BUG-008`, `BUG-009`), and repair `toleranceCalc.ts` + calibration save/conformity logic (`BUG-003`..`BUG-007`).
18. **What must be completed before production deployment?** All `P0` and `P1` fixes in the checklist above, plus end-to-end QA (`TC-01`..`TC-26`) on an isolated staging Supabase project with zero open RLS policies.
