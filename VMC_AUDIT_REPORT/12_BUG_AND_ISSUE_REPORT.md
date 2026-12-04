# 12 — Bug and Issue Report

**Summary:** 32 verified issues across Security, Database, Metrology Logic, Workflows, Reports, and UI/UX (`9 P0`, `12 P1`, `8 P2`, `3 P3`).

---

## P0 — Critical Issues (Blockers for Production)

### BUG-001 | Security | Unauthenticated Access to Operational Routes (`/inward`, `/quotation`, `/po`)
- **Original Expected:** All operational routes require authenticated session.
- **Current Implementation:** `MainLayout.tsx:111-113` mounts `QuotationPage`, `PurchaseOrderPage`, `MaterialInwardPage` publicly without `<ProtectedRoute>`.
- **Root Cause:** Operational routes left in public `MainLayout`.
- **Recommended Correction:** Remove `/inward`, `/quotation`, `/po` from `MainLayout.tsx` (or gate with `<ProtectedRoute>`).
- **Files / DB / API:** `src/layouts/MainLayout.tsx`; RLS policies.
- **Verification:** Unauthenticated visit to `/inward` redirects to `/login`.

### BUG-002 | Security | Wide-Open Anon RLS (`USING (true)`) Across 12+ Tables
- **Original Expected:** Database accessible only to authenticated staff with role authorization.
- **Current Implementation:** `scripts/unified-fixes.sql:48-63` creates `FOR ALL USING (true) WITH CHECK (true)` policies; live unauthenticated browser requests return `200 OK` with real data.
- **Recommended Correction:** Drop `open_access_*` policies; enforce `auth.role() = 'authenticated'` + role checks on all 31+ tables.
- **Files / DB:** `scripts/unified-fixes.sql`, Supabase RLS policies.
- **Verification:** Anon `GET /rest/v1/inward_bills` returns `401`/`403` or `[]` without JWT.

### BUG-003 | Calibration | Observation Readings, Master Equipment & Type-A Silently Dropped on Save
- **Original Expected:** `save_certificate` persists all observation readings, averages, errors, Type-A readings (`rd1..rd5`), and selected master equipment history.
- **Current Implementation:** `CalibrationStatusPage.tsx:867-920` writes only `calib_jobs` header (`ref_is_std: fEquipmentUsed.join(", ")`) and never writes to `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`, or `calib_type_a_readings`.
- **Recommended Correction:** Wrap cert save in an RPC/transaction writing `calib_jobs`, `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`, and `calib_type_a_readings`.
- **Verification:** Reloading a saved certificate restores all readings and equipment rows.

### BUG-004 | Calibration | Guard-Banded Conformity (`obs ± unc`) Missing; All Certs Hardcoded `"pass"`
- **Original Expected:** `getRemark*()` evaluates `obs ± unc` against Go/No-Go spec & wear limits (`Within Specification Limit`, `Within wear Limit`, `Out of Specification Limit`).
- **Current Implementation:** No conformity calculation exists; `CertificateHistoryPage.tsx:177` hardcodes `result: "pass" as const`.
- **Recommended Correction:** Implement `evaluateConformity()` matching original `getRemark*()`, persist `overall_result` & `conformity_statement`, and display real status in history.

### BUG-005 | Inward / Metrology | IS 3455 `toleranceCalc.ts` Sign Error & Shifted Lookup Tables
- **Original Expected:** `odlimit.js` computes Plug Go Wear = `K - Y + alfa`, with IT14 `18-30` `Z = 36 µm` (`calcPlugGauge(30, 0.2, -0.2)` -> Go Max `29.8465`); converts inches via `25.400000025908`; routes OD gauges to shaft formula.
- **Current Implementation:** `toleranceCalc.ts:568` computes `K + Y` (contradicts docstring `L19` & original `odlimit.js`), `PLUG_TABLE`/`SNAP_TABLE` rows `18-30`..`120-180` have shifted `Z`/`Z1` (`29.8825` instead of `29.8465`), `InwardItemForm.tsx:21-29` omits `"OD Limit Gauge"` from `SNAP_GAUGE_TYPES`, and inch conversion is missing.
- **Recommended Correction:** Fix sign, restore exact lookup table constants, align gauge type mapping, and add unit conversion.

### BUG-006 | Inward | Computed Parameters Dropped & `manuSrNo` CamelCase Typo on Update
- **Original Expected:** Saving/updating inward items persists Go/No-Go limits and `manu_sr_no`.
- **Current Implementation:** `MaterialInwardPage.tsx:426-473` omits `parameters` completely (column missing in live `inward_items`), and `handleItemUpdate` (`L468`) sends `manuSrNo` instead of `manu_sr_no`.
- **Recommended Correction:** Create `inward_item_parameters` table, persist parameters on Save/Update, and fix `manu_sr_no`.

### BUG-007 | Calibration | Observed Error Unit Mismatch (`µm` Output Under `(MM)` Header) & Missing Type-A Calc
- **Original Expected:** Errors computed in `µm` (`(measured - cal)*1000` or `(cal - measured)*1000` per gauge type) with `.toFixed(3)` for snap gauges and `.toFixed(4)` otherwise, plus 5-reading Type-A `s(x)` & `u(x)=s/√n`.
- **Current Implementation:** `CalibrationStatusPage.tsx:716-724` outputs `(act - dim)*1000` (`2.0`) under `(MM)` header (`10_admin_calib_form.png`), and `L835` hardcodes Type-A readings to `0`.
- **Recommended Correction:** Fix header label `(µm)`, implement per-gauge-type error sign & decimal precision, and implement Type-A calculation.

### BUG-008 | Outward | Hardcoded Fallback `job_id` UUID & JSON Packed Into `tracking_no`
- **Original Expected:** Outward challans link 1-to-many to outwarded inward items (`open_outward` Add/Remove).
- **Current Implementation:** `DispatchPage.tsx:122,240,245` forces `fallbackJobId = "bdebd555-cceb-4ad9-81bb-ac19c2235204"` into `dispatches.job_id` and stores `{ item_ids: [...] }` JSON inside `tracking_no`.
- **Recommended Correction:** Make `dispatches.job_id` nullable and create normalized `dispatch_items` junction table.

### BUG-009 | Database | Checked-in `schema.sql` / `scripts/*.sql` Severe Drift vs. 31-Table Live Schema
- **Original / Target Expected:** Reproducible schema matching live application queries.
- **Current Implementation:** Checked-in SQL uses `integer`/`serial` PKs and omits 7 live tables (`quotation_items`, `purchase_order_items`, `equipment_ranges`, `scope_equipments`, `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`).
- **Recommended Correction:** Replace checked-in SQL with authoritative migration baseline synced to target schema.

---

## P1 — High Issues

- **BUG-010 | Reports | All 4 Sidebar Report Routes Miswired (`AdminLayout.tsx:234-247`):** `cust-cert-due` -> `TotalQuotationsPage`, `lab-inward-reg` -> `OutstandingPage`, `pending-items` -> `TotalPOsPage`, `cert-history` -> `CertificateHistoryPage` (missing `Master Equi. History Card`, `Cust. Certi. Due Report`, `LAB Inward Register`, `Pending Items`).
- **BUG-011 | Calibration | Missing NABL Scope Range Validation Guard:** Allows creating NABL certificates for gauges/ranges outside active `scopes` (`CalibrationStatusPage.tsx`).
- **BUG-012 | Calibration | Hardcoded Default Equipment, Scope `13`, Calibrated By `"Kiran Patil"`, and Wrong `Next Calibration Date`:** `CalibrationStatusPage.tsx:334-337,807` hardcodes `"LONG SLIP GAUGE BOX | 2027-05-16"`, `"SURFACE PLATE | 2027-05-30"`, `nextCalibDate = today` (ignores `cal_freq`).
- **BUG-013 | Calibration | `buildCalibCertPdfDoc` Omits Observation Results & Dual Inconsistent Cert Templates:** `CalibrationStatusPage.tsx:144-218` generates PDFs without measurement results; `CertificateHistoryPage.tsx:117-142` uses a separate template.
- **BUG-014 | Billing | `filterFirm`, `filterFrom`, `filterTo` Ignored (`SalesInvoicePage.tsx:654-672`):** Filter UI does nothing; `dc_ref` packs line items JSON; falls back to mock `"Lever Dial"` row (`L702-717`); defaults rate to `150` (`L404`) without querying `rates`/`custom_po_rates` or `party.discount_rate`; hardcodes CGST+SGST (no IGST).
- **BUG-015 | Reports | `GSTReportPage` Month `<select>` Unwired & Hardcodes 9%+9% CGST/SGST (`GSTReportPage.tsx:24,41`):** Ignores stored `gst_amount` and IGST parties.
- **BUG-016 | Account | `Change Password` & `Data Backup` Are Non-Functional Stubs (`AdminSidebar.tsx:105-128`).**
- **BUG-017 | Auth / RBAC | Missing `<ProtectedRoute permission>` on 19 `/admin/*` Routes (`AdminLayout.tsx:168-267`) & `UserManagementPage` Does Not Sync `auth.users`.**
- **BUG-018 | Quotation | Duplicate `<SendEmailModal>` (`QuotationPage.tsx:551,1002`), Drops Line Metadata on Load (`L114-119`), & `PurchaseOrderPage` Drops Line Pricing Details.**
- **BUG-019 | Masters | `PartyRegistrationPage` Drops `contactPerson` & `billing_firm_id` (`L127,142,212-228`).**
- **BUG-020 | Masters | `ScopeRegistrationPage` Ignores `scope_equipments` Junction Table (`equipment_use_for_cali[]` text array used instead).**
- **BUG-021 | Inward | Missing `proforma_invoices` Persistence (`InwardOAModal`), Missing Thread/Taper Spec Autofill, and Hardcoded `"30/04/2027"` Due Date (`MaterialInwardPage.tsx:799`).**

---

## P2 — Medium Issues

- **BUG-022 | Routing | Unmatched `/admin/*` Subroutes Render Blank `<main>` (`AdminLayout.tsx:163-268`):** e.g., `/admin/inward` renders empty page.
- **BUG-023 | Auth | Hard-Reload Flash to `/login`:** `AuthContext` briefly renders unauthenticated redirect on `/admin/*` refresh.
- **BUG-024 | Calibration | Dummy `alert()` on `"Connect Serial Port"` & `"forward"` Buttons (`CalibrationStatusPage.tsx:1350-1365`) and Empty Action `<select>` (`L1496`).**
- **BUG-025 | Outward | Unwired `Show` Entries `<select>` (`DispatchPage.tsx:719`) & Test Data Helper Button (`L869`) in Production UI.**
- **BUG-026 | Other Masters | JSON Packing in `InstrumentRepairPage` & `DialTablePage`; Column Hijacking in `ThreadSpecPage` & `TaperThreadPage`; Missing Delete on Equipment/History/Uncertainty/Thread/Taper.**
- **BUG-027 | Rates | `rates` & `custom_po_rates` Lack Range Columns (`range_from`, `range_to`) and Are Empty (`0` rows).**
- **BUG-028 | Billing | `ReceiptPage.tsx` Matches `invoice_ref` String Instead of `invoice_id` FK.**
- **BUG-029 | Nav | 12 Implemented Admin Pages Missing Sidebar Links (`FirmCreation`, `Employees`, `Users`, `Receipt`, `Quotation`, `PO`, `BulkImport`, Reports).**

---

## P3 — Low Issues

- **BUG-030 | UI Typos:** `"Scop Master"`, `"New Scoop Form"` (`ScopeRegistrationPage.tsx:672,709`), `"Company Guage List"` (`MaterialInwardPage.tsx`), triple parentheses `((At 95.45% Confidence Level (K=2)))` (`CalibCertificate`).
- **BUG-031 | Dead Code:** Unused `CreateJobModal.tsx` (313 lines), unused `PlaceholderPage.tsx` import (`AdminLayout.tsx:8`), broken `searchCol`/`searchVal` params in `useSupabase.ts:11-12`, unused `mimeBody` in `supabase/functions/send-email/index.ts:63-88`.
- **BUG-032 | Accessibility:** Unlabelled `<input>` / `<select>` controls lacking `id`/`name`/`aria-label` flagged by Chromium DevTools across forms.
