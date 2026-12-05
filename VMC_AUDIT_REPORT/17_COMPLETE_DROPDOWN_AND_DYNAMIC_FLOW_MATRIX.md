# 17 — Complete Dropdown Options, Dynamic Table Structures & Demo Flow Audit (`https://vmc.godlink.in/`)

**Audit Mode:** Live authenticated revisit of `https://vmc.godlink.in/` using isolated demo data (`VMC_REENGINEERING_AUDIT_001` — Party `1217`, Inward Challan `19804`, Inward Item `197499` / `26120472`, Cert `VMC-PG-26/12/145`, Outward `16148`) plus read-only enumeration of all dropdowns and dynamic sub-forms. **Zero existing operational records were modified or deleted**, `save_bill` was never submitted, and all demo items/party were safely cleaned up (`deletegauge`, `remove_ourward`, `Party_con/delete_records`, `Reading_master_con/delete_record`).

---

## 1. End-to-End Demo Flow Verification (`VMC_REENGINEERING_AUDIT_001`)

| Stage | Action & Dropdown Changes Tested | Observed Result & Persistence | Original Bugs / Quirks Discovered |
|---|---|---|---|
| **1. Party Create** (`/party`) | Created `VMC_REENGINEERING_AUDIT_001` (`gst_type=0` CGST/SGST, `rate_type=0` Fix Discount `10%`, `billingFirm=1`, `accessParty=105`) | Returned `{"status":"success"}`, assigned **PID `1217`**, added to `#dyntable` (`310` -> `311` options in `accessParty`). | AJAX-prepended row passes only 7 args to `edit(...)` with unescaped quotes until page reload. |
| **2. Party Edit** (`/party`) | Edited `#p1217` ONLY: `gst_type` `0 -> 1` (IGST), `rate_type` `0 -> 1` (Against PO), `billingFirm` `1 -> 2` | Persisted on reload (`edit(1217,...,'1','1','10',...,2)`). Party `1217` immediately appeared in `Custom PO Rate Master` (`partyid`: `18 -> 19`). | `#erate_type` calls `onchange="erate_type();"` instead of `erateType()` (`TypeError`), failing to reset `ediscout_rate` (`10`) to `0`. |
| **3. Inward Challan** (`/inwardmaster`) | Selected `pid=1217` (`getPartyData`), created Challan (`dcno=VMC_REENGINEERING_AUDIT_001`), then edited `calmethod` `1->2`, `compliancestmt` `1->2`, `billingFirm` `2->1` | `getPartyData` auto-filled `accessParty=105`, methods, `billingFirm=2` (did NOT fill `bid`/`did`). Created **`iw_id=19804`**. `Billing` confirmed `19804.billingFirm` updated to `1` in DB. | `#new_form_submit` has 4 HTML `id`/`name` off-by-one shifts (`edispchmode`->`collectionmode`, etc.). Clicking `Edit` pops debug `alert(compliancestmt);` and `edit(...)` shows stale `billingFirm=2`/`calmethod=1` even after update. |
| **4. Inward Item Create & Edit** (`openchalan/19804/1217`) | Added `Plain Plug Gauge.` (`g_name=9`, `op_method1=2` Grade `20 H7`, `unit=1` mm, `calimethod=1` NABL). Edited `edit_iw_item/1/197499/19804`: changed `op_method1` `2->1` (`1.0000 +0.0010/0`), `unit` `1->2` (inch), `cal_loc` `Permanent->Site`, `calimethod` `1->2` (Non-NABL). | Created **`item_id=197499`**, **`lab_id=26120472`**. Edit persisted: `#dyntable` updated to `1.0000 (0.0010/0.0000) inch.`. | On `edit_iw_item`, `#guageid` only contains the item's existing gauge (`9`), so gauge type cannot be changed after creation. `#certtype` has duplicate `value="42"`. |
| **5. OA / Proforma** (`open_pi/19804/1217/0`) | Opened OA preview (read-only) | Displayed `197499` rate `120`, prefilled `10%` discount from un-reset `discout_rate`. | Rendered **2 duplicate rows** (`total_calibration=240`), PHP Notice `$disc`, duplicate hidden `name="net_amount_rs"`. |
| **6. Calibration Create & Edit** (`NABL_con`) | Created `NON-NABL` cert for `197499` (`inch` auto-converted to `mm` `25.4000` in form, entered Go `25.405` / NoGo `25.425` / Type-A `25.425..25.426`). Edited `edit_nabl_certi/1/197499`: changed `certigaugename` & `reading111..113` -> `25.406`. | Issued **`VMC-PG-26/12/145`**. `printnable_certificate/1/197499` converted mm readings back to `1.0002 / 1.0010 inch`. `Print live UC` showed `Mean=25.4252, s(x)=0.4472 µm, u(x)=0.2000 µm, vi=4`. Edit persisted on reload. | `NABL` link (`/1`) did NOT block `inch` / `Non-NABL` item. `Print H` threw PHP Notice `$bc_data`. `Pending Items` still marked Non-NABL item `Not Cali.`. |
| **7. Outward & Print** (`Gauge_outward_con`) | Created Outward **`ow_id=16148`**, attached `197499` via `.add` (`POST /add_outward/197499/16148/1217`), checked `print_outward_chalan/16148`. | Moved `197499` to `#dyntable`; `Pending Register` dropped `1->0`, `Pending Invoice Register` rose `0->1` (`I/O/B: 19804/16148/0`). | AJAX `get_outward_item_list` rendered `STATUS: Non NABL Calibrate` (with raw PHP tag in `<tr id>`), whereas full reload showed `STATUS: Not Calibrate`. |
| **8. Billing Lookup & Calc** (`Billing_con/open_bill`) | Selected `p_id=1217` (`get_partyinfo`), loaded `otw_id=16148` (`get_guage_list_to_billi`), tested `net()` math (`120+30`, `10%` disc, `5%` P&F, `50` courier) without saving. | `get_partyinfo` returned `{"statusCode":200,"rate":"10"}`; `billingFirm=1` returned `197499` (confirming Inward update). Math yielded `226.26` -> `226.00`. | `get_partyinfo` returns `rate` only (no IGST flag or `rate_type`). `open_bill` lacks `#add_row` button referenced by JS and ignores `salesReport` party filter on `new_data`. |
| **9. Reports & Safe Cleanup** | Queried Due Report (`pid=1217`), Inward Reg (`pid=1217`), Pending Items (`pid=1217`). Then removed `197499` from Outward (`remove_ourward`), deleted `197499` (`deletegauge`), soft-deleted Party `1217` (`delete_records`). | Due Report showed `Due: 04-12-2027`; Inward Reg showed `197499`. Item deletion succeeded even after cert/outward; Party `1217` soft-disabled (`accessParty` back to `310`). | Item deletion is not blocked by existing calibration certificates; missing `type` on Pending Items throws HTTP 500 SQL syntax error. |

---

## 2. Complete `<select>` Dropdown Dictionary (All Pages)

### 2.1 Party Master (`/party`) & Inward Master (`/inwardmaster`)
| Field (`name`) | Page(s) | Exact Options (`value`: `label`) |
|---|---|---|
| `gst_type` | Party | `""`, `"0": "CGST/SGST"`, `"1": "IGST"` |
| `rate_type` | Party | `""`, `"0": "Fix Discount %"`, `"1": "Against PO"` |
| `accessParty` / `g_id` | Party, Inward | `""` + all active parties (`310` baseline, `311` with demo party) |
| `pid`, `bid`, `did` | Inward | `""` + all active parties (`pid` triggers `getPartyData` -> fills `g_id`, methods, `billingFirm`; does **not** fill `bid`/`did`) |
| `calmethod` | Party, Inward | `""`, `"1": "Lab Method"`, `"2": "Customer Specified Method"` |
| `reportingmethd` | Party, Inward | `""`, `"1": "Lab Format"`, `"2": "Customer Specified Format"` |
| `collectionmode` | Party, Inward | `""`, `"1": "By Hand"`, `"2": "By Courior"` *(ID shift bug in Inward `#new_form_submit`)* |
| `dispchmode` | Party, Inward | `""`, `"1": "By Hand"`, `"2": "By Courior"` *(ID shift bug in Inward `#new_form_submit`)* |
| `compliancestmt` | Party, Inward | `""`, `"1": "Required"`, `"2": "Not Required"` *(ID shift bug in Inward `#new_form_submit`)* |
| `dicisnrule` | Party, Inward | `""`, `"1": "Yes"`, `"2": "No"` *(ID shift bug in Inward `#new_form_submit`)* |
| `billingFirm` | Party, Inward | `""`, `"1": "Vikramaditya Metrology"`, `"2": "Vikramaditya Enterprises"`, `"3": "Swarup Enterprises"` |

### 2.2 Gauges Master (`/Gaugemaster`) — All 38 `g_type` Codes (`#g_type`)
`""`, `1 OD Limit Gauge`, `2 ID Limit Gauge`, `3 Plain Thread Plug Gauge`, `4 Plain Thread Ring Gauge`, `5 Master Piece`, `6 Master Ring`, `7 ID Master`, `8 V Block`, `9 Bench Center`, `10 Dial Snap Guage`, `11 Surface Plate`, `12 Angle Plate`, `13 Spline Guage`, `14 Pressuer Gauge`, `15 Slip/ Feeler Guage`, `16 Compator Stand`, `17 Surface Roughness Master/Tester`, `31 Caliper`, `32 Depth Caliper`, `33 Internal Dial Caliper`, `34` *(blank in New; `"Micrometer"` in Edit)*, `35 Electronic Height Guage`, `36 Height Gauge`, `37` *(blank)*, `38 External Micrometer`, `39 Internal Micrometer`, `40 Fixe Range Gauge`, `41 Digital Dial Guage`, `42 Plunger Dial`, `43 Lever Dial`, `44 Fixe Range Gauge (Degree, Min)`, `51 Taper Thread Plug Guage`, `52 Taper Thread Ring Guage`, `53 Plain Taper Ring Guage`, `54 Plain Taper Plug Guage`, `55 Taper Plug Guage` *(missing in Edit `#eg_type`)*, `56 Taper Ring Guage` *(missing in Edit `#eg_type`)*.

### 2.3 Masters, Other Masters, Billing & Reports Dropdowns
- **Equipment History (`eq_id`):** `50` options (`""` + 49 equipments `98..146`); Edit renders `51` (duplicates selected).
- **Uncertainty Master:** `eq_id` (`50` options); `f1`..`f6`: `""`, `"1": "Yes"`, `"0": "No"`.
- **Scope Master:** `equ_type` (`76` options: `""` + 75 gauges); `cal_loc`: `""`, `"Permanent Facility"`, `"Site Facility"`, `"Mobile Facility"`; `equip_use[]` (multi-select, `50` options `"<id>. <name> || <code> || <range>"`); `equip_use1[]` (`1` empty option).
- **Thread Ring/Plug Spec (`g_type`):** `""`, `"3": "Thread Plug Gauge"`, `"4": "Thread Ring Gauge"` *(switching does NOT alter sub-table)*.
- **Taper Thread Readings:** `gtype`: `""`, `"0": "Plug"`, `"1": "Ring"`; `type`: `""`, `"0": "Guage Plane"`, `"1": "Small End"` *(switching does NOT alter sub-table)*.
- **Readings Master (`guage_id`):** `76` options -> AJAX `get_reading_data` returns `["","Reading Value","Action"]` (`Caliper` = 18 rows, `Plain Plug Gauge.` = 0, `External Micrometer.` = 280).
- **Instru. Repair Master:** `guage_id` (`76` options -> `get_instru_data_ajax` returns `#dyntable` `["","Id","Name","Make","Size","Other","Action"]`); `gtype`: `""`, `"0": "No Type"`, `"1": "Digital"`, `"2": "Vernier"`, `"3": "Dial"`; `datalist#make`: `Original`, `Indian`.
- **Dial Table Master (`dtype` after `gettable`):** `""`, `"Plunger": "Plunger Dial"`, `"Lever": "Lever Dial"`; `range=10, travel=1` generates **101** step rows (`turn` 1..11, `0..10` in `0.1` steps) with `flagChk` checkboxes toggling `reading_opn[]` (`0`/`1`).
- **Rate Master (`guage_id`):** `76` options -> `get_reading_data` returns `["","Range","Rate","Action"]` with inline `.modify_form` (`Caliper` = 4 rows, `Plain Plug` = 7, `External Micrometer` = 7).
- **Custom PO Rate Master (`partyid`):** `""` + all `rate_type=1` ("Against PO") parties (`18` -> `19` with demo `1217`); 198 pre-rendered rate rows (`rateid[]`, disabled `Rate[]`, `porate[]`, `discount[]`).
- **Billing (`billingFirm`):** `""`, `"0": "Temp"`, `"1": "Vikramaditya Metrology"`, `"2": "Vikramaditya Enterprises"`, `"3": "Swarup Enterprises"`; `datalist#hsnno`: `998346`, `998729`, `9017 3010`, `9017 8000`.
- **Reports:** `NABL_con` `pid` (`"0": "ALL"` + parties; `pid=""` crashes SQL `500`), `gid` (`"0": "ALL"` + 75 gauges); `inward_cal_ReportForm` & `pending_gauges_ReportForm` `type`: `""` (crashes Pending Items SQL `500`), `"1,2,3": "All"`, `"1": "Calibration"`, `"2": "Repair"`, `"3": "Calibration & Repairing"`.

---

## 3. Open Challan (`openchalan`) Dropdowns & Complete 75-Gauge -> `#gy*` Mapping

### Common Item Dropdowns
- `g_name` (`76` options), `gclass` (`""`, `0:No Type`, `1:Digital`, `2:Vernier`, `3:Dial`), `#certtype` (`37` options), `processid` (`1:Calibration`, `2:Repair`, `3:Calibration & Repairing`, `4:Data Save Only`), `unit` (`""`, `1:mm`, `3:μm`, `2:inch`, `4:Kg/cm2`, `5:bar`, `6:Pa`, `7:Degree`, `8:°C`, `9:Psi`), `cal_loc` (`""`, `Permanent Facility`, `Site Facility`, `Mobile Facility`), `calimethod` (`""`, `1:NABL`, `2:Non NABL`).

### Dynamic `#gy*` Table Structures by `g_type` (Verified via `get_guage_id`)

| `g_type` | Mapped Gauges (`gauges.id`) | Dynamic Sub-Form / Table Structure & Dropdowns |
|---|---|---|
| `1` (`#gy1`) | `9, 10, 19, 30, 79, 81` (6) | `op_method1` (`2:Grade`, `1:Tolerance`, `0:Direct Go/No`), `grade` (`H5..H11`), `basic_size1`/`upper_t1`/`lower_t1`, Go/No-Go limits table (`od_bsgo1..sp_lmt_mn_ng1`) via `odcal()` / `odGrdCal()` |
| `2` (`#gy2`) | `36, 49, 52, 56` (4) | `op_method` (`2:Grade`, `1:Tolerance`, `0:Direct Go/No`), `idgrade` (`h5..h11`), `basic_size`/`upper_t`/`lower_t`, Go/No-Go limits table (`od_bsgo..sp_lmt_mn_ng`) via `idcal()` / `idGrdCal()` |
| `3` (`#gy3`) | `20` Plain Thread Plug (1) | `std_spec3` (`638` opts) -> `get_std_spec_data` injects Go/No-Go thread wear limits (`wear_lmt_mx_go..nogoWear_lmt`) |
| `4` (`#gy4`) | `21` Plain Thread Ring (1) | `std_spec4` (`349` opts) -> `get_std_spec_data` injects same 6 Go/No-Go inputs *(single-quote spec throws SQL 500)* |
| `5` (`#gy5`) | `18, 22, 38, 39, 59, 83` (6) | Dynamic `#eq_table` (`#tbody5`, `#add_row5`) with `basci_size_mp[]` |
| `6`, `7`, `8`, `9`, `16` | `3,48` (`6`); `24,71` (`7`); `1,35,80` (`8`); `34` (`9`); `8` (`16`) | Single spec/size input (`basci_size_mr`, `basci_size_idm`, `range8`, `range9`, `sapecificateion16`) |
| `10`, `14`, `17` | `15` (`10`); `55` (`14`); `60,61` (`17`) | Range / LC inputs (`range_from*`, `range_to*`, `least_count*`) |
| `11` (`#gy11`) | `42` Surface Plate (1) | `material` (`1:Granite`, `2:Cast Iron`), `length`, `width`, `bsize`, `surface_method` (`0:Division`, `1:μm/block size`, `2:μm/mtr.`) -> `surfaceMethod()` |
| `13` (`#gy13`) | `41, 43` Spline Plug/Ring (2) | `spfn13` + 5-row spline spec table (`a`, `b1/b2`, `c1/c2`, `d`, `dbp/dbp2`) |
| `15` (`#gy15`) | `46, 47, 51` Slip/Pin/Wire Box (3) | `spfn` + dynamic `#eq_table` (`#tb`, `#add_r`) with `size_mp[]` |
| `31, 32, 35, 36, 38, 39, 40, 41` | `11`; `12`; `32,62`; `33`; `5,17,76`; `2`; 17 fixed/bore gauges (`40`); `4,53,72` (`41`) | Range From (`range_from*`), Range To (`range_to*`), Least Count (`least_count*`) |
| `42` (`#gy42`), `43` (`#gy43`) | `44` Plunger (`42`), `45` Lever (`43`) | Range From, Range To, Least Count + Dial Table selector `tbl42` (`34` opts) / `tbl43` (`8` opts) |
| `44` (`#gy44`) | `58, 64, 66` Angle/Level (3) | `range_from44`, `range_to44`, `least_count44`, `lcunit44` |
| `51` (`#gy51`) | `25, 78` Taper Thread (2) | `std_spec51` (`103` opts) -> `get_std_spec_data` injects Pitch Dia, Max/Basic/Min Step, Total Length |
| `53` (`#gy53`), `54` (`#gy54`) | `7` Taper Ring (`53`), `6` Taper Plug (`54`) | `specification53` (`53`); `specification54` + Go/No-Go table `cal54()` (`54`) |

---

## 4. Calibration Certificate (`new_nabl_certi`) Templates Across All 30 `cert_type` Values

- **Common Dropdowns:** `cal_loc` (`Permanent Facility`, `Site Facility`, `Mobile Facility`), `cal_type` (`F:Fully`, `P:Partially`), `unit` (`9` global options or `2` inside Go/No-Go `1:mm`/`2:inch`), `eq_history_used[]` (`49` valid master equipment history items). Only `surface_method` (`g_type=11`) alters the calculation grid (`#surbtn` -> `POST /Calibration/calculation`); all other templates are driven by `{cert_type}` in the route.
- **Template Groups:**
  - **Go/No-Go 4×3 Attribute Grid + Type A (`rd1..rd5`):** `1` (`error_cal16` + `getRemark1`), `2` (`error_cal16` + `getRemark`), `3` (Thread Plug `d,c,p,p1,ga,gb,na,nb` + `getRemark3`), `4` (Thread Ring + `getRemark4`), `54` (Plain Taper Plug `a54..c54` + `getRemark54`).
  - **Dynamic Variable Multi-Row `error_cal38` / `error_cal40` (`measured_dimension[]`, `reading1..3[]`, `actual_reading[]`, `observed_error[]`, `set_flag[]`):** `10` (Dial Snap), `31` (Caliper 3-mode Outside/Inside/Depth), `32` (Depth Caliper), `35` & `36` (Height Gauges), `38` & `39` (Ext/Int Micrometer + `setting1..6`/`actual1..6` + `parallsm`/`flatness`), `40` (`error_cal40` sign-flipped `(cal-measured)*1000`), `41` (17-row Digital Dial).
  - **Specialized Fixed/Multi-Row Grids:** `5` (Master Piece `error_cal5`), `6` (Master Ring X/Y `error_cal6`), `7` (ID Master 2-row), `8` (Angle/V-Block 15-row), `9` (Bench Center 3-row), `11` (Surface Plate 5×5 flatness grid + 15-row Grade table), `13` (Spline 5-row), `15` (Slip Gauge Box 83-row `r11..r13`, `r21..r23`, `devatcenter`, `error_cal15a`), `16` (Comparator Stand 3-row), `17` (Surface Roughness 10-row 4-channel `Ra`), `42` (Plunger Dial 25-row Up/Down + `tbl1..4`), `43` (Lever Dial 11-row Stylus Up/Down + `tbl1..8`), `44` (Header + `rd1..rd5` only), `51` (Taper Thread 5-row).
  - **Broken/Unused Templates (`0` records in DB):** `14` (Pressure Gauge — no form rendered, 14 PHP errors) and `53` (Plain Taper Ring — 78 PHP errors).
