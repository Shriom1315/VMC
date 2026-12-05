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

/** Computes pitch P from TPI (Threads Per Inch) or direct pitch mm. */
export function pitchFromTpiOrMm(tpiStr: string, pitchMmStr: string): number {
  const tpi = parseFloat(tpiStr);
  if (!isNaN(tpi) && tpi > 0) return Number((25.4 / tpi).toFixed(6));
  const p = parseFloat(pitchMmStr);
  return !isNaN(p) && p > 0 ? p : 0;
}

/**
 * Computes effective pitch diameter E for 3-Wire Method (`g_type=3`):
 * `E = M - 3*d + c*P` (default ISO 60° `c = 0.866025`).
 */
export function calcThreeWirePitchDia(M: number, d: number, c: number, P: number): number | null {
  if ([M, d, c, P].some(v => isNaN(v))) return null;
  if (d <= 0 || P <= 0) return null;
  return Number((M - 3 * d + c * P).toFixed(4));
}

/**
 * Computes Taper & Ovality in µm for Master Ring (`g_type=6`: A-X, A-Y, B-X, B-Y).
 */
export function calcRingTaperAndOvality(
  ax: number,
  ay: number,
  bx: number,
  by: number
): { taperUm: number; ovalityUm: number } {
  const validX = !isNaN(ax) && !isNaN(bx);
  const validY = !isNaN(ay) && !isNaN(by);
  const validA = !isNaN(ax) && !isNaN(ay);
  const validB = !isNaN(bx) && !isNaN(by);

  const taperX = validX ? Math.abs(ax - bx) * 1000 : 0;
  const taperY = validY ? Math.abs(ay - by) * 1000 : 0;
  const ovalA = validA ? Math.abs(ax - ay) * 1000 : 0;
  const ovalB = validB ? Math.abs(bx - by) * 1000 : 0;

  return {
    taperUm: Number(Math.max(taperX, taperY).toFixed(1)),
    ovalityUm: Number(Math.max(ovalA, ovalB).toFixed(1)),
  };
}

export interface DialRevolutionSummary {
  oneTenthRevUm: number; // Max error difference in 1/10 rev (adjacent checkpoint span)
  anyOneRevUm: number;   // Max (max - min) within any 10-step revolution window
  firstTwoRevUm: number; // Max (max - min) within first 20 steps (2 revolutions)
  allRangeUm: number;    // Max (max - min) over entire measuring range
  hysteresisUm: number;  // Max |upError - dnError| across matching checkpoints
}

/**
 * Computes IS 2092 Plunger Dial (`#42`) / Lever Dial (`#43`) Revolution Error parameters
 * from observed upward & optional downward error arrays in µm.
 */
export function calcDialRevolutionErrors(
  upErrorsUm: number[],
  dnErrorsUm: number[] = [],
  stepsPerRev = 10
): DialRevolutionSummary {
  const cleanUp = upErrorsUm.filter(v => !isNaN(v));
  if (cleanUp.length === 0) {
    return { oneTenthRevUm: 0, anyOneRevUm: 0, firstTwoRevUm: 0, allRangeUm: 0, hysteresisUm: 0 };
  }

  let oneTenth = 0;
  for (let i = 1; i < cleanUp.length; i++) {
    oneTenth = Math.max(oneTenth, Math.abs(cleanUp[i] - cleanUp[i - 1]));
  }

  let anyOne = 0;
  const win = Math.min(stepsPerRev, cleanUp.length);
  for (let start = 0; start <= cleanUp.length - win; start++) {
    const slice = cleanUp.slice(start, start + win);
    anyOne = Math.max(anyOne, Math.max(...slice) - Math.min(...slice));
  }

  const twoSlice = cleanUp.slice(0, Math.min(stepsPerRev * 2, cleanUp.length));
  const firstTwo = twoSlice.length > 0 ? Math.max(...twoSlice) - Math.min(...twoSlice) : 0;
  const allRange = Math.max(...cleanUp) - Math.min(...cleanUp);

  let hysteresis = 0;
  for (let i = 0; i < Math.min(upErrorsUm.length, dnErrorsUm.length); i++) {
    const u = upErrorsUm[i];
    const d = dnErrorsUm[i];
    if (!isNaN(u) && !isNaN(d)) {
      hysteresis = Math.max(hysteresis, Math.abs(u - d));
    }
  }

  return {
    oneTenthRevUm: Number(oneTenth.toFixed(1)),
    anyOneRevUm: Number(anyOne.toFixed(1)),
    firstTwoRevUm: Number(firstTwo.toFixed(1)),
    allRangeUm: Number(allRange.toFixed(1)),
    hysteresisUm: Number(hysteresis.toFixed(1)),
  };
}

export interface SurfacePlateCalcResult {
  activeRows: number;
  activeCols: number;
  step1CumUm: number[][];     // Cumulative heights from datum before leveling
  step5FinalUm: number[][];   // Leveled positive flatness grid (min = 0.0)
  corners: { A: number; B: number; C: number; D: number };
  flatnessUm: number;
  gradeLimitsUm: { grade0: number; grade1: number; grade2: number; grade3: number };
}

/**
 * Computes Surface Plate (`g_type=11`) flatness grid (Steps 1..5 corner-labeled A..D)
 * and IS 7327 (Granite) / IS 2285 (Cast Iron) Grade 0/1/2/3 acceptance limits.
 */
export function calcSurfacePlateFlatness(
  grid: number[][],
  opts: {
    material: "Granite" | "Cast Iron";
    lengthMm: number;
    widthMm: number;
    blockMm: number;
    method: "div" | "um_blk" | "um_mtr";
    lcVal: number;
  }
): SurfacePlateCalcResult {
  // Determine active bounding subgrid of non-NaN numbers (fallback min 2x2)
  let maxR = 0;
  let maxC = 0;
  grid.forEach((row, r) => {
    row.forEach((val, c) => {
      if (!isNaN(val)) {
        if (r + 1 > maxR) maxR = r + 1;
        if (c + 1 > maxC) maxC = c + 1;
      }
    });
  });
  const R = Math.max(2, maxR || 2);
  const C = Math.max(2, maxC || 2);

  const scale =
    opts.method === "um_mtr"
      ? (opts.blockMm > 0 ? opts.blockMm / 1000 : 0.1)
      : opts.method === "div"
        ? (opts.lcVal > 0 ? opts.lcVal : 1)
        : 1;

  // Step 1: Integrate differential readings across columns relative to col 0 = 0
  const step1: number[][] = Array.from({ length: R }, (_, r) => {
    const out: number[] = [];
    let cum = 0;
    for (let c = 0; c < C; c++) {
      const raw = grid[r]?.[c];
      const v = isNaN(raw) ? 0 : raw * scale;
      if (c === 0) cum = v;
      else cum += v;
      out.push(Number(cum.toFixed(2)));
    }
    return out;
  });

  // Step 2-3: Fit ordinary least-squares plane z = a + bx*c + by*r to level surface
  let n = 0;
  let sumR = 0, sumC = 0, sumZ = 0, sumRR = 0, sumCC = 0, sumRC = 0, sumRZ = 0, sumCZ = 0;
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const z = step1[r][c];
      n++;
      sumR += r; sumC += c; sumZ += z;
      sumRR += r * r; sumCC += c * c; sumRC += r * c;
      sumRZ += r * z; sumCZ += c * z;
    }
  }
  // Solve 3x3 normal equations via Gaussian elimination (or fall back to mean plane)
  const M = [
    [n, sumR, sumC, sumZ],
    [sumR, sumRR, sumRC, sumRZ],
    [sumC, sumRC, sumCC, sumCZ],
  ];
  let a0 = sumZ / n, bR = 0, bC = 0;
  for (let i = 0; i < 3; i++) {
    let maxRow = i;
    for (let k = i + 1; k < 3; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    [M[i], M[maxRow]] = [M[maxRow], M[i]];
    if (Math.abs(M[i][i]) < 1e-9) continue;
    for (let k = i + 1; k < 3; k++) {
      const f = M[k][i] / M[i][i];
      for (let j = i; j < 4; j++) M[k][j] -= f * M[i][j];
    }
  }
  if (Math.abs(M[2][2]) > 1e-9 && Math.abs(M[1][1]) > 1e-9 && Math.abs(M[0][0]) > 1e-9) {
    bC = M[2][3] / M[2][2];
    bR = (M[1][3] - M[1][2] * bC) / M[1][1];
    a0 = (M[0][3] - M[0][1] * bR - M[0][2] * bC) / M[0][0];
  }

  // Residuals from best-fit plane
  const residuals = step1.map((row, r) => row.map((z, c) => z - (a0 + bR * r + bC * c)));
  const minRes = Math.min(...residuals.flat());
  const step5 = residuals.map(row => row.map(v => Number((v - minRes).toFixed(2))));
  const flatnessUm = Number(Math.max(...step5.flat()).toFixed(2));

  // Permissible limits (IS 7327 Granite: G0=1.5*(L/1000+1) .. IS 2285 Cast Iron)
  const L = Math.max(opts.lengthMm || 1000, opts.widthMm || 630);
  const g0 = opts.material === "Granite" ? Number((1 + 1.5 * (L / 1000)).toFixed(1)) : Number((2 + 2.0 * (L / 1000)).toFixed(1));
  const gradeLimitsUm = {
    grade0: g0,
    grade1: Number((g0 * 2).toFixed(1)),
    grade2: Number((g0 * 4).toFixed(1)),
    grade3: Number((g0 * 8).toFixed(1)),
  };

  return {
    activeRows: R,
    activeCols: C,
    step1CumUm: step1,
    step5FinalUm: step5,
    corners: {
      A: step5[0][0],
      B: step5[0][C - 1],
      C: step5[R - 1][0],
      D: step5[R - 1][C - 1],
    },
    flatnessUm,
    gradeLimitsUm,
  };
}

