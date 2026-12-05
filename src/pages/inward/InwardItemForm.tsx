import { useEffect, useState } from "react";
import ComboSelect from "../../components/ComboSelect";
import { InwardItem, InwardParameter } from "./types";
import { calcPlugGauge, calcSnapGauge, fmt4, CalcResult, GaugeUnit } from "./toleranceCalc";
import { DbThreadSpec, DbTaperReading, DbDialTable } from "../../lib/supabase";

interface Props {
  form: Omit<InwardItem, "id" | "inwardBillId">;
  editingItemId: string | null;
  gaugeNames: string[];
  readingMastersMap?: Record<string, number>;
  threadSpecs?: DbThreadSpec[];
  taperReadings?: DbTaperReading[];
  dialTables?: DbDialTable[];
  gaugeTypeByName?: Record<string, string>;
  onChange: (field: keyof Omit<InwardItem, "id" | "inwardBillId">, value: any) => void;
  onSave: () => void;
  onUpdate: () => void;
  onBack: () => void;
}

// Gauge types representing external shaft / OD checking (ID Limit / Snap / Ring Go-NoGo — original #gy2 idlimit.js)
const SNAP_GAUGE_TYPES = new Set([
  "ID Limit Gauge",
  "Fixed Snap Gauge",
  "Snap Gauge",
  "Go,No-go Ring gauge",
  "Plain Ring Gauge",
  "RING GAUGE (GO/NOGO)",
  "Width Gauge (Snap Type)",
  "FLUSH PIN GAUGE (SNAP TYPE)",
]);

const THREAD_TYPES = new Set(["Thread Plug Gauge", "Thread Ring Gauge", "Plain Thread Plug Gauge", "Plain Thread Ring Gauge"]);
const TAPER_THREAD_TYPES = new Set(["Taper Thread Plug Gauge", "Taper Thread Ring Gauge", "Taper Plug Gauge", "Taper Ring Gauge"]);
const DIAL_TYPES = new Set(["Dial Indicator", "Plunger Dial", "Lever Dial", "Digital Dial Gauge"]);
const RANGE_TYPES = new Set([
  "Vernier Caliper", "Caliper", "Depth Caliper", "Micrometer", "External Micrometer",
  "Internal Micrometer", "Depth Micrometer", "Height Gauge", "2 D Height Gauge",
  "Bore Gauge", "Dial Snap Gauge", "Pressure Gauge", "Fixe Range Gauge", "Surface Plate",
  "Comparator Stand", "Angle Plate", "V Block",
]);

function isSnapType(gaugeType: string): boolean {
  return SNAP_GAUGE_TYPES.has(gaugeType);
}

export default function InwardItemForm({
  form, editingItemId, gaugeNames, readingMastersMap,
  threadSpecs = [], taperReadings = [], dialTables = [], gaugeTypeByName = {},
  onChange, onSave, onUpdate, onBack,
}: Props) {
  const [calcInfo, setCalcInfo] = useState<CalcResult | null>(null);
  // Grade Method: K and G entered directly
  const [kValue, setKValue] = useState("");
  const [gValue, setGValue] = useState("");
  // Range & Master spec helpers
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [leastCount, setLeastCount] = useState("");
  const [selectedStdSpec, setSelectedStdSpec] = useState("");
  const [selectedDialTbl, setSelectedDialTbl] = useState("");

  const getFreqWarning = () => {
    const raw = (form.calibFrequency || "").trim();
    if (!raw) {
      return { type: "warn", message: "Invalid frequency limit: Frequency is not set" };
    }
    const num = parseInt(raw.replace(/\D+/g, ""), 10);
    if (isNaN(num) || num <= 0) {
      return { type: "error", message: "Invalid frequency limit: Must be a positive number" };
    }
    const norm = (form.gaugeName || "").toLowerCase().replace(/guage/g, "gauge").replace(/[^a-z0-9]/g, "").trim();
    const max = readingMastersMap?.[norm];
    if (max && num > max) {
      return { type: "error", message: `Frequency limit exceeded: Max available is ${max}` };
    }
    return { type: "ok", message: `${num} checkpoints` };
  };

  const f = "w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
  const s = `${f} appearance-none cursor-pointer`;
  const l = "block text-xs font-semibold text-gray-800 mb-1";
  const inp = "w-full border border-gray-300 rounded px-2 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange bg-white";

  // ── Auto-calculate: Tolerance Method ──────────────────────────────────────
  useEffect(() => {
    if (form.method !== "Tolerance Method") return;
    if (THREAD_TYPES.has(form.gaugeType) || TAPER_THREAD_TYPES.has(form.gaugeType) || RANGE_TYPES.has(form.gaugeType)) return;
    const D = parseFloat(form.size);
    const UT = parseFloat(form.upperTolerance);
    const LT = parseFloat(form.lowerTolerance);
    if (isNaN(D) || isNaN(UT) || isNaN(LT)) return;

    const unit: GaugeUnit = form.unit === "inch" ? "inch" : "mm";
    const snap = isSnapType(form.gaugeType);
    const result = snap ? calcSnapGauge(D, UT, LT, unit) : calcPlugGauge(D, UT, LT, unit);
    setCalcInfo(result);
    applyResult(result);
    const utFmt = (UT >= 0 ? "+" : "") + UT.toFixed(4);
    const ltFmt = LT.toFixed(4);
    onChange("specification", `${D.toFixed(4)} (${utFmt}/${ltFmt}) ${unit}.`);
  }, [form.method, form.gaugeType, form.size, form.upperTolerance, form.lowerTolerance, form.unit]);

  // ── Auto-calculate: Grade Method (K and G entered directly) ───────────────
  useEffect(() => {
    if (form.method !== "Grade Method") return;
    const K = parseFloat(kValue);
    const G = parseFloat(gValue);
    if (isNaN(K) || isNaN(G)) return;
    // Derive D as midpoint, UT = G - D, LT = K - D
    const D = (K + G) / 2;
    const UT = G - D;
    const LT = K - D;
    const unit: GaugeUnit = form.unit === "inch" ? "inch" : "mm";
    const snap = isSnapType(form.gaugeType);
    const result = snap ? calcSnapGauge(D, UT, LT, unit) : calcPlugGauge(D, UT, LT, unit);
    setCalcInfo(result);
    applyResult(result);
  }, [form.method, form.gaugeType, kValue, gValue, form.unit]);

  const handleThreadSpecSelect = (designation: string) => {
    setSelectedStdSpec(designation);
    const found = threadSpecs.find(t => t.designation === designation);
    if (!found) return;
    onChange("specification", designation);
    const goMax = String(found.go_wear_max ?? found.major_dia_max ?? "");
    const goMin = String(found.go_wear_min ?? found.major_dia_min ?? "");
    const goWear = String(found.go_wear_lmt ?? found.pitch_dia_max ?? "");
    const ngMax = String(found.nogo_wear_max ?? found.pitch_dia_min ?? "");
    const ngMin = String(found.nogo_wear_min ?? found.minor_dia_min ?? "");
    const ngWear = String(found.nogo_wear_lmt ?? found.minor_dia_max ?? "");
    onChange("parameters", [
      { parameter: "Go", basicSize: "", specLimitMax: goMax, specLimitMin: goMin, wearLimit: goWear },
      { parameter: "No Go", basicSize: "", specLimitMax: ngMax, specLimitMin: ngMin, wearLimit: ngWear },
    ]);
  };

  const handleTaperSpecSelect = (designation: string) => {
    setSelectedStdSpec(designation);
    const found = taperReadings.find(t => t.designation === designation);
    if (!found) return;
    onChange("specification", designation);
    onChange("parameters", [
      { parameter: "Pitch Dia", basicSize: "", specLimitMax: String(found.pitch_dia_max ?? found.small_end_dia ?? ""), specLimitMin: String(found.pitch_dia_min ?? found.large_end_dia ?? ""), wearLimit: "" },
      { parameter: "Max Step", basicSize: String(found.max_step ?? found.gauge_length ?? ""), specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Basic Step", basicSize: String(found.basic_step ?? found.standoff ?? ""), specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Min Step", basicSize: String(found.min_step ?? found.is_std ?? ""), specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Total Length", basicSize: String(found.total_length ?? found.remark ?? ""), specLimitMax: "", specLimitMin: "", wearLimit: "" },
    ]);
  };

  const updateRangeSpec = (rf: string, rt: string, lc: string) => {
    setRangeFrom(rf);
    setRangeTo(rt);
    setLeastCount(lc);
    const parts = [];
    if (rf || rt) parts.push(`${rf || "0"} - ${rt || "0"} ${form.unit || "mm"}`);
    if (lc) parts.push(`LC ${lc}`);
    if (parts.length > 0) onChange("specification", parts.join(", "));
  };

  function applyResult(result: CalcResult) {
    const updated: InwardParameter[] = [
      {
        parameter: "Go",
        basicSize: fmt4(result.go.basicSize),
        specLimitMax: fmt4(result.go.specLimitMax),
        specLimitMin: fmt4(result.go.specLimitMin),
        wearLimit: fmt4(result.go.wearLimit),
      },
      {
        parameter: "No Go",
        basicSize: fmt4(result.noGo.basicSize),
        specLimitMax: fmt4(result.noGo.specLimitMax),
        specLimitMin: fmt4(result.noGo.specLimitMin),
        wearLimit: "",
      },
    ];
    onChange("parameters", updated);
  }

  const updateParam = (idx: number, key: keyof InwardParameter, val: string) => {
    const updated = form.parameters.map((p, i) => i === idx ? { ...p, [key]: val } : p);
    onChange("parameters", updated);
  };

  const isAutoCalc = form.method === "Tolerance Method" || form.method === "Grade Method";

  const renderCalcInfoBar = () => {
    if (!calcInfo) return null;
    const isSnap = calcInfo.kind === "snap";
    return (
      <div className="flex flex-wrap gap-4 text-xs text-text-secondary bg-orange-50 border border-orange-200 rounded-lg px-4 py-2.5">
        <span>K = <strong className="text-text-primary">{fmt4(calcInfo.K)}</strong></span>
        <span>G = <strong className="text-text-primary">{fmt4(calcInfo.G)}</strong></span>
        <span>T = <strong className="text-text-primary">{calcInfo.T_um} μm</strong></span>
        <span>Grade = <strong className="text-brand-orange">{calcInfo.grade}</strong></span>
        {isSnap ? (
          <>
            <span>Z1 = {calcInfo.Z1_um} μm</span>
            <span>H1/2 = {calcInfo.halfH1_um} μm</span>
            <span>HP/2 = {calcInfo.halfHp_um} μm</span>
            <span>Y1 = {calcInfo.Y1_um} μm</span>
          </>
        ) : (
          <>
            <span>Z = {calcInfo.Z_um} μm</span>
            <span>H/2 = {calcInfo.halfH_um} μm</span>
            <span>Hs/2 = {calcInfo.halfHs_um} μm</span>
            <span>Y = {calcInfo.Y_um} μm</span>
          </>
        )}
        {(calcInfo.at_um ?? 0) > 0 && (
          <span>@ = {calcInfo.at_um} μm</span>
        )}
        <span className="ml-auto text-[10px] text-text-muted font-medium uppercase tracking-wide">
          {isSnap ? "Outside / Shaft (Table 3)" : "Inside / Hole (Table 2)"}
        </span>
      </div>
    );
  };

  const renderMethodInputs = () => {
    if (THREAD_TYPES.has(form.gaugeType) && threadSpecs.length > 0) {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={l}>Thread Standard Specification (Auto-fill Go/No-Go Limits)</label>
              <ComboSelect
                value={selectedStdSpec}
                onChange={handleThreadSpecSelect}
                options={["", ...threadSpecs.map(t => t.designation)]}
                placeholder="Select thread designation..."
              />
            </div>
            <div>
              <label className={l}>Specification Text</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. M12 x 1.75 6H" />
            </div>
          </div>
        </div>
      );
    }

    if (TAPER_THREAD_TYPES.has(form.gaugeType) && taperReadings.length > 0) {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={l}>Taper Thread Standard Specification</label>
              <ComboSelect
                value={selectedStdSpec}
                onChange={handleTaperSpecSelect}
                options={["", ...taperReadings.map(t => t.designation)]}
                placeholder="Select taper designation..."
              />
            </div>
            <div>
              <label className={l}>Specification Text</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. 1/2 NPT" />
            </div>
          </div>
        </div>
      );
    }

    if (RANGE_TYPES.has(form.gaugeType) || DIAL_TYPES.has(form.gaugeType)) {
      const dialNames = dialTables.map(d => {
        try {
          if (d.remark?.startsWith("{")) {
            const p = JSON.parse(d.remark);
            if (p.tableName) return p.tableName;
          }
        } catch { /* ignore */ }
        return `${d.gauge_type} (${d.range_from}-${d.range_to})`;
      });
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className={l}>Range From</label>
              <input value={rangeFrom} onChange={e => updateRangeSpec(e.target.value, rangeTo, leastCount)} className={f} placeholder="e.g. 0" />
            </div>
            <div>
              <label className={l}>Range To</label>
              <input value={rangeTo} onChange={e => updateRangeSpec(rangeFrom, e.target.value, leastCount)} className={f} placeholder="e.g. 150" />
            </div>
            <div>
              <label className={l}>Least Count</label>
              <input value={leastCount} onChange={e => updateRangeSpec(rangeFrom, rangeTo, e.target.value)} className={f} placeholder="e.g. 0.01" />
            </div>
            <div>
              <label className={l}>Specification Summary</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. 0 - 150 mm, LC 0.01" />
            </div>
          </div>
          {DIAL_TYPES.has(form.gaugeType) && dialNames.length > 0 && (
            <div className="w-72">
              <label className={l}>Dial Table Preset</label>
              <ComboSelect value={selectedDialTbl} onChange={v => { setSelectedDialTbl(v); if (v) onChange("specification", `${form.specification ? form.specification + " | " : ""}${v}`); }} options={["", ...dialNames]} placeholder="Select dial table..." />
            </div>
          )}
        </div>
      );
    }

    if (form.method === "Tolerance Method") {
      return (
        <div className="md:col-span-2 flex flex-col gap-3">
          <div className="flex items-center gap-4 flex-wrap bg-surface-muted rounded-lg px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-secondary whitespace-nowrap">Size (D)</span>
              <input value={form.size} onChange={e => onChange("size", e.target.value)}
                className="w-24 border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange bg-white"
                placeholder="e.g. 50" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-secondary whitespace-nowrap">Upper Tolerance</span>
              <input value={form.upperTolerance} onChange={e => onChange("upperTolerance", e.target.value)}
                className="w-28 border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange bg-white"
                placeholder="e.g. +0.350" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-text-secondary whitespace-nowrap">Lower Tolerance</span>
              <input value={form.lowerTolerance} onChange={e => onChange("lowerTolerance", e.target.value)}
                className="w-28 border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange bg-white"
                placeholder="e.g. -0.350" />
            </div>
          </div>
          {renderCalcInfoBar()}
          <p className="text-[11px] text-text-muted">
            IT Grade auto-detected from T_μm per IS 3455:1971 —{" "}
            {isSnapType(form.gaugeType)
              ? "Table 3 (Outside/Shaft): Go = (G−Z1) ± H1/2  ·  No-Go = K ± H1/2  ·  Wear = G+Y1"
              : "Table 2 (Inside/Hole): Go = (K+Z) ± H/2  ·  No-Go = G ± H/2  ·  Wear = K−Y"}
          </p>
        </div>
      );
    }

    if (form.method === "Grade Method") {
      return (
        <div className="md:col-span-2 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-surface-muted rounded-lg px-4 py-3">
            <div>
              <label className={l}>K — Lower limit of work piece</label>
              <input value={kValue} onChange={e => setKValue(e.target.value)} className={f} placeholder="e.g. 49.650" />
            </div>
            <div>
              <label className={l}>G — Higher limit of work piece</label>
              <input value={gValue} onChange={e => setGValue(e.target.value)} className={f} placeholder="e.g. 50.350" />
            </div>
          </div>
          {renderCalcInfoBar()}
          <p className="text-[11px] text-text-muted">
            Enter K and G directly. IT Grade auto-detected per IS 3455:1971.
          </p>
        </div>
      );
    }

    return null;
  };

  const renderParamsTable = () => (
    <div className="md:col-span-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          <thead className="bg-gray-800 text-white">
            <tr>
              {["Parameter (mm)", "Basic Size", "Spec. Limit Max", "Spec. Limit Min", "Wear Limit"].map(h => (
                <th key={h} className="px-3 py-2.5 text-left font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {form.parameters.map((p, idx) => (
              <tr key={idx} className={idx % 2 === 0 ? "bg-white" : "bg-surface-subtle/40"}>
                <td className="px-3 py-2.5 font-medium text-text-primary">{p.parameter}</td>
                {(["basicSize", "specLimitMax", "specLimitMin", "wearLimit"] as (keyof InwardParameter)[]).map(key => (
                  <td key={key} className="p-1.5">
                    <input
                      value={p[key]}
                      onChange={e => updateParam(idx, key, e.target.value)}
                      readOnly={isAutoCalc}
                      className={`${inp} ${isAutoCalc ? "bg-surface-muted text-text-secondary cursor-default" : ""}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isAutoCalc && (
        <p className="text-[11px] text-text-muted mt-1.5">
          Auto-calculated per IS 3455:1971. Change inputs above to update.
        </p>
      )}
    </div>
  );

  return (
    <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
      <div className="bg-[#e85d04] text-white px-4 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
        <span>Guage Inward Form</span>
        {editingItemId !== null && (
          <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded text-white font-medium">
            Editing Item #{editingItemId}
          </span>
        )}
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label className={l}>Gauge Name:</label>
          <ComboSelect
            value={form.gaugeName}
            onChange={v => {
              onChange("gaugeName", v);
              const mappedType = gaugeTypeByName[v];
              if (mappedType) onChange("gaugeType", mappedType);
            }}
            options={gaugeNames}
            placeholder="Select or type gauge name..."
          />
        </div>
        <div>
          <label className={l}>Class:</label>
          <ComboSelect value={form.class} onChange={v => onChange("class", v)} options={["No Type", "Class A", "Class B", "Class C", "Class X"]} />
        </div>
        <div>
          <label className={l}>Gauge Type:</label>
          <ComboSelect value={form.gaugeType} onChange={v => onChange("gaugeType", v)} options={[
            "OD Limit Gauge", "ID Limit Gauge", "Plain Plug Gauge", "Plain Ring Gauge",
            "Thread Plug Gauge", "Thread Ring Gauge", "Taper Plug Gauge", "Taper Ring Gauge",
            "Fixed Snap Gauge", "Go,No-go Ring gauge",
            "Dial Indicator", "Vernier Caliper", "Micrometer", "Height Gauge",
            "Depth Micrometer", "Bore Gauge", "Comparator Stand", "Angle Plate", "V Block",
            "Master Ring", "Digital Dial Gauge", "External Micrometer", "Fixe Range Gauge",
          ]} />
        </div>

        <div><label className={l}>Identi No.:</label><input value={form.identificationNo} onChange={e => onChange("identificationNo", e.target.value)} className={f} /></div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className={l.replace("mb-1", "")}>Cal.Freq:</label>
            {(() => {
              const info = getFreqWarning();
              if (info.type === "warn") {
                return <span className="text-[10px] text-amber-600 font-semibold">⚠️ Not set</span>;
              }
              if (info.type === "error") {
                return <span className="text-[10px] text-red-600 font-semibold">⚠️ {info.message.replace(/^.*:\s*/, "")}</span>;
              }
              return <span className="text-[10px] text-green-600 font-semibold">✓ {info.message}</span>;
            })()}
          </div>
          <input
            value={form.calibFrequency}
            onChange={e => onChange("calibFrequency", e.target.value)}
            className={`${f} ${getFreqWarning().type === "warn"
                ? "border-amber-400 focus:border-amber-500 focus:ring-amber-500"
                : getFreqWarning().type === "error"
                  ? "border-red-500 focus:border-red-600 focus:ring-red-500"
                  : ""
              }`}
            placeholder="e.g. 5"
          />
          {getFreqWarning().type !== "ok" && (
            <p className={`text-[11px] mt-1 font-medium ${getFreqWarning().type === "warn" ? "text-amber-700" : "text-red-600"
              }`}>
              {getFreqWarning().message}
            </p>
          )}
        </div>
        <div><label className={l}>Make:</label><input value={form.make} onChange={e => onChange("make", e.target.value)} className={f} /></div>

        <div><label className={l}>Manf. SR. No:</label><input value={form.manuSrNo} onChange={e => onChange("manuSrNo", e.target.value)} className={f} /></div>
        <div>
          <label className={l}>Process:</label>
          <ComboSelect value={form.process} onChange={v => onChange("process", v)} options={["Calibration", "Repair", "Calibration & Repairing", "Data Save Only"]} />
        </div>
        <div>
          <label className={l}>Unit:</label>
          <ComboSelect value={form.unit} onChange={v => onChange("unit", v)} options={["mm", "inch", "μm", "Kg/cm2", "bar", "Pa", "Degree", "°C", "Psi"]} />
        </div>

        <div>
          <label className={l}>Calibration Location:</label>
          <ComboSelect value={form.calibLocation} onChange={v => onChange("calibLocation", v)} options={["Permanent Facility", "Site Facility", "Mobile Facility"]} />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Calibration to be done under:</label>
          <ComboSelect value={form.calibUnder} onChange={v => onChange("calibUnder", v)} options={["NABL", "Non NABL", "ILC"]} />
        </div>

        <div className="md:col-span-2 lg:col-span-3">
          <label className={l}>Guage Condition:</label>
          <input value={form.gaugeCondition} onChange={e => onChange("gaugeCondition", e.target.value)} className={f} placeholder="e.g. Visually Ok" />
        </div>

        {/* Method selector */}
        <div className="md:col-span-2 lg:col-span-3">
          <label className={l}>Method:</label>
          <div className="w-72">
            <ComboSelect
              value={form.method}
              onChange={v => {
                onChange("method", v);
                onChange("size", ""); onChange("upperTolerance", ""); onChange("lowerTolerance", "");
                setKValue(""); setGValue(""); setCalcInfo(null);
                onChange("parameters", [
                  { parameter: "Go", basicSize: "", specLimitMax: "", specLimitMin: "", wearLimit: "" },
                  { parameter: "No Go", basicSize: "", specLimitMax: "", specLimitMin: "", wearLimit: "" },
                ]);
              }}
              options={["Tolerance Method", "Grade Method", "Direct Go/No Method", "Comparison Method"]}
            />
          </div>
        </div>

        {renderMethodInputs()}
        {renderParamsTable()}
      </div>

      <div className="px-5 pb-5 pt-3 border-t border-border flex items-center gap-2">
        {editingItemId === null ? (
          <button onClick={onSave}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-xs px-5 py-2 rounded transition-colors shadow-sm">
            Add
          </button>
        ) : (
          <button onClick={onUpdate}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-xs px-5 py-2 rounded transition-colors shadow-sm">
            Update
          </button>
        )}
        <button onClick={onBack}
          className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-xs px-5 py-2 rounded transition-colors shadow-sm">
          Close
        </button>
      </div>
    </div>
  );
}
