# 15 — Prioritized Reengineering Action Plan

> [!IMPORTANT]
> **Status:** Awaiting user approval before modifying any source code or executing any SQL migrations.

---

## Phase 1: Security & Database Foundation (`P0` — Do First)

1. **Lock Down Routes & RLS (`BUG-001`, `BUG-002`, `BUG-017`):**
   - Remove `/inward`, `/quotation`, `/po` from unauthenticated `MainLayout.tsx` (or wrap with `<ProtectedRoute>`).
   - Add `<ProtectedRoute permission=...>` across all `/admin/*` routes and add `<Route path="*" element={<Navigate to="/admin" />} />` in `AdminLayout.tsx`.
   - Replace `open_access_*` (`USING (true)`) RLS policies in Supabase with authenticated + role-based policies; add JWT auth verification on email endpoints.
2. **Apply Non-Destructive Schema Migration (`BUG-008`, `BUG-009`):**
   - Back up live Supabase DB (`pg_dump`).
   - Execute additive DDL from [06_CORRECTED_TARGET_DATABASE_SCHEMA.md](./06_CORRECTED_TARGET_DATABASE_SCHEMA.md) (`inward_item_parameters`, `dispatch_items`, `invoice_items`, `proforma_invoices`, `calib_type_a_readings`, `dial_table_steps`, `instrument_repair_parts`, statutory `firms` columns, `rates` range columns, indexes).
   - Run idempotent backfill scripts to migrate JSON blobs from `dispatches.tracking_no`, `invoices.dc_ref`, `dial_table.remark`, `instrument_repairs.repair_action`, and `scopes.equipment_use_for_cali[]`.

---

## Phase 2: Metrology Accuracy & Core Calibration Persistence (`P0`)

3. **Fix IS 3455 Tolerance Engine (`BUG-005`, `BUG-006`):**
   - Fix `K - Y` wear limit sign (`toleranceCalc.ts:568`), repair shifted `PLUG_TABLE` & `SNAP_TABLE` rows (`18-30`..`120-180` mm), align `SNAP_GAUGE_TYPES` (`OD Limit Gauge`, etc.), and add inch conversion (`25.400000025908`).
   - Fix `MaterialInwardPage.tsx:468` (`manu_sr_no`) and persist Go/No-Go limits to `inward_item_parameters`.
   - Wire `thread_specs` & `taper_readings` autofill in `InwardItemForm.tsx`.
4. **Fix Calibration Save, Error Unit, Conformity & Type-A (`BUG-003`, `BUG-004`, `BUG-007`, `BUG-011`, `BUG-012`, `BUG-013`):**
   - Implement NABL scope validation against `scopes` before opening NABL certificate entry.
   - Remove hardcoded defaults (`LONG SLIP GAUGE BOX`, `SURFACE PLATE`, scope `13`, `nextCalibDate = today`); auto-compute `next_calib_date` from `calib_frequency`.
   - Fix `(µm)` header label, per-gauge-type error formulas (`(measured - cal)*1000` vs `(cal - measured)*1000`), and `.toFixed(3)` snap rounding.
   - Implement `evaluateConformity()` (`obs ± unc` guard-banding matching original `getRemark*()`) and 5-reading Type-A `s(x)` & `u(x) = s/√n`.
   - Persist full observations, Type-A, and master equipment links to `calib_job_parameters`, `calib_job_readings`, `calib_type_a_readings`, and `calib_job_equipments`.
   - Include measurement results in `buildCalibCertPdfDoc` and unify certificate print templates.

---

## Phase 3: Outward, Billing, Reports & Account Fixes (`P1`)

5. **Normalize Outward & Billing (`BUG-008`, `BUG-014`, `BUG-015`, `BUG-021`, `BUG-028`):**
   - Update `DispatchPage.tsx` to use `dispatch_items`, remove `fallbackJobId` and `"Quick Add for Testing"`, wire `pageSize` `<select>`, and add Edit/Delete.
   - Update `SalesInvoicePage.tsx` to persist `invoice_items`, look up `rates` & `custom_po_rates` + `party.discount_rate`, honor `filterFirm`/`filterFrom`/`filterTo`, remove mock `"Lever Dial"` fallback, and support `IGST` vs `CGST/SGST`.
   - Fix `GSTReportPage.tsx` month filter and IGST columns; update `ReceiptPage.tsx` to match `invoice_id`.
   - Persist Order Acceptance / Proforma Invoices (`InwardOAModal` -> `proforma_invoices`).
6. **Build & Rewire All 4 Original Reports (`BUG-010`):**
   - Implement `MasterEquipmentHistoryCardPage` (`/admin/reports/cert-history` or dedicated route), `CustomerCertDueReportPage` (`/admin/reports/cust-cert-due`), `LabInwardRegisterPage` (`/admin/reports/lab-inward-reg`), and `PendingItemsReportPage` (`/admin/reports/pending-items`).
   - Restore sidebar links for `Total Quotations`, `Total POs`, `Outstanding`, `Party Ledger`, `Sales GST`, `Receipt`, `Firm Creation`, `Employees`, `Users`, and `Bulk Import`.
7. **Fix Account & Master Gaps (`BUG-016`, `BUG-018`, `BUG-019`, `BUG-020`):**
   - Wire `Change Password` to `supabase.auth.updateUser`; replace `Data Backup` stub with real JSON/XLSX export; sync `UserManagementPage` with an Edge Function for `auth.admin`.
   - Remove duplicate `<SendEmailModal>` in `QuotationPage.tsx`; persist `contact_person` & `billing_firm_id` in `PartyRegistrationPage.tsx`; persist `scope_equipments` in `ScopeRegistrationPage.tsx`.

---

## Phase 4: Technical Debt, Accessibility & Production Readiness (`P2`–`P3`)

8. **Refactor & Scale (`BUG-022`–`BUG-032`):**
   - Add server-side pagination + date-window filters on large tables, remove unused `CreateJobModal.tsx` & `PlaceholderPage.tsx`, fix Web Serial (`4800, 7E2`) integration if needed by lab, fix UI typos & `<label htmlFor>` accessibility, and run full QA regression on an isolated staging Supabase project before production cutover.
