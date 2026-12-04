# 08 — API & Network Architecture Audit

**Original Architecture (`vmc.godlink.in`):** Server-rendered CodeIgniter PHP MVC (`POST` form submissions + `jQuery.ajax()` endpoints returning HTML fragments or JSON). Session cookie auth.  
**New Architecture (`localhost:3000`):** Client-side SPA communicating directly with Supabase PostgREST (`/rest/v1/*`) and Supabase Auth (`/auth/v1/*`), plus `/api/send-email` (Vite dev middleware -> Netlify Function -> Supabase Edge Function) for Gmail SMTP.

---

## 1. Original vs. New API Comparison

| Feature | Original API Behavior (`vmc.godlink.in`) | New API Behavior (`localhost:3000`) | Difference | Status |
|---|---|---|---|---|
| Login | `POST /login` (`uid`, `password`) -> `303` to `/NABL_con/form` | `POST /auth/v1/token?grant_type=password` (`email`, `password`) -> JWT | Email-based JWT vs username PHP session | PARTIALLY MATCHED |
| Change Password | `POST /changepassword_con/savechangepassword` (`oldpass`, `newpass1`, `newpass2`) | **No API call** (`prompt()` + `alert()` stub in `AdminSidebar.tsx`) | Not connected to `supabase.auth.updateUser` | INCORRECT |
| Party Auto-Defaults | `POST /index.php/Gauge_inward_con/getPartyData` (`{id}`) -> JSON defaults | Client filters preloaded `parties` array; omits `accessParty` | Extra fields (`accessParty`, `billing_to`, `delivery_to`) missing | PARTIALLY MATCHED |
| Inward Challan CRUD | `POST /Gauge_inward_con/{save,update,get_data}` | `GET/POST/PATCH /rest/v1/inward_bills` | No server-side date filter; open anon RLS | PARTIALLY MATCHED |
| Inward Item & Type Subform | `POST /Gauge_inward_con/get_guage_id`, `save_iw_items`, `edit_iw_item`, `deletegauge` | `GET/POST/PATCH/DELETE /rest/v1/inward_items` | Update sends `manuSrNo`; `parameters` dropped | INCORRECT |
| Thread / Taper Autofill | `POST /Thread_plug_and_ring_master_con/get_std_spec_data`, `Taper_thread_pg_reading_con/get_std_spec_data` | **No query** in `MaterialInwardPage` / `InwardItemForm` | Missing spec auto-population | MISSING |
| OA / Proforma Invoice | `POST /Pi_con/save_pi` | **No API call** (`InwardOAModal` prints preview only) | Not persisted in DB | MISSING |
| Calib Pending Queue | `POST /NABL_con/get_guage_list` | `GET /rest/v1/inward_items` + `calib_jobs?status=eq.generated` | Ignores `pending` `calib_jobs` | PARTIALLY MATCHED |
| NABL Scope Check | Server-side scope check before `new_nabl_certi/.../1` | **None** | Out-of-scope NABL cert allowed | MISSING |
| Save / Edit Calibration Cert | `POST /NABL_con/save_certificate`, `NABL_edit_con/save_certificate` (saves readings, Type-A, equipment) | `POST/PATCH /rest/v1/calib_jobs` (header only) | `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments` never written | INCORRECT |
| Outward Challan & Items | `POST /Gauge_outward_con/save`, `open_outward`, `get_outward_item_list`, `get_inward_item_list` | `POST/PATCH /rest/v1/dispatches` using `fallbackJobId` & JSON in `tracking_no` | Missing `dispatch_items` endpoint/table | INCORRECT |
| Billing Party Discount | `POST /index.php/Billing_con/get_partyinfo` (`{id}`) -> `{rate}` | **Not called** | Party fixed discount % not auto-filled | MISSING |
| Load Outward Items to Bill | `POST /Billing_con/get_guage_list_to_billi` (`billingFirm`, `p_id`, `fromdt`, `todt`, `otw_id`) | `GET /rest/v1/dispatches?dc_no=eq.{n}` + `inward_items?id=in.(...)` | Hardcodes rate `150`; skips `rates` / `custom_po_rates` | PARTIALLY MATCHED |
| Save / Modify Invoice | `POST /Billing_con/save_bill`, `save_modifyed_bill` | `POST/PATCH /rest/v1/invoices` (items packed in `dc_ref`) | Missing `invoice_items` persistence & IGST split | PARTIALLY MATCHED |
| Master Equipment & Scope Edit | `GET /get_eq_edit_data/{id}`, `get_eq_histo_edit_data/{id}`, `get_scope_edit_data/{id}` | `GET/POST/PATCH /rest/v1/{equipments,equipment_ranges,equipment_history,scopes}` | `scope_equipments` unused (`equipment_use_for_cali[]` text used) | PARTIALLY MATCHED |
| Readings / Rate / Dial Masters | `POST /*/get_reading_data`, `Rate_master_con/getprise`, `Dial_table_master_con/{gettable,saveTable,clearTable}` | `GET/POST/PATCH/DELETE /rest/v1/{reading_masters,rates,custom_po_rates,dial_table}` | `rates` lacks range columns; `dial_table` packs JSON in `remark` | PARTIALLY MATCHED |
| Reports (4 Original) | `POST /Equi_history_con/getReport`, `Report_con/{getDueReport,get_inward_cal_Report,get_pending_gauges_Report,get_pending_invoice_gauges_Report}` | **Miswired** to `calib_jobs`, `quotations`, `invoices`, `purchase_orders` | Wrong data sources & wrong UI pages | INCORRECT |
| Email Dispatch | Not present in original UI | `POST /api/send-email` -> `/.netlify/functions/send-email` -> `/functions/v1/send-email` | New feature (requires Gmail SMTP env vars) | EXTRA |

---

## 2. Original CodeIgniter Endpoints Reference (Observed)

- **Auth & Account:** `GET /`, `POST /login`, `GET /logout`, `GET /accountsetting`, `POST /changepassword_con/savechangepassword`
- **Inward:** `GET /inwardmaster`, `POST /Gauge_inward_con/{save,update,get_data}`, `POST /index.php/Gauge_inward_con/{getPartyData,get_guage_id}`, `GET /openchalan/{iw_id}/{pid}`, `POST /Gauge_inward_con/save_iw_items`, `GET /edit_iw_item/{flag}/{item_id}/{iw_id}`, `GET /deletegauge/...`, `GET /add_iw_item/...`, `GET /print_inward_chalan/{iw_id}`, `GET /printtag/{item_id}`, `GET /printdatasheet/{item_id}/{flag}/{iw_id}/{cert_type}`, `GET /open_pi/{iw_id}/{pid}/{flag}`, `POST /Pi_con/save_pi`
- **Calibration:** `GET /NABL_con/form`, `POST /NABL_con/{get_guage_list,open_certificate_list,save_certificate}`, `GET /new_nabl_certi/{iw_id}/{flag}/{pid}/{iw_id}/{cert_type}/{nabl}`, `GET /edit_nabl_certi/{cert_type}/{iw_id}`, `POST /NABL_edit_con/save_certificate`, `POST /Calibration/calculation`, `GET /printlivedatasheet/{cert_type}/{iw_id}`, `GET /printliveuc/{cert_type}/{iw_id}`, `GET /printnable_certificate/{cert_type}/{iw_id}`, `GET /print_certificate/{cert_type}/{iw_id}`
- **Outward:** `GET /Gauge_outward_con/new_data`, `POST /Gauge_outward_con/save`, `GET /open_outward/{ow_id}/{pid}`, `POST /get_outward_item_list/{ow_id}`, `POST /get_inward_item_list/{pid}`, `GET /print_outward_chalan/{ow_id}`
- **Billing:** `GET /Billing_con/{new_data,open_bill}`, `POST /Billing_con/{salesReport,get_guage_list_to_billi,save_bill,save_modifyed_bill}`, `POST /index.php/Billing_con/get_partyinfo`, `GET /modify_bill/{id}/{pid}`, `GET /print_invoice/{id}`, `GET /print_invoice2/{id}`
- **Masters & Reports:** `party`, `addparty`, `editparty`, `Party_con/{delete_records,printList}`, `Gaugemaster`, `Gauge_con/save`, `editdata`, `equipment`, `Equi_con/{save,update,printlist}`, `get_eq_edit_data/{id}`, `equipmenthistory`, `Equi_history_con/{save,update,printlist,historyCardForm,getReport}`, `get_eq_histo_edit_data/{id}`, `Ml1_con/{new_data,save,update}`, `scopmaster`, `Scop_con/{save,update,printList}`, `get_scope_edit_data/{id}`, `Thread_plug_and_ring_master_con/{new_data,save,update,get_std_spec_data}`, `Taper_thread_pg_reading_con/{new_data,save,update,get_std_spec_data}`, `Reading_master_con/{new_data,save,get_reading_data,delete_record}`, `Repair_con/{new_data,save,get_instru_data_ajax}`, `Dial_table_master_con/{new_data,gettable,saveTable,clearTable}`, `Rate_master_con/{new_data,save,update,printList,ponew_data,save_po,getprise}`, `Report_con/{dueReportForm,getDueReport,inward_cal_ReportForm,get_inward_cal_Report,pending_gauges_ReportForm,get_pending_gauges_Report,get_pending_invoice_gauges_Report}`

---

## 3. New Application Supabase & Serverless Endpoints

- **PostgREST Tables Exposed (`/rest/v1/{table}`):** All 31 tables listed in [05_DATABASE_SCHEMA_AUDIT.md](./05_DATABASE_SCHEMA_AUDIT.md).
- **Email Service Fallback Chain ([emailService.ts](file:///c:/Users/shrio/Downloads/VMC/src/lib/emailService.ts#L50-L108)):**
  1. `POST /api/send-email` (Vite dev/preview middleware in [vite.config.ts](file:///c:/Users/shrio/Downloads/VMC/vite.config.ts#L23-L90))
  2. `POST /.netlify/functions/send-email` ([netlify/functions/send-email.js](file:///c:/Users/shrio/Downloads/VMC/netlify/functions/send-email.js))
  3. `POST ${VITE_SUPABASE_URL}/functions/v1/send-email` ([supabase/functions/send-email/index.ts](file:///c:/Users/shrio/Downloads/VMC/supabase/functions/send-email/index.ts))
- **Unauthenticated Data Exposure Risk:** `/inward`, `/quotation`, `/po` execute `supabase.from(...)` queries using `VITE_SUPABASE_ANON_KEY` with no user JWT, succeeding (`200 OK`) wherever RLS allows anonymous reads/writes.
