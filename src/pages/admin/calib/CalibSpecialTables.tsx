import { Plus, Trash2, Calculator } from "lucide-react";
import { CalibGridMode } from "../../../lib/gaugeTypeConfig";
import {
  calcDialRevolutionErrors,
  calcObservedErrorUm,
  calcReadingAverage,
  calcRingTaperAndOvality,
  calcSurfacePlateFlatness,
  calcThreeWirePitchDia,
  ErrorSignMode,
  pitchFromTpiOrMm,
} from "../../../lib/calibCalculations";
import { CalibSpecialData, DialRow, ObsRow } from "./calibTypes";

interface Props {
  calibMode: CalibGridMode;
  unit: string;
  errorSignMode: ErrorSignMode;
  obsRows: ObsRow[];
  onObsRowsChange: (next: ObsRow[]) => void;
  specialData: CalibSpecialData;
  onSpecialChange: (next: CalibSpecialData) => void;
  decimals?: 3 | 4 | 5;
}

const inpCls = "w-full text-center border border-gray-300 rounded px-1.5 py-1 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#e85d04]";
const yellowTd = "p-1.5 border-r border-gray-200 bg-[#fff9c4]";
const stdTd = "p-1.5 border-r border-gray-200 bg-white";

export default function CalibSpecialTables({
  calibMode,
  unit,
  errorSignMode,
  obsRows,
  onObsRowsChange,
  specialData,
  onSpecialChange,
  decimals = 4,
}: Props) {
  const effectiveDec: 3 | 4 = unit.toLowerCase() === "inch" ? 4 : (decimals === 5 ? 4 : decimals);

  // ── 1. Plain Thread Plug 3-Wire (#3) ──────────────────────────────────────
  if (calibMode === "thread_3wire") {
    const wire = specialData.threeWire || { d: "", c: "0.866025", p: "", tpi: "" };
    const pEff = pitchFromTpiOrMm(wire.tpi, wire.p);
    const dNum = parseFloat(wire.d);
    const cNum = parseFloat(wire.c || "0.866025");

    const updateWire = (field: keyof typeof wire, val: string) => {
      const nextWire = { ...wire, [field]: val };
      const nextP = pitchFromTpiOrMm(nextWire.tpi, nextWire.p);
      const nextD = parseFloat(nextWire.d);
      const nextC = parseFloat(nextWire.c || "0.866025");
      const nextObs = obsRows.map(rw => {
        const mAvg = calcReadingAverage([rw.r1, rw.r2, rw.r3], 4);
        if (!mAvg || isNaN(nextD) || isNaN(nextC) || nextP <= 0) return { ...rw, actual: mAvg || rw.actual };
        const eVal = calcThreeWirePitchDia(parseFloat(mAvg), nextD, nextC, nextP);
        return { ...rw, actual: eVal !== null ? eVal.toFixed(4) : mAvg, error: mAvg };
      });
      onSpecialChange({ ...specialData, threeWire: nextWire });
      onObsRowsChange(nextObs);
    };

    const handleReadingChange = (idx: number, field: "r1" | "r2" | "r3" | "actual", val: string) => {
      const next = obsRows.map((rw, i) => {
        if (i !== idx) return rw;
        const upd = { ...rw, [field]: val };
        if (field !== "actual") {
          const mAvg = calcReadingAverage([upd.r1, upd.r2, upd.r3], 4);
          upd.error = mAvg; // store M over wire temporarily in error or display separately
          if (mAvg && !isNaN(dNum) && !isNaN(cNum) && pEff > 0) {
            const eVal = calcThreeWirePitchDia(parseFloat(mAvg), dNum, cNum, pEff);
            upd.actual = eVal !== null ? eVal.toFixed(4) : mAvg;
          } else if (mAvg) {
            upd.actual = mAvg;
          }
        }
        return upd;
      });
      onObsRowsChange(next);
    };

    return (
      <div className="space-y-4">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <div className="text-xs font-bold text-blue-900 mb-2">
            3-Wire Method Pitch Diameter Calculator (E = M − 3d + c·P)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Best Wire Dia d (mm)</label>
              <input value={wire.d} onChange={e => updateWire("d", e.target.value)} className={inpCls} placeholder="e.g. 0.895" />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Constant c (60°=0.866025)</label>
              <input value={wire.c} onChange={e => updateWire("c", e.target.value)} className={inpCls} placeholder="0.866025" />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Pitch P (mm)</label>
              <input value={wire.p} onChange={e => updateWire("p", e.target.value)} className={inpCls} placeholder="e.g. 1.5" />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">OR TPI (25.4 / TPI)</label>
              <input value={wire.tpi} onChange={e => updateWire("tpi", e.target.value)} className={inpCls} placeholder="e.g. 14" />
            </div>
          </div>
        </div>

        <table className="w-full text-center text-xs border border-gray-300">
          <thead className="bg-[#222222] text-white">
            <tr>
              <th className="px-3 py-2 border-r border-gray-700">Parameter (Pos A / B)</th>
              <th className="px-3 py-2 border-r border-gray-700">X1</th>
              <th className="px-3 py-2 border-r border-gray-700">X2</th>
              <th className="px-3 py-2 border-r border-gray-700">X3</th>
              <th className="px-3 py-2 border-r border-gray-700">Over-Wire M</th>
              <th className="px-3 py-2">Effective Pitch Dia (E)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {obsRows.map((row, idx) => (
              <tr key={idx}>
                <td className={`${stdTd} font-semibold text-left px-3`}>{row.dim}</td>
                <td className={yellowTd}><input value={row.r1} onChange={e => handleReadingChange(idx, "r1", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.r2} onChange={e => handleReadingChange(idx, "r2", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.r3} onChange={e => handleReadingChange(idx, "r3", e.target.value)} className={inpCls} /></td>
                <td className={stdTd}>{calcReadingAverage([row.r1, row.r2, row.r3], 4) || row.error || "—"}</td>
                <td className={`${yellowTd} font-bold`}><input value={row.actual} onChange={e => handleReadingChange(idx, "actual", e.target.value)} className={`${inpCls} font-bold`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // ── 2. Ring Gauge X/Y x A/B (#6) ─────────────────────────────────────────
  if (calibMode === "ring_xy_ab") {
    const r = specialData.ringXY || {
      ax1: "", ax2: "", ax3: "", axAvg: "",
      ay1: "", ay2: "", ay3: "", ayAvg: "",
      bx1: "", bx2: "", bx3: "", bxAvg: "",
      by1: "", by2: "", by3: "", byAvg: "",
      taperUm: "", ovalityUm: "",
    };

    const updateCell = (key: keyof typeof r, val: string) => {
      const next = { ...r, [key]: val };
      next.axAvg = calcReadingAverage([next.ax1, next.ax2, next.ax3], 4);
      next.ayAvg = calcReadingAverage([next.ay1, next.ay2, next.ay3], 4);
      next.bxAvg = calcReadingAverage([next.bx1, next.bx2, next.bx3], 4);
      next.byAvg = calcReadingAverage([next.by1, next.by2, next.by3], 4);
      const res = calcRingTaperAndOvality(
        parseFloat(next.axAvg),
        parseFloat(next.ayAvg),
        parseFloat(next.bxAvg),
        parseFloat(next.byAvg)
      );
      next.taperUm = String(res.taperUm);
      next.ovalityUm = String(res.ovalityUm);
      onSpecialChange({ ...specialData, ringXY: next });
    };

    const ringRows: Array<{ label: string; f1: keyof typeof r; f2: keyof typeof r; f3: keyof typeof r; avgKey: keyof typeof r }> = [
      { label: "Pos A — Axis X", f1: "ax1", f2: "ax2", f3: "ax3", avgKey: "axAvg" },
      { label: "Pos A — Axis Y", f1: "ay1", f2: "ay2", f3: "ay3", avgKey: "ayAvg" },
      { label: "Pos B — Axis X", f1: "bx1", f2: "bx2", f3: "bx3", avgKey: "bxAvg" },
      { label: "Pos B — Axis Y", f1: "by1", f2: "by2", f3: "by3", avgKey: "byAvg" },
    ];

    return (
      <div className="space-y-3">
        <table className="w-full text-center text-xs border border-gray-300">
          <thead className="bg-[#222222] text-white">
            <tr>
              <th className="px-3 py-2 border-r border-gray-700">Position &amp; Axis</th>
              <th className="px-3 py-2 border-r border-gray-700">X1 ({unit})</th>
              <th className="px-3 py-2 border-r border-gray-700">X2 ({unit})</th>
              <th className="px-3 py-2 border-r border-gray-700">X3 ({unit})</th>
              <th className="px-3 py-2">Average ({unit})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {ringRows.map(rr => (
              <tr key={rr.label}>
                <td className={`${stdTd} font-semibold text-left px-3`}>{rr.label}</td>
                <td className={yellowTd}><input value={r[rr.f1]} onChange={e => updateCell(rr.f1, e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={r[rr.f2]} onChange={e => updateCell(rr.f2, e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={r[rr.f3]} onChange={e => updateCell(rr.f3, e.target.value)} className={inpCls} /></td>
                <td className={`${stdTd} font-bold text-[#e85d04]`}>{r[rr.avgKey] || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex flex-wrap gap-6 bg-orange-50 border border-orange-200 rounded-lg px-4 py-2.5 text-xs">
          <div>Max Taper: <strong className="text-gray-900">{r.taperUm || "0.0"} μm</strong></div>
          <div>Max Ovality: <strong className="text-gray-900">{r.ovalityUm || "0.0"} μm</strong></div>
        </div>
      </div>
    );
  }

  // ── 3. ID Master A / B (#7) ──────────────────────────────────────────────
  if (calibMode === "id_master_ab") {
    const m = specialData.idMasterAB || { a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", taperUm: "" };
    const upd = (key: keyof typeof m, val: string) => {
      const next = { ...m, [key]: val };
      next.avgA = calcReadingAverage([next.a1, next.a2, next.a3], 4);
      next.avgB = calcReadingAverage([next.b1, next.b2, next.b3], 4);
      const nA = parseFloat(next.avgA);
      const nB = parseFloat(next.avgB);
      next.taperUm = !isNaN(nA) && !isNaN(nB) ? (Math.abs(nA - nB) * 1000).toFixed(1) : "";
      onSpecialChange({ ...specialData, idMasterAB: next });
    };
    return (
      <div className="space-y-3">
        <table className="w-full text-center text-xs border border-gray-300">
          <thead className="bg-[#222222] text-white">
            <tr>
              <th className="px-3 py-2 border-r border-gray-700">Observation</th>
              <th className="px-3 py-2 border-r border-gray-700">X1</th>
              <th className="px-3 py-2 border-r border-gray-700">X2</th>
              <th className="px-3 py-2 border-r border-gray-700">X3</th>
              <th className="px-3 py-2">Average ({unit})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            <tr>
              <td className={`${stdTd} font-semibold text-left px-3`}>Observation A</td>
              <td className={yellowTd}><input value={m.a1} onChange={e => upd("a1", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={m.a2} onChange={e => upd("a2", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={m.a3} onChange={e => upd("a3", e.target.value)} className={inpCls} /></td>
              <td className={`${stdTd} font-bold text-[#e85d04]`}>{m.avgA || "—"}</td>
            </tr>
            <tr>
              <td className={`${stdTd} font-semibold text-left px-3`}>Observation B</td>
              <td className={yellowTd}><input value={m.b1} onChange={e => upd("b1", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={m.b2} onChange={e => upd("b2", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={m.b3} onChange={e => upd("b3", e.target.value)} className={inpCls} /></td>
              <td className={`${stdTd} font-bold text-[#e85d04]`}>{m.avgB || "—"}</td>
            </tr>
          </tbody>
        </table>
        <div className="bg-orange-50 border border-orange-200 rounded-lg px-4 py-2 text-xs">
          Computed Taper: <strong>{m.taperUm || "0.0"} μm</strong>
        </div>
      </div>
    );
  }

  // ── 4. Caliper 3-Way Outside / Inside / Depth (#31) ──────────────────────
  if (calibMode === "caliper_3way") {
    const sections = ["Outside", "Inside", "Depth"];
    const extras = specialData.caliperExtras || { jawParallelism: "", jawWidth: "", repeatability: "" };
    const handleCaliperChange = (globalIdx: number, field: keyof ObsRow, val: string) => {
      const next = obsRows.map((rw, idx) => {
        if (idx !== globalIdx) return rw;
        const upd = { ...rw, [field]: val };
        if (field === "r1" || field === "r2" || field === "r3") {
          const avg = calcReadingAverage([upd.r1, upd.r2, upd.r3], 3);
          if (avg) upd.actual = avg;
          upd.error = calcObservedErrorUm(upd.dim, upd.actual, errorSignMode);
        } else if (field === "actual" || field === "dim") {
          upd.error = calcObservedErrorUm(upd.dim, upd.actual, errorSignMode);
        }
        return upd;
      });
      onObsRowsChange(next);
    };

    return (
      <div className="space-y-5">
        {sections.map(sec => {
          const secRows = obsRows
            .map((rw, gIdx) => ({ rw, gIdx }))
            .filter(item => (item.rw.section || "Outside").toLowerCase() === sec.toLowerCase());
          return (
            <div key={sec} className="border border-gray-300 rounded-lg overflow-hidden">
              <div className="bg-gray-800 text-white px-3 py-1.5 flex items-center justify-between text-xs font-bold">
                <span>{sec} Measurement ({unit.toUpperCase()})</span>
                <button
                  type="button"
                  onClick={() => onObsRowsChange([...obsRows, { section: sec, dim: "", r1: "", r2: "", r3: "", actual: "", error: "" }])}
                  className="bg-[#e85d04] hover:bg-[#c74e03] px-2 py-0.5 rounded text-[11px] flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add {sec} Row
                </button>
              </div>
              <table className="w-full text-center text-xs">
                <thead className="bg-gray-100 text-gray-800 font-semibold border-b border-gray-300">
                  <tr>
                    <th className="px-2 py-1.5 border-r">Nominal ({unit})</th>
                    <th className="px-2 py-1.5 border-r">X1</th>
                    <th className="px-2 py-1.5 border-r">X2</th>
                    <th className="px-2 py-1.5 border-r">X3</th>
                    <th className="px-2 py-1.5 border-r">Actual</th>
                    <th className="px-2 py-1.5 border-r">Error (μm)</th>
                    <th className="px-2 py-1.5 w-16">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {secRows.length === 0 ? (
                    <tr><td colSpan={7} className="py-3 text-gray-400">No {sec} checkpoints. Click "+ Add {sec} Row".</td></tr>
                  ) : secRows.map(({ rw, gIdx }) => (
                    <tr key={gIdx}>
                      <td className={stdTd}><input value={rw.dim} onChange={e => handleCaliperChange(gIdx, "dim", e.target.value)} className={inpCls} /></td>
                      <td className={yellowTd}><input value={rw.r1} onChange={e => handleCaliperChange(gIdx, "r1", e.target.value)} className={inpCls} /></td>
                      <td className={yellowTd}><input value={rw.r2} onChange={e => handleCaliperChange(gIdx, "r2", e.target.value)} className={inpCls} /></td>
                      <td className={yellowTd}><input value={rw.r3} onChange={e => handleCaliperChange(gIdx, "r3", e.target.value)} className={inpCls} /></td>
                      <td className={yellowTd}><input value={rw.actual} onChange={e => handleCaliperChange(gIdx, "actual", e.target.value)} className={`${inpCls} font-semibold`} /></td>
                      <td className={stdTd}><input value={rw.error} onChange={e => handleCaliperChange(gIdx, "error", e.target.value)} className={inpCls} /></td>
                      <td className="p-1.5">
                        <button type="button" onClick={() => onObsRowsChange(obsRows.filter((_, i) => i !== gIdx))} className="text-red-600 hover:bg-red-50 p-1 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200 text-xs">
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Jaw Parallelism (μm)</label>
            <input value={extras.jawParallelism} onChange={e => onSpecialChange({ ...specialData, caliperExtras: { ...extras, jawParallelism: e.target.value } })} className={inpCls} placeholder="e.g. 5" />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Inside Jaw Width (mm)</label>
            <input value={extras.jawWidth} onChange={e => onSpecialChange({ ...specialData, caliperExtras: { ...extras, jawWidth: e.target.value } })} className={inpCls} placeholder="e.g. 10.00" />
          </div>
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Repeatability (μm)</label>
            <input value={extras.repeatability} onChange={e => onSpecialChange({ ...specialData, caliperExtras: { ...extras, repeatability: e.target.value } })} className={inpCls} placeholder="e.g. 2" />
          </div>
        </div>
      </div>
    );
  }

  // ── 5. Plunger Dial (#42) & Lever Dial (#43) Turn × Step Matrices ───────
  if (calibMode === "dial_plunger" || calibMode === "dial_lever") {
    const dialRows = specialData.dialRows || [];
    const flags = specialData.dialPrintFlags || (calibMode === "dial_lever" ? Array(8).fill(true) : Array(4).fill(true));
    const isLever = calibMode === "dial_lever";

    const updateDialCell = (idx: number, field: keyof DialRow, val: string) => {
      const next = dialRows.map((rw, i) => {
        if (i !== idx) return rw;
        const upd = { ...rw, [field]: val };
        if (field === "upActual" || field === "nominal") {
          upd.upError = calcObservedErrorUm(upd.nominal, upd.upActual, errorSignMode);
        }
        if (field === "dnActual" || field === "nominal") {
          upd.dnError = calcObservedErrorUm(upd.nominal, upd.dnActual, errorSignMode);
        }
        if (field === "dnStyUpActual") {
          upd.dnStyUpError = calcObservedErrorUm(upd.nominal, upd.dnStyUpActual || "", errorSignMode);
        }
        if (field === "dnStyDnActual") {
          upd.dnStyDnError = calcObservedErrorUm(upd.nominal, upd.dnStyDnActual || "", errorSignMode);
        }
        return upd;
      });
      onSpecialChange({ ...specialData, dialRows: next });
    };

    const upSummary = calcDialRevolutionErrors(
      dialRows.map(r => parseFloat(r.upError)),
      dialRows.map(r => parseFloat(r.dnError)),
      10
    );

    const generateSteps = (turns: number, stepMm: number) => {
      const generated: DialRow[] = [];
      let idx = 0;
      for (let t = 1; t <= turns; t++) {
        for (let s = 0; s < 10; s++) {
          if (idx > 0 && s === 0 && t === 1) continue;
          generated.push({
            turn: t,
            step: String(s),
            nominal: (generated.length * stepMm).toFixed(2),
            upActual: "", upError: "", dnActual: "", dnError: "",
            ...(isLever ? { dnStyUpActual: "", dnStyUpError: "", dnStyDnActual: "", dnStyDnError: "" } : {}),
          });
          idx++;
        }
      }
      // final end stop
      generated.push({
        turn: turns + 1,
        step: "0",
        nominal: (generated.length * stepMm).toFixed(2),
        upActual: "", upError: "", dnActual: "", dnError: "",
        ...(isLever ? { dnStyUpActual: "", dnStyUpError: "", dnStyDnActual: "", dnStyDnError: "" } : {}),
      });
      onSpecialChange({ ...specialData, dialRows: generated });
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-gray-800">Print Sections:</span>
            {flags.map((checked, idx) => (
              <label key={idx} className="inline-flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={e => {
                    const nextF = [...flags];
                    nextF[idx] = e.target.checked;
                    onSpecialChange({ ...specialData, dialPrintFlags: nextF });
                  }}
                />
                <span>Tbl {idx + 1}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => generateSteps(1, 0.1)} className="px-2 py-1 bg-white border rounded hover:bg-gray-100">1 Rev (0.1)</button>
            <button type="button" onClick={() => generateSteps(5, 0.1)} className="px-2 py-1 bg-white border rounded hover:bg-gray-100">5 Rev (0.1)</button>
            <button type="button" onClick={() => generateSteps(10, 0.1)} className="px-2 py-1 bg-white border rounded hover:bg-gray-100">10 Rev (0.1)</button>
          </div>
        </div>

        <div className="overflow-x-auto border border-gray-300 rounded-lg">
          <table className="w-full text-center text-xs">
            <thead className="bg-[#222222] text-white">
              <tr>
                <th className="px-2 py-2 border-r border-gray-700">Turn</th>
                <th className="px-2 py-2 border-r border-gray-700">Div</th>
                <th className="px-2 py-2 border-r border-gray-700">Nominal ({unit})</th>
                <th className="px-2 py-2 border-r border-gray-700">{isLever ? "Sty-Up ↑ Act" : "Upward Actual"}</th>
                <th className="px-2 py-2 border-r border-gray-700">{isLever ? "Sty-Up ↑ Err" : "Up Err (μm)"}</th>
                <th className="px-2 py-2 border-r border-gray-700">{isLever ? "Sty-Up ↓ Act" : "Downward Actual"}</th>
                <th className="px-2 py-2 border-r border-gray-700">{isLever ? "Sty-Up ↓ Err" : "Down Err (μm)"}</th>
                {isLever && (
                  <>
                    <th className="px-2 py-2 border-r border-gray-700">Sty-Dn ↑ Act</th>
                    <th className="px-2 py-2 border-r border-gray-700">Sty-Dn ↑ Err</th>
                    <th className="px-2 py-2 border-r border-gray-700">Sty-Dn ↓ Act</th>
                    <th className="px-2 py-2">Sty-Dn ↓ Err</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {dialRows.map((rw, idx) => (
                <tr key={idx}>
                  <td className={stdTd}>{rw.turn}</td>
                  <td className={stdTd}>{rw.step}</td>
                  <td className={stdTd}><input value={rw.nominal} onChange={e => updateDialCell(idx, "nominal", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.upActual} onChange={e => updateDialCell(idx, "upActual", e.target.value)} className={inpCls} /></td>
                  <td className={stdTd}><input value={rw.upError} onChange={e => updateDialCell(idx, "upError", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.dnActual} onChange={e => updateDialCell(idx, "dnActual", e.target.value)} className={inpCls} /></td>
                  <td className={stdTd}><input value={rw.dnError} onChange={e => updateDialCell(idx, "dnError", e.target.value)} className={inpCls} /></td>
                  {isLever && (
                    <>
                      <td className={yellowTd}><input value={rw.dnStyUpActual || ""} onChange={e => updateDialCell(idx, "dnStyUpActual", e.target.value)} className={inpCls} /></td>
                      <td className={stdTd}><input value={rw.dnStyUpError || ""} onChange={e => updateDialCell(idx, "dnStyUpError", e.target.value)} className={inpCls} /></td>
                      <td className={yellowTd}><input value={rw.dnStyDnActual || ""} onChange={e => updateDialCell(idx, "dnStyDnActual", e.target.value)} className={inpCls} /></td>
                      <td className={stdTd}><input value={rw.dnStyDnError || ""} onChange={e => updateDialCell(idx, "dnStyDnError", e.target.value)} className={inpCls} /></td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-orange-50 border border-orange-200 rounded-lg p-3 text-xs">
          <div>1/10 Rev Err: <strong>{upSummary.oneTenthRevUm} μm</strong></div>
          <div>Any 1 Rev Err: <strong>{upSummary.anyOneRevUm} μm</strong></div>
          <div>First 2 Rev Err: <strong>{upSummary.firstTwoRevUm} μm</strong></div>
          <div>All Range Span: <strong>{upSummary.allRangeUm} μm</strong></div>
          <div>Hysteresis: <strong>{upSummary.hysteresisUm} μm</strong></div>
        </div>
      </div>
    );
  }

  // ── 6. Surface Plate 8×16 Moody Grid (#11) ───────────────────────────────
  if (calibMode === "surface_plate") {
    const sp = specialData.surfacePlate || {
      material: "Granite" as const,
      lengthMm: "1000",
      widthMm: "630",
      blockMm: "100",
      method: "2" as const,
      lcVal: "0.001",
      grid: Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => "")),
      result: null,
    };

    const runFlatnessCalc = () => {
      const numGrid = sp.grid.map(row => row.map(v => parseFloat(v)));
      const res = calcSurfacePlateFlatness(numGrid, {
        material: sp.material,
        lengthMm: parseFloat(sp.lengthMm) || 1000,
        widthMm: parseFloat(sp.widthMm) || 630,
        blockMm: parseFloat(sp.blockMm) || 100,
        method: sp.method === "0" ? "div" : sp.method === "1" ? "um_blk" : "um_mtr",
        lcVal: parseFloat(sp.lcVal) || 1,
      });
      onSpecialChange({ ...specialData, surfacePlate: { ...sp, result: res } });
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs">
          <div className="flex flex-wrap gap-3">
            <span>Material: <strong>{sp.material}</strong></span>
            <span>Size: <strong>{sp.lengthMm} × {sp.widthMm} mm</strong></span>
            <span>Block: <strong>{sp.blockMm} mm</strong></span>
            <span>Method: <strong>{sp.method === "0" ? "Division" : sp.method === "1" ? "μm/blk" : "μm/mtr"}</strong></span>
            <span>LC: <strong>{sp.lcVal}</strong></span>
          </div>
          <button
            type="button"
            onClick={runFlatnessCalc}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white px-3 py-1.5 rounded font-semibold flex items-center gap-1.5"
          >
            <Calculator className="w-3.5 h-3.5" /> Calculate Step 1–5 Flatness
          </button>
        </div>

        <div className="overflow-x-auto border border-gray-300 rounded-lg">
          <table className="text-center text-[11px] border-collapse">
            <thead className="bg-gray-800 text-white">
              <tr>
                <th className="px-2 py-1.5 border border-gray-700">R \ C</th>
                {Array.from({ length: 16 }, (_, c) => (
                  <th key={c} className="px-1 py-1.5 border border-gray-700 min-w-[46px]">{c + 1}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sp.grid.map((row, r) => (
                <tr key={r}>
                  <td className="px-2 py-1 bg-gray-100 font-bold border border-gray-300">R{r + 1}</td>
                  {row.map((val, c) => (
                    <td key={c} className="p-0.5 border border-gray-200 bg-[#fffde7]">
                      <input
                        value={val}
                        onChange={e => {
                          const nextG = sp.grid.map((rw, ri) => ri === r ? rw.map((cv, ci) => ci === c ? e.target.value : cv) : rw);
                          onSpecialChange({ ...specialData, surfacePlate: { ...sp, grid: nextG } });
                        }}
                        className="w-11 text-center text-[11px] border border-gray-200 rounded py-0.5 bg-white"
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {sp.result && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-2 text-xs">
            <div className="flex flex-wrap gap-6 font-semibold text-emerald-950">
              <span>Step 5 Overall Flatness Error: <strong className="text-base">{sp.result.flatnessUm} μm</strong></span>
              <span>Corners — A: {sp.result.corners.A} | B: {sp.result.corners.B} | C: {sp.result.corners.C} | D: {sp.result.corners.D} μm</span>
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] text-emerald-800">
              <span>Grade 0 Limit: ≤ {sp.result.gradeLimitsUm.grade0} μm</span>
              <span>Grade 1 Limit: ≤ {sp.result.gradeLimitsUm.grade1} μm</span>
              <span>Grade 2 Limit: ≤ {sp.result.gradeLimitsUm.grade2} μm</span>
              <span>Grade 3 Limit: ≤ {sp.result.gradeLimitsUm.grade3} μm</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 7. Slip Gauge Box Dual Pos A / B (#15) ───────────────────────────────
  if (calibMode === "slip_box_dual") {
    const slips = specialData.slipBoxRows || [];
    const updSlip = (idx: number, key: keyof typeof slips[0], val: string) => {
      const next = slips.map((rw, i) => {
        if (i !== idx) return rw;
        const u = { ...rw, [key]: val };
        u.avgA = calcReadingAverage([u.a1, u.a2, u.a3], 4);
        u.avgB = calcReadingAverage([u.b1, u.b2, u.b3], 4);
        const nom = parseFloat(u.size);
        const vals = [parseFloat(u.avgA), parseFloat(u.avgB)].filter(v => !isNaN(v));
        if (!isNaN(nom) && vals.length > 0) {
          const worst = vals.reduce((a, b) => Math.abs(b - nom) > Math.abs(a - nom) ? b : a, vals[0]);
          u.devCenter = ((worst - nom) * 1000).toFixed(2);
        }
        return u;
      });
      onSpecialChange({ ...specialData, slipBoxRows: next });
    };

    return (
      <div className="space-y-3">
        <div className="overflow-x-auto border border-gray-300 rounded-lg">
          <table className="w-full text-center text-xs">
            <thead className="bg-[#222222] text-white">
              <tr>
                <th className="px-2 py-2 border-r border-gray-700">Size (mm)</th>
                <th className="px-2 py-2 border-r border-gray-700">A1</th>
                <th className="px-2 py-2 border-r border-gray-700">A2</th>
                <th className="px-2 py-2 border-r border-gray-700">A3</th>
                <th className="px-2 py-2 border-r border-gray-700">Avg A</th>
                <th className="px-2 py-2 border-r border-gray-700">B1</th>
                <th className="px-2 py-2 border-r border-gray-700">B2</th>
                <th className="px-2 py-2 border-r border-gray-700">B3</th>
                <th className="px-2 py-2 border-r border-gray-700">Avg B</th>
                <th className="px-2 py-2 border-r border-gray-700">Dev at Center (μm)</th>
                <th className="px-2 py-2 w-12">Del</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {slips.map((rw, idx) => (
                <tr key={idx}>
                  <td className={stdTd}><input value={rw.size} onChange={e => updSlip(idx, "size", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.a1} onChange={e => updSlip(idx, "a1", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.a2} onChange={e => updSlip(idx, "a2", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.a3} onChange={e => updSlip(idx, "a3", e.target.value)} className={inpCls} /></td>
                  <td className={`${stdTd} font-semibold`}>{rw.avgA || "—"}</td>
                  <td className={yellowTd}><input value={rw.b1} onChange={e => updSlip(idx, "b1", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.b2} onChange={e => updSlip(idx, "b2", e.target.value)} className={inpCls} /></td>
                  <td className={yellowTd}><input value={rw.b3} onChange={e => updSlip(idx, "b3", e.target.value)} className={inpCls} /></td>
                  <td className={`${stdTd} font-semibold`}>{rw.avgB || "—"}</td>
                  <td className={stdTd}><input value={rw.devCenter} onChange={e => updSlip(idx, "devCenter", e.target.value)} className={`${inpCls} font-semibold`} /></td>
                  <td className="p-1.5">
                    <button type="button" onClick={() => onSpecialChange({ ...specialData, slipBoxRows: slips.filter((_, i) => i !== idx) })} className="text-red-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() => onSpecialChange({ ...specialData, slipBoxRows: [...slips, { size: "", a1: "", a2: "", a3: "", avgA: "", b1: "", b2: "", b3: "", avgB: "", devCenter: "" }] })}
          className="text-xs text-[#e85d04] font-semibold flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Add Slip Size Row
        </button>
      </div>
    );
  }

  // ── 8. Surface Roughness 10×4 Ra Matrix (#17) ────────────────────────────
  if (calibMode === "roughness_10x4") {
    const raRows = specialData.roughnessRows || [];
    const updRa = (idx: number, key: keyof typeof raRows[0], val: string) => {
      const next = raRows.map((rw, i) => {
        if (i !== idx) return rw;
        const u = { ...rw, [key]: val };
        const nums = [u.ra1, u.ra2, u.ra3, u.ra4].map(parseFloat).filter(n => !isNaN(n));
        if (nums.length > 0) {
          const avgVal = nums.reduce((a, b) => a + b, 0) / nums.length;
          u.avg = avgVal.toFixed(3);
          const nom = parseFloat(u.nominal);
          if (!isNaN(nom)) u.deviation = (avgVal - nom).toFixed(3);
        }
        return u;
      });
      onSpecialChange({ ...specialData, roughnessRows: next });
    };

    const allAvgs = raRows.map(r => parseFloat(r.avg)).filter(n => !isNaN(n));
    const overallRa = allAvgs.length > 0 ? (allAvgs.reduce((a, b) => a + b, 0) / allAvgs.length).toFixed(3) : "—";

    return (
      <div className="space-y-3">
        <table className="w-full text-center text-xs border border-gray-300">
          <thead className="bg-[#222222] text-white">
            <tr>
              <th className="px-2 py-2 border-r border-gray-700">Sr.No.</th>
              <th className="px-2 py-2 border-r border-gray-700">Nominal Ra (μm)</th>
              <th className="px-2 py-2 border-r border-gray-700">Ra 1</th>
              <th className="px-2 py-2 border-r border-gray-700">Ra 2</th>
              <th className="px-2 py-2 border-r border-gray-700">Ra 3</th>
              <th className="px-2 py-2 border-r border-gray-700">Ra 4</th>
              <th className="px-2 py-2 border-r border-gray-700">Average (μm)</th>
              <th className="px-2 py-2">Deviation (μm)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {raRows.map((rw, idx) => (
              <tr key={rw.srNo}>
                <td className={`${stdTd} font-bold`}>{rw.srNo}</td>
                <td className={stdTd}><input value={rw.nominal} onChange={e => updRa(idx, "nominal", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={rw.ra1} onChange={e => updRa(idx, "ra1", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={rw.ra2} onChange={e => updRa(idx, "ra2", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={rw.ra3} onChange={e => updRa(idx, "ra3", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={rw.ra4} onChange={e => updRa(idx, "ra4", e.target.value)} className={inpCls} /></td>
                <td className={`${stdTd} font-semibold`}>{rw.avg || "—"}</td>
                <td className={stdTd}><input value={rw.deviation} onChange={e => updRa(idx, "deviation", e.target.value)} className={inpCls} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="bg-orange-50 border border-orange-200 rounded-lg px-4 py-2 text-xs">
          Overall Mean Ra: <strong>{overallRa} μm</strong>
        </div>
      </div>
    );
  }

  // ── 9. Micrometer Setting Masters + Parallelism/Flatness (#38 / #39) ─────
  if (calibMode === "micrometer_set") {
    const masters = specialData.settingMasters || [];
    const extras = specialData.micExtras || { parallelism: "", flatness: "", squareness: "", repeatability: "" };

    const handleObs = (idx: number, field: keyof ObsRow, val: string) => {
      const next = obsRows.map((rw, i) => {
        if (i !== idx) return rw;
        const u = { ...rw, [field]: val };
        if (field === "r1" || field === "r2" || field === "r3") {
          const avg = calcReadingAverage([u.r1, u.r2, u.r3], effectiveDec);
          if (avg) u.actual = avg;
          u.error = calcObservedErrorUm(u.dim, u.actual, errorSignMode);
        } else if (field === "actual" || field === "dim") {
          u.error = calcObservedErrorUm(u.dim, u.actual, errorSignMode);
        }
        return u;
      });
      onObsRowsChange(next);
    };

    return (
      <div className="space-y-4">
        <table className="w-full text-center text-xs border border-gray-300">
          <thead className="bg-[#222222] text-white">
            <tr>
              <th className="px-2 py-2 border-r border-gray-700">Measured Dim ({unit.toUpperCase()})</th>
              <th className="px-2 py-2 border-r border-gray-700">Reading 1</th>
              <th className="px-2 py-2 border-r border-gray-700">Reading 2</th>
              <th className="px-2 py-2 border-r border-gray-700">Reading 3</th>
              <th className="px-2 py-2 border-r border-gray-700">Actual Reading</th>
              <th className="px-2 py-2 border-r border-gray-700">Observed Error (μm)</th>
              <th className="px-2 py-2 w-16">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {obsRows.map((row, idx) => (
              <tr key={idx}>
                <td className={stdTd}><input value={row.dim} onChange={e => handleObs(idx, "dim", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.r1} onChange={e => handleObs(idx, "r1", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.r2} onChange={e => handleObs(idx, "r2", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.r3} onChange={e => handleObs(idx, "r3", e.target.value)} className={inpCls} /></td>
                <td className={yellowTd}><input value={row.actual} onChange={e => handleObs(idx, "actual", e.target.value)} className={`${inpCls} font-semibold`} /></td>
                <td className={stdTd}><input value={row.error} onChange={e => handleObs(idx, "error", e.target.value)} className={inpCls} /></td>
                <td className="p-1.5">
                  <button type="button" onClick={() => onObsRowsChange(obsRows.filter((_, i) => i !== idx))} className="text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" onClick={() => onObsRowsChange([...obsRows, { dim: "", r1: "", r2: "", r3: "", actual: "", error: "" }])} className="text-xs text-[#e85d04] font-semibold flex items-center gap-1">
          <Plus className="w-3.5 h-3.5" /> Add Checkpoint
        </button>

        {/* Setting Masters */}
        <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-gray-800">
            <span>Setting Masters / Rods</span>
            <button type="button" onClick={() => onSpecialChange({ ...specialData, settingMasters: [...masters, { nominal: "", actual: "" }] })} className="text-[#e85d04] flex items-center gap-1">
              <Plus className="w-3 h-3" /> Add Setting Master
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {masters.map((sm, i) => (
              <div key={i} className="flex items-center gap-1.5 bg-white p-1.5 rounded border text-xs">
                <input value={sm.nominal} onChange={e => { const n = [...masters]; n[i] = { ...sm, nominal: e.target.value }; onSpecialChange({ ...specialData, settingMasters: n }); }} className={inpCls} placeholder="Nominal" />
                <input value={sm.actual} onChange={e => { const n = [...masters]; n[i] = { ...sm, actual: e.target.value }; onSpecialChange({ ...specialData, settingMasters: n }); }} className={inpCls} placeholder="Actual" />
                <button type="button" onClick={() => onSpecialChange({ ...specialData, settingMasters: masters.filter((_, idx) => idx !== i) })} className="text-red-500 p-0.5"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs">
            <div><label className="font-semibold text-gray-700">Parallelism (μm)</label><input value={extras.parallelism} onChange={e => onSpecialChange({ ...specialData, micExtras: { ...extras, parallelism: e.target.value } })} className={inpCls} /></div>
            <div><label className="font-semibold text-gray-700">Flatness (μm)</label><input value={extras.flatness} onChange={e => onSpecialChange({ ...specialData, micExtras: { ...extras, flatness: e.target.value } })} className={inpCls} /></div>
            <div><label className="font-semibold text-gray-700">Repeatability (μm)</label><input value={extras.repeatability} onChange={e => onSpecialChange({ ...specialData, micExtras: { ...extras, repeatability: e.target.value } })} className={inpCls} /></div>
          </div>
        </div>
      </div>
    );
  }

  // ── 10. Fixed Geometric & Specialized Single-Table Forms (#8, #9, #13, #16, #51, #54) ──
  const tp54 = specialData.taperPlugExtras || { taperAngle: "", length1: "", length2: "" };
  const handleGenericRowChange = (idx: number, field: keyof ObsRow, val: string) => {
    const next = obsRows.map((rw, i) => {
      if (i !== idx) return rw;
      const u = { ...rw, [field]: val };
      if (field === "r1" || field === "r2" || field === "r3") {
        const avg = calcReadingAverage([u.r1, u.r2, u.r3], effectiveDec);
        if (avg) u.actual = avg;
      }
      return u;
    });
    onObsRowsChange(next);
  };

  return (
    <div className="space-y-3">
      {calibMode === "taper_thread" && (
        <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs">
          <span className="font-bold text-gray-800">Measurement Plane (#51):</span>
          {(["Small End", "Gauge Plane"] as const).map(pl => (
            <label key={pl} className="inline-flex items-center gap-1 cursor-pointer">
              <input
                type="radio"
                checked={(specialData.taperThreadPlane || "Small End") === pl}
                onChange={() => onSpecialChange({ ...specialData, taperThreadPlane: pl })}
              />
              <span>{pl}</span>
            </label>
          ))}
        </div>
      )}

      {calibMode === "taper_plug_plain" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-orange-50 border border-orange-200 rounded-lg p-3 text-xs">
          <div>
            <label className="font-semibold text-gray-700">Taper (Deg. Min. Sec.)</label>
            <input value={tp54.taperAngle} onChange={e => onSpecialChange({ ...specialData, taperPlugExtras: { ...tp54, taperAngle: e.target.value } })} className={inpCls} placeholder="Deg. Min. Sec." />
          </div>
          <div>
            <label className="font-semibold text-gray-700">Total Gauge Length 1 (mm)</label>
            <input value={tp54.length1} onChange={e => onSpecialChange({ ...specialData, taperPlugExtras: { ...tp54, length1: e.target.value } })} className={inpCls} />
          </div>
          <div>
            <label className="font-semibold text-gray-700">Total Gauge Length 2 (mm)</label>
            <input value={tp54.length2} onChange={e => onSpecialChange({ ...specialData, taperPlugExtras: { ...tp54, length2: e.target.value } })} className={inpCls} />
          </div>
        </div>
      )}

      <table className="w-full text-center text-xs border border-gray-300">
        <thead className="bg-[#222222] text-white">
          <tr>
            <th className="px-3 py-2 border-r border-gray-700">
              {calibMode === "spline_5row" ? "Involute Spline Parameter" : calibMode === "angle_deg_min" ? "Nominal Angle (Deg)" : "Parameter / Dimension"}
            </th>
            <th className="px-2 py-2 border-r border-gray-700">X1</th>
            <th className="px-2 py-2 border-r border-gray-700">X2</th>
            <th className="px-2 py-2 border-r border-gray-700">X3</th>
            <th className="px-2 py-2 border-r border-gray-700">
              {calibMode === "angle_deg_min" ? "Actual (Deg. Min.)" : `Actual / Avg (${unit})`}
            </th>
            <th className="px-2 py-2 w-12">Del</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {obsRows.map((rw, idx) => (
            <tr key={idx}>
              <td className={stdTd}><input value={rw.dim} onChange={e => handleGenericRowChange(idx, "dim", e.target.value)} className={`${inpCls} text-left`} /></td>
              <td className={yellowTd}><input value={rw.r1} onChange={e => handleGenericRowChange(idx, "r1", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={rw.r2} onChange={e => handleGenericRowChange(idx, "r2", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={rw.r3} onChange={e => handleGenericRowChange(idx, "r3", e.target.value)} className={inpCls} /></td>
              <td className={yellowTd}><input value={rw.actual} onChange={e => handleGenericRowChange(idx, "actual", e.target.value)} className={`${inpCls} font-bold`} /></td>
              <td className="p-1.5"><button type="button" onClick={() => onObsRowsChange(obsRows.filter((_, i) => i !== idx))} className="text-red-600"><Trash2 className="w-3.5 h-3.5" /></button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" onClick={() => onObsRowsChange([...obsRows, { dim: "", r1: "", r2: "", r3: "", actual: "", error: "" }])} className="text-xs text-[#e85d04] font-semibold flex items-center gap-1">
        <Plus className="w-3.5 h-3.5" /> Add Parameter Row
      </button>
    </div>
  );
}
