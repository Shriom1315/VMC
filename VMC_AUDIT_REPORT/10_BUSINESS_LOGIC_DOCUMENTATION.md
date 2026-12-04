# 10 — Business Logic & Metrology Calculations Documentation

All formulas below were captured **verbatim** from `https://vmc.godlink.in/` (`/js/idlimit.js`, `/js/odlimit.js`, inline scripts in `new_nabl_certi`, `openchalan`, `printliveuc`, `Billing_con/open_bill`, `Rate_master_con/ponew_data`) and compared directly against `c:\Users\shrio\Downloads\VMC\src\`.

---

## 1. IS 3455 Gauge Tolerance & Wear Limit Formulas

### 1.1 Original `idlimit.js` (`idcal()`) & `odlimit.js` (`odcal()`) — Verbatim

* **Unit Conversion (`unit == 2`, inches -> mm):** Multiply inputs `K` and `G` by `25.400000025908` before table lookup, then divide resulting limits by `25.400000025908` and format `.toFixed(4)`.
* **Workpiece Tolerance:** `T = ((G - K) * 1000)` (µm), looked up by nominal size range `(0..3, 3..6, 6..10, 10..18, 18..30, 30..50, 50..80, 80..120, 120..180, 180..250, 250..315, 315..400, >400)` to obtain `(h2, hp2, Y, Z, alfa)`, each divided by `1000` (mm).

1. **Original `cal_idbs()` + `idcal()` (`/js/idlimit.js`):**
   - `bsgo_id = idsize + idut` (`G`), `bsng_id = idsize + idlt` (`K`)
   - `go_up = G - Z + h2`, `go_dwn = G - Z - h2`
   - `go_wear_lmt = G + Y - alfa`
   - `no_go_up = K + alfa + h2`, `no_go_dwn = K + alfa - h2`
   *(Note: Mathematically, `G - Z` is the IS 3455 Table 3 Shaft/Outside Go gauge formula, even though the legacy script names it `idlimit.js`.)*

2. **Original `cal_odbs()` + `odcal()` (`/js/odlimit.js`):**
   - `od_bsgo = odsize + odlt` (`K`), `od_bsng = odsize + odut` (`G`)
   - `go_up = K + Z + h2`, `go_dwn = K + Z - h2`
   - `go_wear_lmt = K - Y + alfa`
   - `no_go_up = G - alfa + h2`, `no_go_dwn = G - alfa - h2`
   *(Mathematically, `K + Z` is the IS 3455 Table 2 Hole/Inside Go gauge formula.)*

### 1.2 Defects Found in New `src/pages/inward/toleranceCalc.ts` & `InwardItemForm.tsx`

| Defect | Observed in New Code | Impact |
|---|---|---|
| **Wear Limit Sign Error** | `toleranceCalc.ts:19` docstring states `Go Wear = K - Y/1000`, matching original `odlimit.js` (`K - Y + alfa`), **but `L568` executes `r4(K + Y)`**! | Moves Plug Go Wear Limit in the wrong direction for IT6–IT8 grades (`Y > 0`). |
| **Shifted `Z`/`Z1` Lookup Values** | `PLUG_TABLE` & `SNAP_TABLE` rows `18-30` through `120-180` (`L156-216`, `L349-413`) shifted `Z`/`Z1` by 1 IT grade (`18-30` IT14 has `Z=72` instead of `36`). | Fails its own verification comment at `L50-54`: `calcPlugGauge(30, 0.2, -0.2)` returns `29.8825` instead of `29.8465`. |
| **Gauge-Type Routing Mismatch** | `InwardItemForm.tsx:21-29` `SNAP_GAUGE_TYPES` only lists `"Fixed Snap Gauge"`, `"Go,No-go Ring gauge"`, `"Plain Ring Gauge"` — omitting `"OD Limit Gauge"` (the default gauge type). | `"OD Limit Gauge"` executes Inside/Hole (`calcPlugGauge`) math instead of Outside/Shaft math. |
| **Missing Inch Conversion** | `toleranceCalc.ts` assumes `mm` always. | `unit === "inch"` produces invalid limits. |

---

## 2. Measurement Averaging, Error & Guard-Banded Conformity

### 2.1 Original Formulas
* **Average of 3 Readings:**
  - Standard instruments (`error_cal38`, `error_cal40`, `error_cal6`): `((rd1 + rd2 + rd3) / 3).toFixed(4)`
  - Snap gauge (`error_cal16`): `((rd1 + rd2 + rd3) / 3).toFixed(3)`
* **Observed Error (µm):**
  - External Micrometer (`error_cal38`): `((measured - cal) * 1000).toFixed(1)`
  - Fixed/Caliper (`error_cal40` / `error_cal_direct`): `((cal - measured) * 1000).toFixed(1)`
  - 2-axis (`error_cal15a/b`): `((size - Math.min(rd1_avg, rd2_avg)) * 1000).toFixed(1)`
* **Guard-Banded Conformity (`getRemark()`, `getRemark1()`, `getRemark3()`, `getRemark4()`):**
  - Evaluates **both** `obs + unc` and `obs - unc` (rounded `.toFixed(4)`) across two measurement positions (`g` and `g1`, `ng` and `ng1` -> 4 bounds for Go, 4 bounds for No-Go):
    - Code `1` (**Within Specification Limit**): `go_sl_min <= bound <= go_sl_max`
    - Code `2` (**Within Wear Limit**): between spec limit and `go_wear_lmt` (`go_sl_max < bound <= go_wear_lmt` for `getRemark`, or `go_wear_lmt <= bound < go_sl_min` for `getRemark1`)
    - Code `0` (**Out of Specification Limit**): outside spec & wear limits
  - Go overall: `'Out of Specification Limit'` if any bound is `0`; `'Within Specification Limit'` if all 4 are `1`; else `'Within wear Limit'`.
  - No-Go overall: `'Within Specification Limit'` only if all 4 bounds are `1`; else `'Out of Specification Limit'` (except `getRemark3/4` which also handle No-Go wear limits when `nogo_wear_lmt != 0`).

### 2.2 New App Gaps
* `CalibrationStatusPage.tsx:716-724` always computes `(act - dim) * 1000` in `µm`, labels the column `(MM)`, lacks `.toFixed(3)` snap rounding, lacks guard-banded conformity evaluation, and `CertificateHistoryPage.tsx:177` hardcodes `"pass"`.

---

## 3. Type-A Repeatability & Uncertainty (`printliveuc`)

* **Original Formula (for $n = 5$ readings $X_1 \dots X_5$):**
  $$\bar{x} = \frac{1}{n}\sum_{j=1}^{n} X_j, \qquad s(x) = \sqrt{\frac{\sum_{j=1}^{n}(X_j - \bar{x})^2}{n - 1}}, \qquad u(x) = \frac{s(x)}{\sqrt{n}}, \qquad \nu_i = n - 1 = 4$$
* **New App Status:** Missing. `CalibrationStatusPage.tsx:835` hardcodes `{ x1: 0, x2: 0, x3: 0, avg: 0, stdDev: 0 }` and `CalibDatasheet.tsx:176-177` prints static `0.0000`.

---

## 4. Billing, Discounts, Custom PO Rates & GST

* **Original Billing (`Billing_con/open_bill`):**
  1. Calibration Total: $\sum (\text{qty}_i \times \text{calib}_i)$; Repair Total: $\sum \text{repair}_i$ (or $\times \text{qty}$ on manual rows).
  2. Party Discount (`get_partyinfo`): `discount_amt = total_calib * (disc_pct / 100)`, `r_discount_amt = total_repair * (r_disc_pct / 100)`.
  3. Subtotal (`tmat`): `total_calib + total_repair - discount_amt - r_discount_amt`.
  4. P&F (`pfamt`): `(tmat * (pfpercent / 100)).toFixed(2)`.
  5. Gross Taxable (`grossamt`): `tmat + pfamt + courier_charge`.
  6. GST (`18%`): `tgstamt = (0.18 * grossamt).toFixed(2)` -> CGST 9% + SGST 9% (or IGST 18% per party `gst_type`).
  7. Rounded Grand Total: `Math.round(grossamt + tgstamt).toFixed(2)`.
* **Original Custom PO Rate (`calDisc()`):**
  - From PO Rate: $\text{discount} = (100 - (\text{porate} / \text{rate}) \times 100).\text{toFixed}(2)$
  - From Discount %: $\text{porate} = (\text{rate} - \text{rate} \times (\text{discount} / 100)).\text{toFixed}(2)$
* **New App Status:** `SalesInvoicePage.tsx:286-293` matches the arithmetic order (`preGst = taxableTotal + courier + pfAmt`, `gstAmt = Math.round(preGst * 0.18 * 100)/100`, `netAmt = Math.round(grossAmt)`), **but** never auto-fetches party discount or `rates`/`custom_po_rates` (defaults outward rate to `150`), and prints CGST+SGST only (no IGST). `GSTReportPage.tsx:24` ignores `gst_amount` and recomputes `taxable * 0.09` CGST + SGST.
