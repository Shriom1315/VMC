import {
  BENCH_CENTRE_DEFAULT_PARAMS,
  GaugeTemplateCode,
  SPLINE_DEFAULT_PARAMS,
  VBLOCK_DEFAULT_PARAMS,
} from "../../../lib/gaugeTypeConfig";
import { calcSurfacePlateFlatness, SurfacePlateCalcResult } from "../../../lib/calibCalculations";

export interface ObsRow {
  dim: string;
  r1: string;
  r2: string;
  r3: string;
  actual: string;
  error: string;
  section?: string; // e.g. "Outside" | "Inside" | "Depth" for Caliper #31
}

export interface ThreeWireConfig {
  d: string;   // Best wire dia mm
  c: string;   // Constant (0.866025 for 60 deg metric/UN)
  p: string;   // Pitch mm
  tpi: string; // Optional TPI -> 25.4 / tpi
}

export interface RingXYData {
  ax1: string; ax2: string; ax3: string; axAvg: string;
  ay1: string; ay2: string; ay3: string; ayAvg: string;
  bx1: string; bx2: string; bx3: string; bxAvg: string;
  by1: string; by2: string; by3: string; byAvg: string;
  taperUm: string;
  ovalityUm: string;
}

export interface IdMasterABData {
  a1: string; a2: string; a3: string; avgA: string;
  b1: string; b2: string; b3: string; avgB: string;
  taperUm: string;
}

export interface DialRow {
  turn: number;
  step: string;
  nominal: string;
  upActual: string;
  upError: string;
  dnActual: string;
  dnError: string;
  // Extra Lever Dial (#43) Stylus Down readings
  dnStyUpActual?: string;
  dnStyUpError?: string;
  dnStyDnActual?: string;
  dnStyDnError?: string;
}

export interface SlipBoxRow {
  size: string;
  a1: string; a2: string; a3: string; avgA: string;
  b1: string; b2: string; b3: string; avgB: string;
  devCenter: string;
}

export interface RoughnessRow {
  srNo: number;
  nominal: string;
  ra1: string;
  ra2: string;
  ra3: string;
  ra4: string;
  avg: string;
  deviation: string;
}

export interface SettingMasterRow {
  nominal: string;
  actual: string;
}

export interface SurfacePlateState {
  material: "Granite" | "Cast Iron";
  lengthMm: string;
  widthMm: string;
  blockMm: string;
  method: "0" | "1" | "2";
  lcVal: string;
  grid: string[][]; // 8 rows x 16 cols
  result?: SurfacePlateCalcResult | null;
}

export interface CalibSpecialData {
  gTypeCode: GaugeTemplateCode;
  threeWire?: ThreeWireConfig;
  ringXY?: RingXYData;
  idMasterAB?: IdMasterABData;
  dialRows?: DialRow[];
  dialPrintFlags?: boolean[]; // tbl1..4 (#42) or tbl1..8 (#43)
  surfacePlate?: SurfacePlateState;
  slipBoxRows?: SlipBoxRow[];
  roughnessRows?: RoughnessRow[];
  settingMasters?: SettingMasterRow[];
  caliperExtras?: { jawParallelism: string; jawWidth: string; repeatability: string };
  micExtras?: { parallelism: string; flatness: string; squareness: string; repeatability: string };
  taperPlugExtras?: { taperAngle: string; length1: string; length2: string };
  taperThreadPlane?: "Small End" | "Gauge Plane";
}

export function createEmptyGrid8x16(): string[][] {
  return Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => ""));
}

export function createInitialSpecialData(
  code: GaugeTemplateCode,
  specification: string = "",
  parameters: any[] = []
): CalibSpecialData {
  const base: CalibSpecialData = { gTypeCode: code };

  if (code === 3) {
    base.threeWire = { d: "", c: "0.866025", p: "", tpi: "" };
  } else if (code === 6) {
    base.ringXY = {
      ax1: "", ax2: "", ax3: "", axAvg: "",
      ay1: "", ay2: "", ay3: "", ayAvg: "",
      bx1: "", bx2: "", bx3: "", bxAvg: "",
      by1: "", by2: "", by3: "", byAvg: "",
      taperUm: "", ovalityUm: "",
    };
  } else if (code === 7) {
    base.idMasterAB = { a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", taperUm: "" };
  } else if (code === 11) {
    // Parse spec string like "Granite | 1000 x 630 mm | Block: 100 mm | Method: µm/mtr | LC: 0.001"
    const mat: "Granite" | "Cast Iron" = specification.toLowerCase().includes("cast") ? "Cast Iron" : "Granite";
    const dimM = specification.match(/(\d+)\s*[xX×]\s*(\d+)/);
    const blkM = specification.match(/Block:\s*([\d.]+)/i);
    const lcM = specification.match(/LC:\s*([\d.]+)/i);
    const meth: "0" | "1" | "2" = specification.includes("Division") ? "0" : specification.includes("block") ? "1" : "2";
    base.surfacePlate = {
      material: mat,
      lengthMm: dimM?.[1] || parameters.find(p => p.parameter === "Length (mm)")?.basicSize || "1000",
      widthMm: dimM?.[2] || parameters.find(p => p.parameter === "Width (mm)")?.basicSize || "630",
      blockMm: blkM?.[1] || parameters.find(p => p.parameter === "Block Size (mm)")?.basicSize || "100",
      method: meth,
      lcVal: lcM?.[1] || parameters.find(p => p.parameter === "Least Count")?.basicSize || "0.001",
      grid: createEmptyGrid8x16(),
      result: null,
    };
  } else if (code === 15) {
    const sizes = parameters.map(p => String(p.basicSize ?? p.nominal_value ?? "")).filter(Boolean);
    const list = sizes.length > 0 ? sizes : ["1.005", "1.01", "1.02", "1.05", "1.1", "1.5", "2", "5", "10", "25", "50", "100"];
    base.slipBoxRows = list.map(sz => ({ size: sz, a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", devCenter: "" }));
  } else if (code === 17) {
    const nomMatch = specification.match(/([\d.]+)/);
    const nom = nomMatch?.[1] || "0.80";
    base.roughnessRows = Array.from({ length: 10 }, (_, idx) => ({
      srNo: idx + 1,
      nominal: nom,
      ra1: "", ra2: "", ra3: "", ra4: "", avg: "", deviation: "",
    }));
  } else if (code === 31) {
    base.caliperExtras = { jawParallelism: "", jawWidth: "", repeatability: "" };
  } else if (code === 38 || code === 39) {
    base.settingMasters = [
      { nominal: "25", actual: "" },
      { nominal: "50", actual: "" },
      { nominal: "75", actual: "" },
    ];
    base.micExtras = { parallelism: "", flatness: "", squareness: "", repeatability: "" };
  } else if (code === 42 || code === 43) {
    base.dialRows = Array.from({ length: 11 }, (_, i) => ({
      turn: i === 0 ? 0 : 1,
      step: String(i === 10 ? 0 : i),
      nominal: (i * 0.1).toFixed(2),
      upActual: "", upError: "", dnActual: "", dnError: "",
      ...(code === 43 ? { dnStyUpActual: "", dnStyUpError: "", dnStyDnActual: "", dnStyDnError: "" } : {}),
    }));
    base.dialPrintFlags = code === 43
      ? [true, true, true, true, true, true, true, true]
      : [true, true, true, true];
  } else if (code === 51) {
    base.taperThreadPlane = specification.toLowerCase().includes("gauge plane") ? "Gauge Plane" : "Small End";
  } else if (code === 54) {
    const tAngle = parameters.find(p => p.parameter === "Taper Angle")?.basicSize || "";
    const l1 = parameters.find(p => p.parameter === "Gauge Length 1")?.basicSize || "";
    const l2 = parameters.find(p => p.parameter === "Gauge Length 2")?.basicSize || "";
    base.taperPlugExtras = { taperAngle: tAngle, length1: l1, length2: l2 };
  }

  return base;
}

/** Packs specialData metadata & matrix rows into standard short `calib_job_readings` rows so they persist safely on live Supabase. */
export function buildSpecialReadingRows(
  special: CalibSpecialData | undefined,
  parameterId: string
): Array<{
  parameter_id: string;
  location_name: string;
  observed_x1: string;
  observed_x2: string;
  observed_x3: string;
  average_val: string;
  error_val: string;
  status: string;
}> {
  if (!special) return [];
  const rows: any[] = [];
  const push = (loc: string, x1 = "", x2 = "", x3 = "", avg = "", err = "", status = "META") => {
    rows.push({
      parameter_id: parameterId,
      location_name: loc,
      observed_x1: x1,
      observed_x2: x2,
      observed_x3: x3,
      average_val: avg,
      error_val: err,
      status,
    });
  };

  push("__META_GTYPE__", String(special.gTypeCode));

  if (special.threeWire) {
    const w = special.threeWire;
    push("__META_3WIRE__", w.d, w.c, w.p, w.tpi);
  }
  if (special.ringXY) {
    const r = special.ringXY;
    push("__RING_AX__", r.ax1, r.ax2, r.ax3, r.axAvg, r.taperUm);
    push("__RING_AY__", r.ay1, r.ay2, r.ay3, r.ayAvg, r.ovalityUm);
    push("__RING_BX__", r.bx1, r.bx2, r.bx3, r.bxAvg);
    push("__RING_BY__", r.by1, r.by2, r.by3, r.byAvg);
  }
  if (special.idMasterAB) {
    const m = special.idMasterAB;
    push("__IDM_A__", m.a1, m.a2, m.a3, m.avgA, m.taperUm);
    push("__IDM_B__", m.b1, m.b2, m.b3, m.avgB);
  }
  if (special.dialPrintFlags?.length) {
    push("__META_DIAL_FLAGS__", special.dialPrintFlags.map(f => (f ? "1" : "0")).join(","));
  }
  if (special.dialRows?.length) {
    special.dialRows.forEach((d, idx) => {
      push(`__DIAL__${idx}__${d.turn}__${d.step}`, d.nominal, d.upActual, d.upError, d.dnActual, d.dnError,
        [d.dnStyUpActual || "", d.dnStyUpError || "", d.dnStyDnActual || "", d.dnStyDnError || ""].join("|"));
    });
  }
  if (special.surfacePlate) {
    const sp = special.surfacePlate;
    push("__META_SP_CFG__", sp.material, sp.lengthMm, sp.widthMm, sp.blockMm, sp.method, sp.lcVal);
    sp.grid.forEach((row, r) => {
      if (row.some(v => v.trim() !== "")) {
        push(`__SP_ROW_${r}__`, row.slice(0, 4).join("|"), row.slice(4, 8).join("|"), row.slice(8, 12).join("|"), row.slice(12, 16).join("|"));
      }
    });
  }
  if (special.slipBoxRows?.length) {
    special.slipBoxRows.forEach((s, idx) => {
      push(`__SLIP__${idx}__${s.size}`, `${s.a1}|${s.a2}|${s.a3}`, `${s.b1}|${s.b2}|${s.b3}`, s.devCenter, s.avgA, s.avgB);
    });
  }
  if (special.roughnessRows?.length) {
    special.roughnessRows.forEach((r, idx) => {
      push(`__RA__${idx}__${r.nominal}`, r.ra1, r.ra2, r.ra3, r.avg, r.deviation, r.ra4);
    });
  }
  if (special.settingMasters?.length) {
    special.settingMasters.forEach((m, idx) => {
      if (m.nominal || m.actual) push(`__SETM__${idx}`, m.nominal, m.actual);
    });
  }
  if (special.caliperExtras) {
    const c = special.caliperExtras;
    push("__META_CALIPER__", c.jawParallelism, c.jawWidth, c.repeatability);
  }
  if (special.micExtras) {
    const m = special.micExtras;
    push("__META_MIC__", m.parallelism, m.flatness, m.squareness, m.repeatability);
  }
  if (special.taperPlugExtras) {
    const t = special.taperPlugExtras;
    push("__META_TP54__", t.taperAngle, t.length1, t.length2);
  }
  if (special.taperThreadPlane) {
    push("__META_TP51__", special.taperThreadPlane);
  }

  return rows;
}

/** Reconstructs `specialData` and regular `obsRows` from fetched `calib_job_readings`. */
export function parseStoredReadings(
  rawRows: Array<{
    location_name?: string;
    observed_x1?: string;
    observed_x2?: string;
    observed_x3?: string;
    average_val?: string;
    error_val?: string;
    status?: string;
    param_name?: string;
  }>,
  fallbackCode: GaugeTemplateCode
): { obsRows: ObsRow[]; specialData?: CalibSpecialData } {
  const obsRows: ObsRow[] = [];
  let hasSpecial = false;
  const sp: CalibSpecialData = { gTypeCode: fallbackCode };

  const dialRows: DialRow[] = [];
  const slipRows: SlipBoxRow[] = [];
  const raRows: RoughnessRow[] = [];
  const setMasters: SettingMasterRow[] = [];
  const spGrid = createEmptyGrid8x16();
  let spCfgSeen = false;

  rawRows.forEach(rd => {
    const loc = String(rd.location_name || "");
    const x1 = String(rd.observed_x1 ?? "");
    const x2 = String(rd.observed_x2 ?? "");
    const x3 = String(rd.observed_x3 ?? "");
    const avg = String(rd.average_val ?? "");
    const err = String(rd.error_val ?? "");
    const st = String(rd.status ?? "");

    if (loc === "__META_GTYPE__") {
      const codeNum = parseInt(x1, 10) as GaugeTemplateCode;
      if (!isNaN(codeNum)) sp.gTypeCode = codeNum;
      hasSpecial = true;
    } else if (loc === "__META_3WIRE__") {
      sp.threeWire = { d: x1, c: x2 || "0.866025", p: x3, tpi: avg };
      hasSpecial = true;
    } else if (loc === "__RING_AX__") {
      sp.ringXY = sp.ringXY || { ax1: "", ax2: "", ax3: "", axAvg: "", ay1: "", ay2: "", ay3: "", ayAvg: "", bx1: "", bx2: "", bx3: "", bxAvg: "", by1: "", by2: "", by3: "", byAvg: "", taperUm: "", ovalityUm: "" };
      sp.ringXY.ax1 = x1; sp.ringXY.ax2 = x2; sp.ringXY.ax3 = x3; sp.ringXY.axAvg = avg; sp.ringXY.taperUm = err;
      hasSpecial = true;
    } else if (loc === "__RING_AY__") {
      sp.ringXY = sp.ringXY || { ax1: "", ax2: "", ax3: "", axAvg: "", ay1: "", ay2: "", ay3: "", ayAvg: "", bx1: "", bx2: "", bx3: "", bxAvg: "", by1: "", by2: "", by3: "", byAvg: "", taperUm: "", ovalityUm: "" };
      sp.ringXY.ay1 = x1; sp.ringXY.ay2 = x2; sp.ringXY.ay3 = x3; sp.ringXY.ayAvg = avg; sp.ringXY.ovalityUm = err;
      hasSpecial = true;
    } else if (loc === "__RING_BX__") {
      sp.ringXY = sp.ringXY || { ax1: "", ax2: "", ax3: "", axAvg: "", ay1: "", ay2: "", ay3: "", ayAvg: "", bx1: "", bx2: "", bx3: "", bxAvg: "", by1: "", by2: "", by3: "", byAvg: "", taperUm: "", ovalityUm: "" };
      sp.ringXY.bx1 = x1; sp.ringXY.bx2 = x2; sp.ringXY.bx3 = x3; sp.ringXY.bxAvg = avg;
      hasSpecial = true;
    } else if (loc === "__RING_BY__") {
      sp.ringXY = sp.ringXY || { ax1: "", ax2: "", ax3: "", axAvg: "", ay1: "", ay2: "", ay3: "", ayAvg: "", bx1: "", bx2: "", bx3: "", bxAvg: "", by1: "", by2: "", by3: "", byAvg: "", taperUm: "", ovalityUm: "" };
      sp.ringXY.by1 = x1; sp.ringXY.by2 = x2; sp.ringXY.by3 = x3; sp.ringXY.byAvg = avg;
      hasSpecial = true;
    } else if (loc === "__IDM_A__") {
      sp.idMasterAB = sp.idMasterAB || { a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", taperUm: "" };
      sp.idMasterAB.a1 = x1; sp.idMasterAB.a2 = x2; sp.idMasterAB.a3 = x3; sp.idMasterAB.avgA = avg; sp.idMasterAB.taperUm = err;
      hasSpecial = true;
    } else if (loc === "__IDM_B__") {
      sp.idMasterAB = sp.idMasterAB || { a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", taperUm: "" };
      sp.idMasterAB.b1 = x1; sp.idMasterAB.b2 = x2; sp.idMasterAB.b3 = x3; sp.idMasterAB.avgB = avg;
      hasSpecial = true;
    } else if (loc === "__META_DIAL_FLAGS__") {
      sp.dialPrintFlags = x1.split(",").map(v => v === "1");
      hasSpecial = true;
    } else if (loc.startsWith("__DIAL__")) {
      const parts = loc.split("__");
      const turn = parseInt(parts[2] || "0", 10);
      const step = parts[3] || "0";
      const extra = st.includes("|") ? st.split("|") : [];
      dialRows.push({
        turn, step, nominal: x1, upActual: x2, upError: x3, dnActual: avg, dnError: err,
        ...(extra.length >= 4 ? {
          dnStyUpActual: extra[0], dnStyUpError: extra[1],
          dnStyDnActual: extra[2], dnStyDnError: extra[3],
        } : {}),
      });
      hasSpecial = true;
    } else if (loc === "__META_SP_CFG__") {
      spCfgSeen = true;
      sp.surfacePlate = {
        material: (x1 as any) || "Granite",
        lengthMm: x2 || "1000",
        widthMm: x3 || "630",
        blockMm: avg || "100",
        method: (err as any) || "2",
        lcVal: st || "0.001",
        grid: spGrid,
        result: null,
      };
      hasSpecial = true;
    } else if (loc.startsWith("__SP_ROW_")) {
      const rIdx = parseInt(loc.replace("__SP_ROW_", "").replace("__", ""), 10);
      if (rIdx >= 0 && rIdx < 8) {
        const c0 = x1.split("|"); const c4 = x2.split("|"); const c8 = x3.split("|"); const c12 = avg.split("|");
        for (let i = 0; i < 4; i++) {
          spGrid[rIdx][i] = c0[i] || "";
          spGrid[rIdx][4 + i] = c4[i] || "";
          spGrid[rIdx][8 + i] = c8[i] || "";
          spGrid[rIdx][12 + i] = c12[i] || "";
        }
      }
      hasSpecial = true;
    } else if (loc.startsWith("__SLIP__")) {
      const parts = loc.split("__");
      const sz = parts[2] || "";
      const a = x1.split("|");
      const b = x2.split("|");
      slipRows.push({
        size: sz,
        a1: a[0] || "", a2: a[1] || "", a3: a[2] || "", avgA: avg,
        b1: b[0] || "", b2: b[1] || "", b3: b[2] || "", avgB: err,
        devCenter: x3,
      });
      hasSpecial = true;
    } else if (loc.startsWith("__RA__")) {
      const parts = loc.split("__");
      const idx = parseInt(parts[1] || "0", 10);
      const nom = parts[2] || "";
      raRows.push({ srNo: idx + 1, nominal: nom, ra1: x1, ra2: x2, ra3: x3, ra4: st, avg, deviation: err });
      hasSpecial = true;
    } else if (loc.startsWith("__SETM__")) {
      setMasters.push({ nominal: x1, actual: x2 });
      hasSpecial = true;
    } else if (loc === "__META_CALIPER__") {
      sp.caliperExtras = { jawParallelism: x1, jawWidth: x2, repeatability: x3 };
      hasSpecial = true;
    } else if (loc === "__META_MIC__") {
      sp.micExtras = { parallelism: x1, flatness: x2, squareness: x3, repeatability: avg };
      hasSpecial = true;
    } else if (loc === "__META_TP54__") {
      sp.taperPlugExtras = { taperAngle: x1, length1: x2, length2: x3 };
      hasSpecial = true;
    } else if (loc === "__META_TP51__") {
      sp.taperThreadPlane = (x1 as any) || "Small End";
      hasSpecial = true;
    } else {
      // Check section prefix like "[Outside] 20"
      const secMatch = loc.match(/^\[(Outside|Inside|Depth)\]\s*(.*)$/i);
      obsRows.push({
        section: secMatch ? secMatch[1] : undefined,
        dim: secMatch ? secMatch[2] : loc,
        r1: x1,
        r2: x2,
        r3: x3,
        actual: avg,
        error: err,
      });
    }
  });

  if (dialRows.length > 0) sp.dialRows = dialRows;
  if (slipRows.length > 0) sp.slipBoxRows = slipRows;
  if (raRows.length > 0) sp.roughnessRows = raRows;
  if (setMasters.length > 0) sp.settingMasters = setMasters;
  if (spCfgSeen && sp.surfacePlate) {
    sp.surfacePlate.grid = spGrid;
    const numericGrid = spGrid.map(row => row.map(v => parseFloat(v)));
    if (numericGrid.some(row => row.some(n => !isNaN(n)))) {
      sp.surfacePlate.result = calcSurfacePlateFlatness(numericGrid, {
        material: sp.surfacePlate.material,
        lengthMm: parseFloat(sp.surfacePlate.lengthMm) || 1000,
        widthMm: parseFloat(sp.surfacePlate.widthMm) || 630,
        blockMm: parseFloat(sp.surfacePlate.blockMm) || 100,
        method: sp.surfacePlate.method === "0" ? "div" : sp.surfacePlate.method === "1" ? "um_blk" : "um_mtr",
        lcVal: parseFloat(sp.surfacePlate.lcVal) || 1,
      });
    }
  }

  return { obsRows, specialData: hasSpecial ? sp : undefined };
}

export function getPresetRowsForCode(code: GaugeTemplateCode, sizeFallback = ""): ObsRow[] {
  if (code === 8) {
    return VBLOCK_DEFAULT_PARAMS.map(name => ({ dim: name, r1: "", r2: "", r3: "", actual: "", error: "" }));
  }
  if (code === 9) {
    return BENCH_CENTRE_DEFAULT_PARAMS.map(name => ({ dim: name, r1: "", r2: "", r3: "", actual: "", error: "" }));
  }
  if (code === 13) {
    return SPLINE_DEFAULT_PARAMS.map(p => ({ dim: p.parameter, r1: "", r2: "", r3: "", actual: "", error: "" }));
  }
  if (code === 16) {
    return [{ dim: "Working Flatness of Base", r1: "", r2: "", r3: "", actual: "", error: "" }];
  }
  if (code === 44) {
    return ["0", "30", "45", "60", "90"].map(deg => ({ dim: `${deg}°`, r1: "", r2: "", r3: "", actual: "", error: "" }));
  }
  if (code === 31) {
    const out = ["0", "20", "50", "100", "150"].map(d => ({ section: "Outside", dim: d, r1: "", r2: "", r3: "", actual: "", error: "" }));
    const ins = ["10", "50", "100"].map(d => ({ section: "Inside", dim: d, r1: "", r2: "", r3: "", actual: "", error: "" }));
    const dep = ["20", "50", "100"].map(d => ({ section: "Depth", dim: d, r1: "", r2: "", r3: "", actual: "", error: "" }));
    return [...out, ...ins, ...dep];
  }
  if (code === 51) {
    return [
      { dim: "Pitch Dia", r1: "", r2: "", r3: "", actual: "", error: "" },
      { dim: "Max Step", r1: "", r2: "", r3: "", actual: "", error: "" },
      { dim: "Basic Step", r1: "", r2: "", r3: "", actual: "", error: "" },
      { dim: "Min Step", r1: "", r2: "", r3: "", actual: "", error: "" },
      { dim: "Total Length", r1: "", r2: "", r3: "", actual: "", error: "" },
    ];
  }
  return sizeFallback ? [{ dim: sizeFallback, r1: "", r2: "", r3: "", actual: "", error: "" }] : [];
}
