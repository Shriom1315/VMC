# 11 — Functional Test Cases & QA Execution Report

> [!NOTE]
> **Safety Compliance:** Both `https://vmc.godlink.in/` and the Supabase backend connected to `localhost:3000/` contain operational customer records. Write/delete mutations (`VMC_REENGINEERING_AUDIT_001`) against live production databases were withheld (`NOT TESTED`) pending an isolated test database, per Part 5 & Part 6 safety instructions. All read-only, navigation, auth, client calculation, and typecheck tests were executed directly.

---

## 1. Executed & Documented QA Matrix

| Test ID | Module | Scenario | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| TC-01 | Auth | Valid admin login (`/login`) | Authenticates via Supabase Auth & redirects to `/admin` | Authenticated (`POST /auth/v1/token` `200 OK`) & loaded `/admin` KPIs | PASS |
| TC-02 | Auth | Protected operational routes (`/inward`, `/quotation`, `/po`) when logged out | Redirect to `/login` and block DB access | Publicly renders full UI and fetches 9 real `inward_bills` / `parties` (`200 OK`) | **FAIL (P0)** |
| TC-03 | Auth | Hard reload on `/admin/*` while authenticated | Stay on `/admin/*` with loading spinner | Briefly flashes `/login` before restoring route | **FAIL (P2)** |
| TC-04 | Auth | Unmatched `/admin/*` path (e.g. `/admin/inward`) | Redirect to `/admin` or show 404 | Renders blank `<main>` content area (`07_admin_unmatched_route_blank.png`) | **FAIL (P2)** |
| TC-05 | Account | Change Password (`AdminSidebar`) | Updates Supabase Auth password (`updateUser`) | Prompts & alerts `"Password updated"` without API call | **FAIL (P1)** |
| TC-06 | Utility | Data Backup (`AdminSidebar`) | Exports database tables or hides feature | Downloads 4-line JSON `{timestamp, system, url}` stub | **FAIL (P1)** |
| TC-07 | Inward | Tolerance calc (`D=50, UT=+0.025, LT=0.000`, Plug) | Computes `K=50, G=50.025, T=25µm, IT7, Go 50.0055/50.0015` | Computed `Go 50.0055/50.0015, Wear 50.0030` | PASS (partial case) |
| TC-08 | Inward | Tolerance calc (`D=30, UT=+0.200, LT=-0.200`, Plug — docstring example) | `IT14, Z=36µm -> Go Max 29.8465, Wear 29.8000` | `PLUG_TABLE["18-30"]` shifted (`Z=72µm`) -> `29.8825`; `K+Y` sign bug | **FAIL (P0)** |
| TC-09 | Inward | Save/Update item `parameters` & `manu_sr_no` | Persists IS 3455 parameters & `manu_sr_no` | `parameters` omitted; `handleItemUpdate` sends `manuSrNo` (`L468`) | **FAIL (P0)** |
| TC-10 | Calib | NABL scope validation on out-of-scope gauge | Blocks NABL form if gauge/range outside `scopes` | Opens NABL form with no scope validation | **FAIL (P1)** |
| TC-11 | Calib | Observation calc (`dim=0.100, r1=0.102, r2=0.103, r3=0.101`) | Avg `0.1020`, Error `2.0 µm` labeled `(µm)` | Avg `0.102`, Error `2.0` under `(MM)` header (`10_admin_calib_form.png`) | **FAIL (P0)** |
| TC-12 | Calib | Save Certificate persistence (`obsRows`, `equipments`, `typeA`) | Writes `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments` | Writes `calib_jobs` header only; drops all readings & Type-A | **FAIL (P0)** |
| TC-13 | Calib | Certificate Preview `Next Calibration Date` (`1 Year` freq) | `calibDate + 1 year` (`2027-12-04`) | Displays `2026-12-04` (same as calibration date) | **FAIL (P1)** |
| TC-14 | Calib | Guard-banded conformity (`obs ± unc`) | Evaluates Pass / Wear / Fail from readings & uncertainty | Not implemented; `CertificateHistoryPage` hardcodes `"pass"` | **FAIL (P0)** |
| TC-15 | Outward | Attach inward items to outward challan | Persists normalized `dispatch_items` rows | Packs `{ item_ids: [...] }` JSON into `tracking_no` + hardcoded `fallbackJobId` | **FAIL (P0)** |
| TC-16 | Outward | Page size selector (`Show 10/25/50/100`) | Changes table pagination size | Unwired `<select>` in `DispatchPage.tsx:719` | **FAIL (P2)** |
| TC-17 | Billing | Filter invoices by Firm / From / To date | Filters list by firm and date range | `filterFirm`, `filterFrom`, `filterTo` ignored (`SalesInvoicePage.tsx:654-672`) | **FAIL (P1)** |
| TC-18 | Billing | GST calculation & IGST support (`party.gst_type = 'IGST'`) | Splits CGST+SGST or IGST 18% based on party | `SalesInvoicePage` print & `GSTReportPage` hardcode 9%+9% CGST/SGST | **FAIL (P1)** |
| TC-19 | Quotation | Send Email Modal trigger | Opens one modal with party email | Renders **two** `<SendEmailModal>` instances (`L551, L1002`) | **FAIL (P1)** |
| TC-20 | Reports | `Cust. Certi. Due Report` (`/admin/reports/cust-cert-due`) | Renders 13-col Customer Certificate Due Report | Renders `TotalQuotationsPage` (`17_admin_report_cust_cert_due_miswired.png`) | **FAIL (P1)** |
| TC-21 | Reports | `LAB Inward Register` (`/admin/reports/lab-inward-reg`) | Renders 13-col LAB Inward Register | Renders `OutstandingPage` (`18_admin_report_lab_inward_reg_miswired.png`) | **FAIL (P1)** |
| TC-22 | Reports | `Pending Items` (`/admin/reports/pending-items`) | Renders Pending Calib & Pending Invoice Register | Renders `TotalPOsPage` (`19_admin_report_pending_items_miswired.png`) | **FAIL (P1)** |
| TC-23 | Reports | `Master Equi. History Card` (`/admin/reports/cert-history`) | Renders Equipment History Card per master equipment | Renders `CertificateHistoryPage` (customer calibration certs) | **FAIL (P1)** |
| TC-24 | Reports | `Sales GST Report` month filter | Filters invoices by selected month | Month dropdown (`L41`) is unwired; shows all months | **FAIL (P1)** |
| TC-25 | Build | TypeScript compilation (`npm run lint`) | Zero TypeScript errors | Exited `0` with no errors | PASS |
| TC-26 | Original Demo CRUD | Create/Read/Edit/Delete `VMC_REENGINEERING_AUDIT_001` across Original Party (`1217`), Inward (`19804`/`197499`), Calib (`VMC-PG-26/12/145`), Outward (`16148`), Readings (`r2475`), Reports & Safe Cleanup | All demo lifecycle transitions & edits succeed without touching existing data | Executed end-to-end on `vmc.godlink.in` (exposed `Party` `erate_type` JS bug, `Inward` `id`/`name` shift & stale edit args, `Pending Items` SQL `500` on blank `type`, `Thread` SQL `500` on `'`); all demo items/party cleaned up | PASS (Original Verified) |
| TC-27 | New App DB Writes | Write/Update/Delete `VMC_REENGINEERING_AUDIT_001` on New App Supabase DB | Persist & clean up demo record in isolated DB | Withheld to protect live operational Supabase records | NOT TESTED (Blocked on isolated test DB) |

---

## 2. Reproducible Failure Steps (Key Failures)

- **TC-02:** Open an unauthenticated browser session -> navigate to `http://localhost:3000/inward` -> observe Network tab returning `200 OK` on `/rest/v1/inward_bills` and `/rest/v1/parties`.
- **TC-08:** Open `InwardItemForm` (`Tolerance Method`) -> enter `Size (D) = 30`, `Upper Tolerance = 0.200`, `Lower Tolerance = -0.200` -> observe `Go Max` computes `29.8825` instead of `29.8465` because `PLUG_TABLE["18-30"]` (`toleranceCalc.ts:156-160`) assigns `Z=72` to `IT14` (`T=520`).
- **TC-11 / TC-12:** Log in -> open `/admin/transactions/calib-status` -> click `NABL` on any item -> enter `0.100`, `0.102`, `0.103`, `0.101` -> observe `2.0` under `(MM)` header -> saving writes only `calib_jobs` header without inserting `calib_job_parameters` or `calib_job_readings`.
- **TC-20–23:** Log in -> expand `Reports` in sidebar -> click any of the 4 report items -> observe mismatched components (`TotalQuotationsPage`, `OutstandingPage`, `TotalPOsPage`, `CertificateHistoryPage`).
