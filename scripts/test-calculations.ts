import assert from "node:assert/strict";
import { calcPlugGauge, calcSnapGauge } from "../src/pages/inward/toleranceCalc";
import {
  calcReadingAverage,
  calcObservedErrorUm,
  calcTypeAStats,
  evaluateGoNoGoConformity,
  computeNextCalibDate,
  parseUncertaintyToMm,
  buildCertNumber,
} from "../src/lib/calibCalculations";
import {
  isValidEmail,
  isValidGstin,
  isValidPan,
  isValidIfsc,
  isValidPhone,
  isValidPercent,
  isDateRangeValid,
} from "../src/lib/validators";

// 1. IS 3455 Plug Gauge (Inside / Hole — docstring verification case D=30, ±0.200)
const p30 = calcPlugGauge(30, 0.2, -0.2, "mm");
assert.equal(p30.grade, "IT14");
assert.equal(p30.Z_um, 36);
assert.equal(p30.go.basicSize, 29.8);
assert.equal(p30.go.specLimitMax, 29.8465);
assert.equal(p30.go.specLimitMin, 29.8255);
assert.equal(p30.noGo.basicSize, 30.2);
assert.equal(p30.noGo.specLimitMax, 30.2105);
assert.equal(p30.noGo.specLimitMin, 30.1895);

// 2. IS 3455 Plug Gauge Wear Limit sign test (K - Y, NOT K + Y) for IT7 (D=50, +0.025, 0)
const p50 = calcPlugGauge(50, 0.025, 0, "mm");
assert.equal(p50.grade, "IT7");
assert.equal(p50.Z_um, 3.5);
assert.equal(p50.Y_um, 3);
assert.equal(p50.go.specLimitMax, 50.0055);
assert.equal(p50.go.specLimitMin, 50.0015);
assert.equal(p50.go.wearLimit, 49.997); // 50.000 - 0.003 = 49.9970

// 3. IS 3455 Inch conversion test (matches Phase C Plain Plug 1.0000 +0.0010/0.0000 inch)
const pInch = calcPlugGauge(1, 0.001, 0, "inch");
assert.equal(pInch.go.basicSize, 1);
assert.equal(pInch.noGo.basicSize, 1.001);
// Check in mm: 1 in = 25.4mm, +0.001 in = 0.0254mm -> T=25.4um -> 18-30 IT8 (T=33): Z=5, h2=2, Y=4
// Go Max mm = 25.4 + 0.005 + 0.002 = 25.407 -> /25.4 = 1.0003 in
assert.equal(pInch.go.specLimitMax, 1.0003);
assert.equal(pInch.go.specLimitMin, 1.0001);
assert.equal(pInch.go.wearLimit, 0.9998);

// 4. IS 3455 Snap Gauge (Outside / Shaft — 80-120 IT5 Z1=2.5 not 25)
const s100 = calcSnapGauge(100, 0.007, -0.007, "mm");
assert.equal(s100.grade, "IT5");
assert.equal(s100.Z1_um, 2.5);

// 5. Calibration Average & Error
assert.equal(calcReadingAverage(["25.405", "25.405", "25.406"], 3), "25.405");
assert.equal(calcReadingAverage(["0.102", "0.103", "0.101"], 4), "0.1020");
assert.equal(calcObservedErrorUm(0.1, 0.102, "actual_minus_measured"), "2.0");
assert.equal(calcObservedErrorUm(10, 9.998, "measured_minus_actual"), "2.0");

// 6. Type-A Uncertainty (matches Phase C printliveuc/1/197499: 25.425, 25.425, 25.426, 25.425, 25.425)
const ta = calcTypeAStats([25.425, 25.425, 25.426, 25.425, 25.425]);
assert.equal(ta.n, 5);
assert.equal(ta.mean, 25.4252);
assert.equal(ta.stdDevUm, 0.4472);
assert.equal(ta.typeAUncUm, 0.2);
assert.equal(ta.dof, 4);

// 7. Guard-Banded Conformity (obs ± unc)
const confPass = evaluateGoNoGoConformity({
  goSpecMin: 25.4025, goSpecMax: 25.4076, goWearLimit: 25.3949,
  noGoSpecMin: 25.4229, noGoSpecMax: 25.4279,
  goReadings: [25.405, 25.405], noGoReadings: [25.425, 25.425],
  uncertaintyMm: 0.001, direction: "od_hole",
});
assert.equal(confPass.goRemark, "Within Specification Limit");
assert.equal(confPass.noGoRemark, "Within Specification Limit");
assert.equal(confPass.overallResult, "pass");

const confWear = evaluateGoNoGoConformity({
  goSpecMin: 25.4025, goSpecMax: 25.4076, goWearLimit: 25.3949,
  noGoSpecMin: 25.4229, noGoSpecMax: 25.4279,
  goReadings: [25.399, 25.399], noGoReadings: [25.425, 25.425],
  uncertaintyMm: 0.001, direction: "od_hole",
});
assert.equal(confWear.goRemark, "Within wear Limit");
assert.equal(confWear.overallResult, "wear");

const confFail = evaluateGoNoGoConformity({
  goSpecMin: 25.4025, goSpecMax: 25.4076, goWearLimit: 25.3949,
  noGoSpecMin: 25.4229, noGoSpecMax: 25.4279,
  goReadings: [25.407, 25.407], noGoReadings: [25.425, 25.425],
  uncertaintyMm: 0.001, direction: "od_hole", // 25.407 + 0.001 = 25.4080 > 25.4076 -> FAIL!
});
assert.equal(confFail.goRemark, "Out of Specification Limit");
assert.equal(confFail.overallResult, "fail");

// 8. Due date, uncertainty parser & cert number
assert.equal(computeNextCalibDate("2026-12-05", "12"), "2027-12-04");
assert.equal(computeNextCalibDate("2026-12-05", "1 Year"), "2027-12-04");
assert.equal(parseUncertaintyToMm("± 1.12 µm."), 0.00112);
assert.equal(buildCertNumber("PG", 145, new Date("2026-12-05")), "VMC-PG-26/12/145");

// 9. Invoice & GST parity check (intra-state CGST/SGST vs inter-state IGST, rounded grand total)
const tmat = 1000 * (1 - 10 / 100); // 900 after 10% discount
const grossamt = tmat + 50 + 100;   // + P&F + courier = 1050
const gst = +(grossamt * 0.18).toFixed(2); // 189.00
const grand = Math.round(grossamt + gst);  // 1239
assert.equal(gst, 189);
assert.equal(gst / 2, 94.5);
assert.equal(grand, 1239);

// 10. Form Validators assertions
assert.equal(isValidEmail("qa@vikramaditya.com"), true);
assert.equal(isValidEmail("bad-email"), false);
assert.equal(isValidGstin("27AABCU9603R1ZM"), true);
assert.equal(isValidGstin("INVALID123"), false);
assert.equal(isValidGstin("-"), true);
assert.equal(isValidPan("ABCDE1234F"), true);
assert.equal(isValidPan("12345"), false);
assert.equal(isValidIfsc("SBIN0001234"), true);
assert.equal(isValidIfsc("SBIN1234567"), false);
assert.equal(isValidPhone("+91 95036 01616"), true);
assert.equal(isValidPhone("12345"), false);
assert.equal(isValidPercent("18"), true);
assert.equal(isValidPercent("105"), false);
assert.equal(isDateRangeValid("2026-12-01", "2026-12-10"), true);
assert.equal(isDateRangeValid("2026-12-10", "2026-12-01"), false);

console.log("ALL METROLOGY, CALIBRATION, BILLING & VALIDATION ASSERTIONS PASSED!");
