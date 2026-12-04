# 14 — Security and Performance Audit

---

## 1. Security Audit Findings

| Severity | Finding | Evidence / Location | Risk & Remediation |
|---|---|---|---|
| **P0 CRITICAL** | **Unauthenticated Public Access to Operational Modules** | [MainLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/MainLayout.tsx#L111-L113) exposes `/quotation`, `/po`, `/inward` | Anyone on the internet can read customer bills and records (`02_unauth_inward.png`). **Fix:** Require `<ProtectedRoute>` for all operational pages. |
| **P0 CRITICAL** | **Permissive Anon RLS Policies (`USING (true)`)** | [unified-fixes.sql](file:///c:/Users/shrio/Downloads/VMC/scripts/unified-fixes.sql#L48-L63) across 12 tables | Because `VITE_SUPABASE_ANON_KEY` is public in the client bundle, anyone can execute arbitrary `SELECT`/`INSERT`/`UPDATE`/`DELETE` via PostgREST. **Fix:** Enforce `auth.role() = 'authenticated'` + JWT role claims. |
| **P1 HIGH** | **Missing Route-Level RBAC Guards on 19 Admin Routes** | [AdminLayout.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminLayout.tsx#L168-L267) | Staff users can navigate directly by URL to `employees`, `party`, `calib-status`, `dispatch`, `data-import`, and miswired reports despite hidden sidebar links. **Fix:** Wrap every `<Route>` in `can(user.role, permission)`. |
| **P1 HIGH** | **Client-Only `app_users` Desynced from `auth.users`** | [UserManagementPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/UserManagementPage.tsx) | Adding/deactivating a user in `app_users` does NOT create or revoke Supabase Auth access. **Fix:** Use a privileged Supabase Edge Function calling `auth.admin.*`. |
| **P1 HIGH** | **Non-Functional `Change Password` Stub** | [AdminSidebar.tsx](file:///c:/Users/shrio/Downloads/VMC/src/layouts/AdminSidebar.tsx#L121-L128) | Users believe their password changed (`alert("Password updated successfully!")`), leaving old credentials active. **Fix:** Call `supabase.auth.updateUser({ password })`. |
| **P2 MEDIUM** | **HTML Injection / XSS Risk in `window.open` Print Templates** | [CertificateHistoryPage.tsx](file:///c:/Users/shrio/Downloads/VMC/src/pages/admin/reports/CertificateHistoryPage.tsx#L120-L138), [emailService.ts](file:///c:/Users/shrio/Downloads/VMC/src/lib/emailService.ts) | Unescaped party/instrument names interpolated into raw HTML strings (`document.write`). **Fix:** Escape HTML entities or render via React print view. |
| **P2 MEDIUM** | **Passwordless / Unauthenticated `/api/send-email` Relay** | [vite.config.ts](file:///c:/Users/shrio/Downloads/VMC/vite.config.ts#L23-L90), [netlify/functions/send-email.js](file:///c:/Users/shrio/Downloads/VMC/netlify/functions/send-email.js) | Email endpoints do not verify caller Supabase JWT before sending via configured Gmail SMTP. **Fix:** Verify `Authorization: Bearer <jwt>` server-side. |

---

## 2. Performance & Scalability Audit

1. **Unbounded Full-Table Fetches (`select("*")`) & Client-Side Pagination:**
   - Pages such as `PartyRegistrationPage` (277 rows), `CalibrationStatusPage` (all `inward_items` + `calib_jobs` + `parties`), `DispatchPage`, and `SalesInvoicePage` load entire tables into browser memory on mount and paginate in JS.
   - As `inward_items` / `calib_jobs` grow to original production scale (500+ inward challans, 10,000+ items, 985 thread specs), initial load and client filtering will degrade sharply.
   - **Recommendation:** Implement server-side `.range(from, to)`, `.ilike()`, and date-range filters (`fromdt..todt`, matching the original system's date-windowed queries!).
2. **Missing Database Foreign-Key & Filter Indexes:**
   - Add B-tree indexes on `inward_items(inward_bill_id)`, `calib_jobs(inward_item_id, calib_date)`, `invoices(party_id, invoice_date)`, `receipts(invoice_id)`, and `equipment_history(equipment_id, calibration_due_dt)`.
3. **Large Monolithic Bundle Chunks:**
   - `vite.config.ts` splits `vendor-react`, `vendor-ui`, `vendor-pdf`, `vendor-supabase`, which is good; additionally lazy-load admin pages (`React.lazy`) and heavy `RobotoFont.ts` / `xlsx` only when exporting.
