/**
 * Shared Metrology & Calibration Calculation Library
 * Verified against original VMC JavaScript engines (idlimit.js, odlimit.js,
 * error_cal16, error_cal38, error_cal40, getRemark*, printliveuc).
 */

export const INCH_TO_MM = 25.400000025908;

export type ErrorSignMode = "measured_minus_actual" | "actual_minus_measured";

/** Computes 3-reading average formatted to `decimals` (3 for snap/attribute, 4 for variable). */
export function calcReadingAverage(readings: (string | number)[], decimals: 3 | 4 = 4): string {
  const nums = readings
    .map(v => (typeof v === "number" ? v : parseFloat(String(v).trim())))
    .filter(n => !isNaN(n));
  if (nums.length === 0) return "";
  const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
  return avg.toFixed(decimals);
}

/**
 * Computes observed error in micrometers (µm) formatted to 1 decimal place.
 * - `measured_minus_actual` matches `error_cal38` (Micrometers, Internal, Height): `(nominal - actual) * 1000`
 * - `actual_minus_measured` matches `error_cal40` / `error_cal_direct`: `(actual - nominal) * 1000`
 */
export function calcObservedErrorUm(
  nominalStr: string | number,
  actualStr: string | number,
  mode: ErrorSignMode = "actual_minus_measured"
): string {
  const nominal = typeof nominalStr === "number" ? nominalStr : parseFloat(String(nominalStr).trim());
  const actual = typeof actualStr === "number" ? actualStr : parseFloat(String(actualStr).trim());
  if (isNaN(nominal) || isNaN(actual)) return "";
  const diff = mode === "measured_minus_actual" ? nominal - actual : actual - nominal;
  return (diff * 1000).toFixed(1);
}

export interface TypeAStats {
  n: number;
  mean: number;
  stdDevUm: number;
  typeAUncUm: number;
  dof: number;
  residualsUm: number[];
}

/** Computes Type-A repeatability stats from 3–10 readings (matching original `printliveuc`). */
export function calcTypeAStats(readings: number[]): TypeAStats {
  const valid = readings.filter(v => !isNaN(v));
  const n = valid.length;
  if (n === 0) {
    return { n: 0, mean: 0, stdDevUm: 0, typeAUncUm: 0, dof: 0, residualsUm: [] };
  }
  const mean = valid.reduce((a, b) => a + b, 0) / n;
  const residualsUm = valid.map(x => (x - mean) * 1000);
  if (n < 2) {
    return { n, mean, stdDevUm: 0, typeAUncUm: 0, dof: 0, residualsUm };
  }
  const sumSqUm = residualsUm.reduce((acc, r) => acc + r * r, 0);
  const stdDevUm = Math.sqrt(sumSqUm / (n - 1));
  const typeAUncUm = stdDevUm / Math.sqrt(n);
  return {
    n,
    mean: Number(mean.toFixed(5)),
    stdDevUm: Number(stdDevUm.toFixed(4)),
    typeAUncUm: Number(typeAUncUm.toFixed(4)),
    dof: n - 1,
    residualsUm: residualsUm.map(r => Number(r.toFixed(3))),
  };
}

export interface ConformityInput {
  goSpecMin: number;
  goSpecMax: number;
  goWearLimit: number | null;
  noGoSpecMin: number;
  noGoSpecMax: number;
  noGoWearLimit?: number | null;
  goReadings: number[];    // e.g. [posA, posB]
  noGoReadings: number[];  // e.g. [posA, posB]
  uncertaintyMm: number;   // expanded uncertainty in mm (e.g. 0.0011)
  /** "od_hole" (plug gauge, wear < specMin, matches getRemark1) vs "id_shaft" (snap/ring, wear > specMax, matches getRemark) */
  direction: "od_hole" | "id_shaft";
}

export interface ConformityResult {
  goRemark: "Within Specification Limit" | "Within wear Limit" | "Out of Specification Limit" | "";
  noGoRemark: "Within Specification Limit" | "Within wear Limit" | "Out of Specification Limit" | "";
  overallResult: "pass" | "wear" | "fail";
  conformityStatement: string;
}

function r4num(v: number): number {
  return Number(v.toFixed(4));
}

/**
 * Guard-banded conformity evaluation matching original `getRemark()` / `getRemark1()` / `getRemark3()` / `getRemark4()`.
 * Every observed value is evaluated at both `obs + unc` and `obs - unc`.
 */
export function evaluateGoNoGoConformity(input: ConformityInput): ConformityResult {
  const unc = Math.abs(input.uncertaintyMm || 0);
  if (input.goReadings.length === 0 && input.noGoReadings.length === 0) {
    return { goRemark: "", noGoRemark: "", overallResult: "pass", conformityStatement: "-" };
  }

  const classifyGoBound = (bound: number): 0 | 1 | 2 => {
    const b = r4num(bound);
    const min = r4num(input.goSpecMin);
    const max = r4num(input.goSpecMax);
    if (b >= min && b <= max) return 1; // Within Spec
    if (input.goWearLimit !== null && !isNaN(input.goWearLimit)) {
      const wear = r4num(input.goWearLimit);
      if (input.direction === "od_hole") {
        // Plug gauge wears downward: wear <= b < min
        if (b >= wear && b < min) return 2;
      } else {
        // Snap/Ring gauge wears upward: max < b <= wear
        if (b > max && b <= wear) return 2;
      }
    }
    return 0;
  };

  const classifyNoGoBound = (bound: number): 0 | 1 | 2 => {
    const b = r4num(bound);
    const min = r4num(input.noGoSpecMin);
    const max = r4num(input.noGoSpecMax);
    if (b >= min && b <= max) return 1;
    if (input.noGoWearLimit != null && !isNaN(input.noGoWearLimit) && input.noGoWearLimit !== 0) {
      const wear = r4num(input.noGoWearLimit);
      if (b > max && b <= wear) return 2;
    }
    return 0;
  };

  const goCodes = input.goReadings.flatMap(obs => [classifyGoBound(obs + unc), classifyGoBound(obs - unc)]);
  const noGoCodes = input.noGoReadings.flatMap(obs => [classifyNoGoBound(obs + unc), classifyNoGoBound(obs - unc)]);

  let goRemark: ConformityResult["goRemark"] = "";
  if (goCodes.length > 0) {
    if (goCodes.includes(0)) goRemark = "Out of Specification Limit";
    else if (goCodes.every(c => c === 1)) goRemark = "Within Specification Limit";
    else goRemark = "Within wear Limit";
  }

  let noGoRemark: ConformityResult["noGoRemark"] = "";
  if (noGoCodes.length > 0) {
    if (noGoCodes.includes(0)) noGoRemark = "Out of Specification Limit";
    else if (noGoCodes.every(c => c === 1)) noGoRemark = "Within Specification Limit";
    else noGoRemark = "Within wear Limit";
  }

  let overallResult: "pass" | "wear" | "fail" = "pass";
  if (goRemark === "Out of Specification Limit" || noGoRemark === "Out of Specification Limit") {
    overallResult = "fail";
  } else if (goRemark === "Within wear Limit" || noGoRemark === "Within wear Limit") {
    overallResult = "wear";
  }

  const conformityStatement =
    overallResult === "fail"
      ? "Does not conform to specification (Out of Specification Limit)"
      : overallResult === "wear"
        ? "Conforms within Wear Limit"
        : "Conforms to specification (Within Specification Limit)";

  return { goRemark, noGoRemark, overallResult, conformityStatement };
}

/** Computes `next_calib_date` (YYYY-MM-DD) from `calibDateStr` and `freqStr` (e.g. "12", "1 Year", "6 Months"). */
export function computeNextCalibDate(calibDateStr: string, freqStr: string): string {
  if (!calibDateStr) return "";
  const d = new Date(calibDateStr);
  if (isNaN(d.getTime())) return "";

  const lower = (freqStr || "").toLowerCase().trim();
  let months = 12;
  const match = lower.match(/(\d+)\s*(mon|m|yr|year|y)?/);
  if (match) {
    const val = parseInt(match[1], 10);
    if (!isNaN(val) && val > 0) {
      if (match[2] && (match[2].startsWith("y"))) {
        months = val * 12;
      } else if (match[2] && match[2].startsWith("m")) {
        months = val;
      } else if (val <= 5 && !lower.includes("month")) {
        // e.g. "1", "2" years vs "12" months
        months = val * 12;
      } else {
        months = val;
      }
    }
  }
  d.setMonth(d.getMonth() + months);
  // Original system subtracts 1 day for annual cycle (05-12-2026 + 12m -> 04-12-2027)
  d.setDate(d.getDate() - 1);
  return d.toISOString().split("T")[0];
}

/** Parses an uncertainty string like "± 1.12 µm." or "± 11 μm." into mm (e.g. 0.00112 or 0.011). */
export function parseUncertaintyToMm(uncText: string): number {
  if (!uncText) return 0.001;
  const m = uncText.match(/([\d.]+)/);
  if (!m) return 0.001;
  const val = parseFloat(m[1]);
  if (isNaN(val)) return 0.001;
  if (uncText.toLowerCase().includes("mm")) return val;
  return Number((val / 1000).toFixed(6));
}

/** Builds certificate number matching original format `VMC-{CODE}-{YY}/{MM}/{SEQ}`. */
export function buildCertNumber(certCode: string | undefined, seq: number, date = new Date()): string {
  const code = (certCode || "DC").replace(/[^A-Za-z0-9]/g, "").toUpperCase() || "DC";
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `VMC-${code}-${yy}/${mm}/${seq}`;
}
