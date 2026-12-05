# 01 — Executive Summary

**Audit Target:** Vikramaditya Metrology Centre (VMC) Application  
**Reference System (Original):** `https://vmc.godlink.in/` (CodeIgniter / PHP + jQuery + Bootstrap)  
**Evaluated System (New):** Local Workspace (`c:\Users\shrio\Downloads\VMC`, React 19 + TypeScript + Vite 6 + Supabase PostgreSQL)  
**Audit Date:** 2026-12-04  
**Audit Mode:** Live browser exploration (strictly read-only on production), local static code & SQL audit, live local runtime inspection (`http://localhost:3000/`), and live Supabase PostgREST OpenAPI schema introspection.

---

## 1. Overall Verdict

**NOT READY FOR PRODUCTION.**

The new VMC application successfully modernizes the UI/UX, introduces React + TypeScript + Supabase, and adds valuable new capabilities (Quotations, Purchase Orders, Receipts, Party Ledger, KPI Dashboard, Email/PDF exports, Bulk Import). However, **critical gaps in security, database persistence, metrology calculations, and report routing** prevent production deployment in its current state:

1. **P0 Security — Unauthenticated Exposure & Open RLS:** `/inward`, `/quotation`, and `/po` are exposed publicly under [MainLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/MainLayout.tsx#L111-L113) without authentication, and [unified-fixes.sql](file:///c:/Users/shrio/Downloads/VMC/scripts/unified-fixes.sql#L48-L63) sets `USING (true) WITH CHECK (true)` RLS across 12 tables, allowing anonymous read/write access via the public anon key (verified live: unauthenticated `/inward` loaded 9 real inward bills).
2. **P0 Data Loss — Calibration Observations & Master Equipment Not Saved:** [CalibrationStatusPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/CalibrationStatusPage.tsx#L867-L920) never writes to `calib_job_parameters`, `calib_job_readings`, or `calib_job_equipments` (those normalized child tables remain unused), nor does it persist `obsRows` or Type-A repeatability readings. Similarly, [MaterialInwardPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/MaterialInwardPage.tsx#L426-L473) never persists computed IS 3455 `parameters` and passes camelCase `manuSrNo` on update (`L468`).
3. **P0 Metrology Calculation Defects:**
   - [toleranceCalc.ts](file:///c:/Users/shrio/Downloads/VMC/src/pages/inward/toleranceCalc.ts) contains a sign error on plug wear limit (`K + Y` at `L568` vs `K - Y` in its own docstring `L19` and original `odlimit.js`), shifted `Z`/`Z1` lookup values for `18-30` through `120-180` mm (failing its own docstring example `calcPlugGauge(30, 0.2, -0.2)`), misclassified `"OD Limit Gauge"` in [InwardItemForm.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/inward/InwardItemForm.tsx#L21-L29), and omits inch-to-mm (`25.400000025908`) conversion.
   - [CalibrationStatusPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/CalibrationStatusPage.tsx#L716-L724) computes observed error in `µm` (`(act - dim) * 1000`) under an `(MM)` header, omits guard-banded conformity evaluation (`obs ± unc` from original `getRemark()`), omits Type-A `s(x)` / `u(x)` calculations, and omits NABL scope validation.
4. **P0 Schema & JSON-Packing Anti-Patterns:** Checked-in [schema.sql](file:///c:/Users/shrio/Downloads/VMC/schema.sql) and `scripts/*.sql` severely drift from the 31-table live Supabase schema. Meanwhile, [DispatchPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/DispatchPage.tsx#L122-L246) uses a hardcoded fallback `job_id` UUID and packs item IDs JSON into `tracking_no`; [SalesInvoicePage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/SalesInvoicePage.tsx#L534-L560) packs line items JSON into `dc_ref`; and `InstrumentRepairPage` / `DialTablePage` / `ScopeRegistrationPage` pack structured data into text/JSON fields.
5. **P1 Miswired Reports & Broken Utilities:** All four sidebar report routes in [AdminLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminLayout.tsx#L234-L247) point to the wrong pages (`Cust. Certi. Due Report` -> `TotalQuotationsPage`, `LAB Inward Register` -> `OutstandingPage`, `Pending Items` -> `TotalPOsPage`, `Master Equi. History Card` -> `CertificateHistoryPage`). `Data Backup` downloads a 4-line stub, and `Change Password` uses `prompt()` + `alert()` without updating Supabase Auth.

---

## 2. Quantitative Audit Summary

| Metric | Count / Value | Formula / Notes |
|---|---:|---|
| Accessible Original Pages / Views Discovered | 24 | 21 sidebar/module pages + login + print/sub-views (`openchalan`, `open_pi`, `open_outward`, `open_bill`, `print*`) |
| Original Pages Successfully Inspected | 24 (100%) | All visited in read-only mode; `print_invoice/{id}` returned PHP errors on target record `1635` |
| Verified Original Features Audited (`F01`–`F60`) | 60 | Enumerated in [04_FEATURE_COMPARISON.md](./04_FEATURE_COMPARISON.md) |
| **MATCHED** | **12 (20.0%)** | `12 / 60 × 100 = 20.0%` strict match |
| **PARTIALLY MATCHED** | **29 (48.3%)** | `29 / 60 × 100 = 48.3%` (Combined Matched + Partial = `68.3%`) |
| **INCORRECT** | **12 (20.0%)** | `12 / 60 × 100 = 20.0%` |
| **MISSING** | **7 (11.7%)** | `7 / 60 × 100 = 11.7%` |
| **EXTRA** Features in New App | 10 | Public site, Quotations, POs, KPI Dashboard, Receipts, Ledger, GST Report, Firms, Employees, Bulk Import |
| Live Supabase Tables Introspected | 31 | Via PostgREST OpenAPI metadata |
| Total Issues Logged | 32 | 9 `P0` Critical, 12 `P1` High, 8 `P2` Medium, 3 `P3` Low |

---

## 3. Recommended Immediate Priorities

1. **Security Lockdown (`P0`):** Remove `/inward`, `/quotation`, `/po` from unauthenticated `MainLayout`, add `<ProtectedRoute>` to all `/admin/*` routes plus a `*` fallback, and replace all `USING (true)` RLS policies with authenticated role-based policies.
2. **Schema Synchronization & Normalization (`P0`):** Export/baseline the live 31-table Supabase schema, add missing child tables (`inward_item_parameters`, `dispatch_items`, `invoice_items`, `dial_table_steps`, `repair_parts`, `proforma_invoices`), and eliminate JSON-in-text workarounds.
3. **Metrology & Calibration Accuracy (`P0`):** Fix `toleranceCalc.ts` sign and lookup-table bugs, restore NABL scope gating, persist full calibration observations and Type-A uncertainty to `calib_job_parameters`/`calib_job_readings`/`calib_job_equipments`, implement guard-banded conformity (`obs ± unc`), and include measurement tables in certificate PDFs.
4. **Reports, Billing & Account Utilities (`P1`):** Implement actual Due Report, LAB Inward Register, Pending Items/Invoice Register, and Master Equipment History Card; wire `Billing` filters, IGST vs CGST/SGST tax split, and `rates`/`custom_po_rates` lookup; wire `Change Password` to `supabase.auth.updateUser` and real JSON/CSV backup export.

---

## 4. Audit Report Index

- [02_ORIGINAL_APPLICATION_AUDIT.md](./02_ORIGINAL_APPLICATION_AUDIT.md) — Complete page-by-page reverse engineering of `https://vmc.godlink.in/`
- [03_NEW_APPLICATION_AUDIT.md](./03_NEW_APPLICATION_AUDIT.md) — Codebase, runtime, and Supabase inspection of our local VMC app
- [04_FEATURE_COMPARISON.md](./04_FEATURE_COMPARISON.md) — 60-feature matrix + 10 extra features
- [05_DATABASE_SCHEMA_AUDIT.md](./05_DATABASE_SCHEMA_AUDIT.md) — Inventory of checked-in SQL vs live 31-table Supabase schema & defect analysis
- [06_CORRECTED_TARGET_DATABASE_SCHEMA.md](./06_CORRECTED_TARGET_DATABASE_SCHEMA.md) — Corrected PostgreSQL DDL & safe non-destructive migration strategy
- [07_DATABASE_ERD.md](./07_DATABASE_ERD.md) — Mermaid ER diagrams (Current Live vs Recommended Target)
- [08_API_DOCUMENTATION.md](./08_API_DOCUMENTATION.md) — Original CodeIgniter endpoints vs New Supabase REST & SMTP functions
- [09_DATA_FLOW_DIAGRAMS.md](./09_DATA_FLOW_DIAGRAMS.md) — Mermaid workflow diagrams (observed vs inferred)
- [10_BUSINESS_LOGIC_DOCUMENTATION.md](./10_BUSINESS_LOGIC_DOCUMENTATION.md) — Exact IS 3455 formulas, guard-banding, Type-A uncertainty, pricing & GST rules
- [11_FUNCTIONAL_TEST_CASES.md](./11_FUNCTIONAL_TEST_CASES.md) — QA test matrix and observed results
- [12_BUG_AND_ISSUE_REPORT.md](./12_BUG_AND_ISSUE_REPORT.md) — All 32 classified issues (`P0`–`P3`) with root causes & file links
- [13_UI_UX_AUDIT.md](./13_UI_UX_AUDIT.md) — Layout, forms, tables, responsiveness, and accessibility comparison
- [14_SECURITY_AND_PERFORMANCE_AUDIT.md](./14_SECURITY_AND_PERFORMANCE_AUDIT.md) — RLS, auth, RBAC, XSS/print, and N+1/client-pagination findings
- [15_REENGINEERING_ACTION_PLAN.md](./15_REENGINEERING_ACTION_PLAN.md) — Phased remediation roadmap (waiting for approval)
- [16_FINAL_IMPLEMENTATION_CHECKLIST.md](./16_FINAL_IMPLEMENTATION_CHECKLIST.md) — Pre-production verification checklist
- [17_COMPLETE_DROPDOWN_AND_DYNAMIC_FLOW_MATRIX.md](./17_COMPLETE_DROPDOWN_AND_DYNAMIC_FLOW_MATRIX.md) — Exhaustive dropdown options, 75-gauge `#gy*` & 30 `cert_type` table structures, and live `VMC_REENGINEERING_AUDIT_001` end-to-end demo CRUD/edit results
