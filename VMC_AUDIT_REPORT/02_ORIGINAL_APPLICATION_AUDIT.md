# 02 — Original Application Audit (`https://vmc.godlink.in/`)

**Technology Stack (Observed):** PHP (CodeIgniter MVC — `/index.php/{Controller}/{method}`), server-rendered HTML views, jQuery 1.9.1, jQuery UI Datepicker, Chosen searchable dropdowns, DataTables (`#dyntable` with `full_numbers` pagination), Bootstrap 2/3 styling, Web Serial API (`navigator.serial` for Sylvac digital instruments).  
**Security & Data Safety Note:** All exploration was strictly read-only. No live records were created, modified, or deleted. Passwords, cookies, and session tokens are omitted.

---

## 1. Page Exploration Checklist

| # | Page / Module | URL | Status | Screenshot |
|---|---|---|---|---|
| 1 | Login Page | `https://vmc.godlink.in/` | VISITED | [01_login_page.png](./screenshots/original/01_login_page.png) |
| 2 | Dashboard / Certificate Master | `https://vmc.godlink.in/NABL_con/form` | VISITED | [02_dashboard_certificate_master.png](./screenshots/original/02_dashboard_certificate_master.png) |
| 3 | Inward Master | `https://vmc.godlink.in/inwardmaster` | VISITED | [03_inward_master.png](./screenshots/original/03_inward_master.png) |
| 4 | Inward Challan Items | `https://vmc.godlink.in/openchalan/{id}/{pid}` | VISITED | [04_inward_open_chalan_items.png](./screenshots/original/04_inward_open_chalan_items.png) |
| 5 | Inward Print Challan | `https://vmc.godlink.in/print_inward_chalan/{id}` | VISITED | — |
| 6 | Inward OA / Proforma Invoice | `https://vmc.godlink.in/open_pi/{id}/{pid}/{flag}` | VISITED | — |
| 7 | Print Gauge Tag | `https://vmc.godlink.in/printtag/{item_id}` | VISITED | [42_print_gauge_tag.png](./screenshots/original/42_print_gauge_tag.png) |
| 8 | NABL New / Edit Cert & Prints | `https://vmc.godlink.in/new_nabl_certi/...`, `edit_nabl_certi/...`, `printliveuc/...`, `printnable_certificate/...` | VISITED | [08_nabl_new_cert_snap_gauge_form.png](./screenshots/original/08_nabl_new_cert_snap_gauge_form.png), [11_nabl_certificate_print.png](./screenshots/original/11_nabl_certificate_print.png) |
| 9 | Outward Master & Items | `https://vmc.godlink.in/Gauge_outward_con/new_data`, `open_outward/...`, `print_outward_chalan/...` | VISITED | [12_outward_master.png](./screenshots/original/12_outward_master.png), [13_outward_open_items.png](./screenshots/original/13_outward_open_items.png) |
| 10 | Billing Master, New Bill & Print B | `https://vmc.godlink.in/Billing_con/new_data`, `Billing_con/open_bill`, `print_invoice2/{id}` | VISITED | [14_billing_master.png](./screenshots/original/14_billing_master.png), [16_billing_tax_invoice_print_b.png](./screenshots/original/16_billing_tax_invoice_print_b.png) |
| 11 | Party Master & Print List | `https://vmc.godlink.in/party`, `Party_con/printList` | VISITED | [17_party_master.png](./screenshots/original/17_party_master.png) |
| 12 | Gauges Master | `https://vmc.godlink.in/Gaugemaster` | VISITED | [18_gauges_master.png](./screenshots/original/18_gauges_master.png) |
| 13 | Master Equipment Master | `https://vmc.godlink.in/equipment`, `get_eq_edit_data/{id}` | VISITED | [19_equipment_master.png](./screenshots/original/19_equipment_master.png), [20_equipment_modify.png](./screenshots/original/20_equipment_modify.png) |
| 14 | Equipment History Master | `https://vmc.godlink.in/equipmenthistory`, `get_eq_histo_edit_data/{id}` | VISITED | [21_equipment_history.png](./screenshots/original/21_equipment_history.png), [22_equipment_history_modify.png](./screenshots/original/22_equipment_history_modify.png) |
| 15 | Uncertainty Master | `https://vmc.godlink.in/Ml1_con/new_data` | VISITED | [23_uncertainty_master.png](./screenshots/original/23_uncertainty_master.png) |
| 16 | Scope Master | `https://vmc.godlink.in/scopmaster`, `get_scope_edit_data/{id}` | VISITED | [24_scope_master.png](./screenshots/original/24_scope_master.png), [25_scope_modify.png](./screenshots/original/25_scope_modify.png) |
| 17 | Thread Ring/Plug Spec Master | `https://vmc.godlink.in/Thread_plug_and_ring_master_con/new_data` | VISITED | [26_thread_spec_master.png](./screenshots/original/26_thread_spec_master.png) |
| 18 | Taper Thread Readings | `https://vmc.godlink.in/Taper_thread_pg_reading_con/new_data` | VISITED | [27_taper_thread_readings.png](./screenshots/original/27_taper_thread_readings.png) |
| 19 | Readings Master | `https://vmc.godlink.in/Reading_master_con/new_data` | VISITED | [28_readings_master.png](./screenshots/original/28_readings_master.png) |
| 20 | Instru. Repair Master | `https://vmc.godlink.in/Repair_con/new_data` | VISITED | [29_instrument_repair_master.png](./screenshots/original/29_instrument_repair_master.png) |
| 21 | Dial Table Master | `https://vmc.godlink.in/Dial_table_master_con/new_data` | VISITED | [30_dial_table_master.png](./screenshots/original/30_dial_table_master.png) |
| 22 | Rate Master & Pricelist | `https://vmc.godlink.in/Rate_master_con/new_data`, `printList` | VISITED | [31_rate_master.png](./screenshots/original/31_rate_master.png), [43_print_rate_pricelist.png](./screenshots/original/43_print_rate_pricelist.png) |
| 23 | Custom PO Rate Master | `https://vmc.godlink.in/Rate_master_con/ponew_data` | VISITED | [32_custom_po_rate_master.png](./screenshots/original/32_custom_po_rate_master.png) |
| 24 | Reports (4 Modules) | `Equi_history_con/historyCardForm`, `Report_con/dueReportForm`, `inward_cal_ReportForm`, `pending_gauges_ReportForm` | VISITED | [34_report_equi_history_card_output.png](./screenshots/original/34_report_equi_history_card_output.png), [36_report_due_output.png](./screenshots/original/36_report_due_output.png), [38_report_inward_register_output.png](./screenshots/original/38_report_inward_register_output.png), [40_report_pending_items_output.png](./screenshots/original/40_report_pending_items_output.png) |
| 25 | Change Password & Utilities | `https://vmc.godlink.in/accountsetting`, `Data Backup` (`/`), `Logout` (`/logout`) | VISITED | [41_change_password.png](./screenshots/original/41_change_password.png) |

*(Note: `print_invoice/{id}` rendered PHP notices/errors on bill `1635`; `print_invoice2/{id}` ("Print B") is the working Tax Invoice format. Header logo link `dashboard.html` returns 404. `Logout` was inspected by URL without terminating session mid-audit.)*

---

## 2. Detailed Page-by-Page Functional Inventory

### 2.1 Login & Shell (`/` -> `/NABL_con/form`)
- **Login Form (`<form id="login" action="login" method="post">`):** `uid` (`type="text"`, placeholder `id`, required), `password` (`type="password"`, placeholder `password`, required), `LOGIN` submit button.
- **Post-Login Shell:** Top header with logo (`images/logo.png`), sidebar `.nav-header` (`VIKRAMADITYA, KOLHAPUR.`, client IP, warning banner `Software Renewal Overdue!`), 4 collapsible menu groups (`Transactions`, `Masters`, `Other Masters`, `Reports`) + `Dashboard`, `Data Backup`, `Change Password`, `Logout`.
- **Dashboard (`https://vmc.godlink.in/NABL_con/form`):** Lands directly on **Certificate Master** (no KPI cards). `Dashboard` and `Data Backup` links both point to `https://vmc.godlink.in/` (resolving back to `/NABL_con/form`).

### 2.2 Transactions

#### Inward (`https://vmc.godlink.in/inwardmaster`)
- **Create / Edit Challan:** Client (`pid`, 310 parties; triggers `POST Gauge_inward_con/getPartyData` to auto-fill defaults), Billing Party (`bid`), Delivery To (`did`), Access Party (`g_id`), Client DC No (`dcno`), Client DC Date (`dc_dt`), Through (`through`), Inward Date (`iw_dt`), Receive Date (`rcv_dt`), Commit Date (`cmit_dt`), Calibration Method (`calmethod`: Lab/Customer Specified), Reporting Method (`reportingmethd`), Collection Mode (`collectionmode`), Dispatch Mode (`dispchmode`), Compliance Statement (`compliancestmt`), Decision Rule (`dicisnrule`), Specific Requirement (`specificRequirmnt`), Lab Authorized Person & Designation (`labperson`, `labpersondesignation`), Customer Authorized Person & Contact (`customer`, `custcontact`), Billing Firm (`billingFirm`: `1`="Vikramaditya Metrology", `2`="Vikramaditya Enterprises", `3`="Swarup Enterprises").
- **Date Range Filter (`POST Gauge_inward_con/get_data`):** `fromdt`, `todt`.
- **Table (`#dyntable`, 500 entries):** `IW ID`, `NAME`, `IW DT`, `DC INFO`, `RECIVE DT`, `ACTION` (`Open`, `Print IW`, `OA / Pro.Inv.`, `Edit`).
- **Open Challan (`openchalan/{iw_id}/{pid}`):** Adds/edits gauges (`g_name`, `gclass`, `certtype`, `id_no`, `cal_freq`, `make`, `manfsrno`, `processid`, `unit`, `cal_loc`, `locationnote`, `calimethod`, `guage_condition`) with dynamic type-specific sub-forms via `POST Gauge_inward_con/get_guage_id`, IS 3455 limits (`idlimit.js` / `odlimit.js`), Thread/Taper AJAX autofill, past customer gauges table (`#dyntable2` -> `Add`), and row actions `Tag`, `Datasheet`, `Edit`, `Delete`.
- **Print Views:** `print_inward_chalan/{iw_id}`, `printtag/{item_id}`, `printdatasheet/{item_id}/{flag}/{chalan_id}/{cert_type}`, `open_pi/{iw_id}/{pid}/{flag}` (OA / Proforma Invoice saved via `Pi_con/save_pi`).

#### Calibration Certificate (`https://vmc.godlink.in/NABL_con/form`)
- **Two Filter Widgets:**
  - `New Certificate` (`POST NABL_con/get_guage_list`): `pid`, `gid`, `fromdt`, `todt`, `labid` -> table with `DS`, `NABL`, `NON-NABL` buttons. Clicking `NABL` runs scope/specification validation; out-of-scope items are blocked with `"Please check inward gauge/instrument Size/Specification or Size/Specification may out of your Scope."`
  - `View Certificate` (`POST NABL_con/open_certificate_list`): `pid`, `gid`, `fromdt`, `todt`, `Cali_lab_id` -> table with `DS` (`printlivedatasheet`), `UC` (`printliveuc`), `Print` (`printnable_certificate`), `Print H` (`print_certificate`), `Edit` (`edit_nabl_certi`).
- **Certificate Form (`new_nabl_certi` / `edit_nabl_certi`):** Saves via `POST NABL_con/save_certificate` (or `NABL_edit_con/save_certificate`). Features dynamic gauge-type observation tables, Web Serial Sylvac instrument reader (`4800, 7E2`, `Forward`/`Reverse` auto-advance + `Beep.mp3`), Master Equipment Used rows (`eq_history_used[]`), 5-reading Type A repeatability (`rd1..rd5`), guard-banded conformity evaluation (`getRemark*` using `obs ± unc`), and `printliveuc` uncertainty sheet (`x̄`, `s(x)`, `u(x)=s/√n`, `vi=4`).

#### Outward (`https://vmc.godlink.in/Gauge_outward_con/new_data`)
- **Create Form (`POST Gauge_outward_con/save`):** `pid`, `out_dt`, `tr_by`.
- **List (`#dyntable`):** `OUTWARD ID`, `PARTY NAME`, `OUTWARD DT`, `TRANSPORT BY`, `ACTION` (`Open`, `Print`).
- **Open Outward (`open_outward/{ow_id}/{pid}`):** Two tables — attached outward items (`Remove` `.remove_ow`) and pending inward items (`Add` `.add`), refreshed via `get_outward_item_list` and `get_inward_item_list`.
- **Print (`print_outward_chalan/{ow_id}`):** Outward Delivery Challan with item qty and DC references.

#### Billing (`https://vmc.godlink.in/Billing_con/new_data`)
- **Filter (`POST Billing_con/salesReport`):** `billingFirm` (`0` Temp, `1` Vikramaditya Metrology, `2` Vikramaditya Enterprises, `3` Swarup Enterprises), `p_id`, `fromdt`, `todt`.
- **Bills Table (`#dyntable`):** `SYS ID`, `BILL NO`, `DATE`, `PARTY NAME`, `ACTION` (`Print`, `Print B`, `Modify`, `Edit Info`).
- **New / Modify Invoice (`Billing_con/open_bill` -> `save_bill`):** Loads outward items via `get_guage_list_to_billi`, fetches party discount % via `get_partyinfo`, supports manual lines (`addtr2()`), calculates Calibration + Repair totals, discounts, P&F %, Courier, 18% GST (`SGST 9% + CGST 9%` or IGST), and `Math.round(netamt)`.

### 2.3 Masters (`party`, `Gaugemaster`, `equipment`, `equipmenthistory`, `Ml1_con`, `scopmaster`)
- **Party Master (`/party`, 309 entries):** Company, Contact Person, Address, Email, Contact, GST No., GST Type (`CGST/SGST`, `IGST`), Access Party (`accessParty`), Rate Type (`Fix Discount %` / `Against PO`), Discount %, Lab/Reporting/Collection/Dispatch/Compliance/Decision Rule defaults, Billing Firm (`1/2/3`); Edit + Soft Delete (`Party_con/delete_records` `{type:2, id}`) + `Print List`.
- **Gauges Master (`/Gaugemaster`, 75 entries):** Gauge Name, IS Std, Non-NABL/NABL/DS Format Nos, Certificate Code, Calibration Method, Gauge Type (38 coded types `1..56`), Env. Cond.
- **Master Equipment (`/equipment`, 49 entries):** Equipment Name, Code No, Sr. No, MFG/Installation Dates, Reference Std, Least Count, Cal Agency, Make, Size/Range, Periodicity, Location, plus dynamic `range[]` & `max_error[]`; `Modify` via `get_eq_edit_data/{id}` + `Print List`.
- **Equipment History (`/equipmenthistory`, 53 entries):** Equipment FK (`eq_id`), Cal By, Cal Date, Remark, Due Date (manual entry), Format No, Certi No, Traceability, plus dynamic `range_val[]`, `max_error_val[]`, `unc_val[]` + `Print List`.
- **Uncertainty Master (`/Ml1_con/new_data`, 1 entry):** Equipment FK (`eq_id`), 6 budget components (`accuracy`, `uncertainty`, `kfactor`, `lc`, `resolution`, `repeatabilty`) each with `f1..f6` (`Yes`/`No` flag).
- **Scope Master (`/scopmaster`, 136 entries):** Gauge Type (`equ_type`), Least Count, Range From/To, Valid Date, Uncertainty, Confidence Level, Cal Location (`Permanent`/`Site`/`Mobile Facility`), Remark, multi-select `equip_use[]` (`ID. NAME || CODE || RANGE`) + `Print List`.

### 2.4 Other Masters (7 Modules)
- **Thread Ring/Plug Spec (`/Thread_plug_and_ring_master_con/new_data`, 985 entries):** `g_type` (`3` Plug / `4` Ring), `std_spfn`, Go/No-Go Max/Min/Wear Limits.
- **Taper Thread Readings (`/Taper_thread_pg_reading_con/new_data`, 102 entries):** `gtype` (`0` Plug / `1` Ring), `type` (`0` Gauge Plane / `1` Small End), `std_spfn`, Pitch Dia Max/Min, Max/Basic/Min Step, Total Length.
- **Readings Master (`/Reading_master_con/new_data`):** Gauge-keyed checkpoint values (`guage_id`, `range`) with AJAX add/list/delete.
- **Instrument Repair Master (`/Repair_con/new_data`):** Gauge, Type (`No Type`/`Digital`/`Vernier`/`Dial`), Make, Range, LC, Other, and dynamic repair part rows (`desc[]`, `rate[]`, `mk_other[]`).
- **Dial Table Master (`/Dial_table_master_con/new_data`):** Two-step generator (`range`, `travel` -> `gettable` -> step rows `turn[]`, `range[]`, `value[]`, `reading_opn[]` -> `saveTable`), infinite-scroll list (`#dyntable2`), and AJAX delete (`clearTable`).
- **Rate Master (`/Rate_master_con/new_data`, 200 pricelist rows):** Gauge + Range From/To + Rate, inline `.modify_form` update, and `Print Pricelist`.
- **Custom PO Rate Master (`/Rate_master_con/ponew_data`):** Parties configured as `Against PO` (18 options), 198-row editable table (`rateid[]`, standard `Rate[]`, `porate[]`, `discount[]`) with bidirectional `calDisc()` formula.

### 2.5 Reports & Account Settings
- **Master Equi. History Card (`Equi_history_con/historyCardForm` -> `getReport`):** Equipment selector -> printable ISO history card with equipment metadata, `ACC Limit` table, and calibration history rows.
- **Cust. Certi. Due Report (`Report_con/dueReportForm` -> `getDueReport`):** Party (`ALL` or single) + From/To Date -> 13-column due list (`Print` & `Back`).
- **LAB Inward Register (`Report_con/inward_cal_ReportForm` -> `get_inward_cal_Report`):** Party + Process (`All`/`Calibration`/`Repair`/`Calibration & Repairing`) + From/To Date -> 13-column inward-to-delivery register.
- **Pending Items (`Report_con/pending_gauges_ReportForm`):** Dual widget for `Pending Register` (`get_pending_gauges_Report`) and `Pending Invoice Register` (`get_pending_invoice_gauges_Report`), showing `Status` and `I/O/B` columns.
- **Change Password (`https://vmc.godlink.in/accountsetting`):** `oldpass`, `newpass1`, `newpass2` -> `POST changepassword_con/savechangepassword`.
