import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import ComboSelect from "../../components/ComboSelect";
import { InwardItem, InwardParameter } from "./types";
import { calcPlugGauge, calcSnapGauge, fmt4, CalcResult, GaugeUnit } from "./toleranceCalc";
import { DbThreadSpec, DbTaperReading, DbDialTable } from "../../lib/supabase";
import {
  ALL_GAUGE_TYPE_OPTIONS,
  BENCH_CENTRE_DEFAULT_PARAMS,
  resolveGaugeTemplateCode,
  SPLINE_DEFAULT_PARAMS,
  TEMPLATE_META,
  VBLOCK_DEFAULT_PARAMS,
} from "../../lib/gaugeTypeConfig";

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

export default function InwardItemForm({
  form, editingItemId, gaugeNames, readingMastersMap,
  threadSpecs = [], taperReadings = [], dialTables = [], gaugeTypeByName = {},
  onChange, onSave, onUpdate, onBack,
}: Props) {
  const [calcInfo, setCalcInfo] = useState<CalcResult | null>(null);
  const [kValue, setKValue] = useState("");
  const [gValue, setGValue] = useState("");
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [leastCount, setLeastCount] = useState("");
  const [lcUnit, setLcUnit] = useState("min");
  const [selectedStdSpec, setSelectedStdSpec] = useState("");
  const [selectedDialTbl, setSelectedDialTbl] = useState("");

  // Surface Plate (#gy11) state
  const [spMaterial, setSpMaterial] = useState<"Granite" | "Cast Iron">("Granite");
  const [spLength, setSpLength] = useState("1000");
  const [spWidth, setSpWidth] = useState("630");
  const [spBlock, setSpBlock] = useState("100");
  const [spMethod, setSpMethod] = useState<"0" | "1" | "2">("2");

  // Multi-size OD (#gy5) & Slip Box (#gy15) state
  const [multiSizes, setMultiSizes] = useState<string[]>(["1.005"]);
  const [boxSpecPrefix, setBoxSpecPrefix] = useState("");

  // Plain Taper Plug (#gy54) state
  const [taperAngleDms, setTaperAngleDms] = useState("");
  const [taperLen1, setTaperLen1] = useState("");
  const [taperLen2, setTaperLen2] = useState("");

  const templateCode = useMemo(
    () => resolveGaugeTemplateCode(form.gaugeType, form.gaugeName),
    [form.gaugeType, form.gaugeName]
  );
  const tplMeta = TEMPLATE_META[templateCode];
  const inwardMode = tplMeta.inwardMode;

  const isSnap = inwardMode === "id_limit" || inwardMode === "thread_ring";
  const isGoNoGo =
    inwardMode === "od_limit" ||
    inwardMode === "id_limit" ||
    inwardMode === "thread_plug" ||
    inwardMode === "thread_ring" ||
    inwardMode === "taper_plug_plain";

  // Sync preset parameter rows when switching to fixed geometric / specialized modes during new entry
  useEffect(() => {
    if (editingItemId !== null) return;
    if (inwardMode === "involute_spline") {
      onChange(
        "parameters",
        SPLINE_DEFAULT_PARAMS.map(p => ({
          parameter: p.parameter,
          basicSize: p.basicSize,
          specLimitMax: "",
          specLimitMin: "",
          wearLimit: "",
        }))
      );
    } else if (templateCode === 8) {
      onChange(
        "parameters",
        VBLOCK_DEFAULT_PARAMS.map(name => ({
          parameter: name,
          basicSize: form.size || "",
          specLimitMax: "",
          specLimitMin: "",
          wearLimit: "",
        }))
      );
    } else if (templateCode === 9) {
      onChange(
        "parameters",
        BENCH_CENTRE_DEFAULT_PARAMS.map(name => ({
          parameter: name,
          basicSize: form.size || "",
          specLimitMax: "",
          specLimitMin: "",
          wearLimit: "",
        }))
      );
    } else if (templateCode === 16) {
      onChange("parameters", [
        { parameter: "Working Flatness of Base", basicSize: form.size || "0", specLimitMax: "", specLimitMin: "", wearLimit: "" },
      ]);
    }
  }, [templateCode, inwardMode, editingItemId]);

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
  const l = "block text-xs font-semibold text-gray-800 mb-1";
  const inp = "w-full border border-gray-300 rounded px-2 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange bg-white";

  // ── Auto-calculate: Tolerance Method (Plug / Snap / Plain Taper Plug) ───
  useEffect(() => {
    if (!isGoNoGo) return;
    if (form.method !== "Tolerance Method") return;
    if (inwardMode === "thread_plug" || inwardMode === "thread_ring") return;
    const D = parseFloat(form.size);
    const UT = parseFloat(form.upperTolerance);
    const LT = parseFloat(form.lowerTolerance);
    if (isNaN(D) || isNaN(UT) || isNaN(LT)) return;

    const unit: GaugeUnit = form.unit === "inch" ? "inch" : "mm";
    const result = isSnap ? calcSnapGauge(D, UT, LT, unit) : calcPlugGauge(D, UT, LT, unit);
    setCalcInfo(result);
    applyResult(result, taperAngleDms, taperLen1, taperLen2);
    const utFmt = (UT >= 0 ? "+" : "") + UT.toFixed(4);
    const ltFmt = LT.toFixed(4);
    if (inwardMode === "taper_plug_plain") {
      onChange("specification", `${D.toFixed(4)} (${utFmt}/${ltFmt}) ${unit}${taperAngleDms ? ` | Taper: ${taperAngleDms}` : ""}`);
    } else {
      onChange("specification", `${D.toFixed(4)} (${utFmt}/${ltFmt}) ${unit}.`);
    }
  }, [form.method, isGoNoGo, isSnap, inwardMode, form.size, form.upperTolerance, form.lowerTolerance, form.unit, taperAngleDms, taperLen1, taperLen2]);

  // ── Auto-calculate: Grade Method (K and G entered directly) ───────────────
  useEffect(() => {
    if (!isGoNoGo) return;
    if (form.method !== "Grade Method") return;
    const K = parseFloat(kValue);
    const G = parseFloat(gValue);
    if (isNaN(K) || isNaN(G)) return;
    const D = (K + G) / 2;
    const UT = G - D;
    const LT = K - D;
    const unit: GaugeUnit = form.unit === "inch" ? "inch" : "mm";
    const result = isSnap ? calcSnapGauge(D, UT, LT, unit) : calcPlugGauge(D, UT, LT, unit);
    setCalcInfo(result);
    applyResult(result, taperAngleDms, taperLen1, taperLen2);
  }, [form.method, isGoNoGo, isSnap, kValue, gValue, form.unit]);

  function applyResult(result: CalcResult, angle = "", len1 = "", len2 = "") {
    const base: InwardParameter[] = [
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
    if (inwardMode === "taper_plug_plain") {
      base.push(
        { parameter: "Taper Angle", basicSize: angle, specLimitMax: "", specLimitMin: "", wearLimit: "" },
        { parameter: "Gauge Length 1", basicSize: len1, specLimitMax: "", specLimitMin: "", wearLimit: "" },
        { parameter: "Gauge Length 2", basicSize: len2, specLimitMax: "", specLimitMin: "", wearLimit: "" }
      );
    }
    onChange("parameters", base);
  }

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

  const updateRangeSpec = (rf: string, rt: string, lc: string, unitOverride?: string) => {
    setRangeFrom(rf);
    setRangeTo(rt);
    setLeastCount(lc);
    const u = unitOverride || form.unit || "mm";
    const parts: string[] = [];
    if (rf || rt) parts.push(`${rf || "0"} - ${rt || "0"} ${u}`);
    if (lc) parts.push(`LC ${lc}${unitOverride ? ` ${unitOverride}` : ""}`);
    if (selectedDialTbl) parts.push(`Table: ${selectedDialTbl}`);
    if (parts.length > 0) onChange("specification", parts.join(" | "));
  };

  const syncSurfacePlateSpec = (
    mat: "Granite" | "Cast Iron",
    L: string,
    W: string,
    B: string,
    m: "0" | "1" | "2",
    lc: string
  ) => {
    setSpMaterial(mat);
    setSpLength(L);
    setSpWidth(W);
    setSpBlock(B);
    setSpMethod(m);
    setLeastCount(lc);
    const methodLbl = m === "0" ? "Division" : m === "1" ? "µm/block size" : "µm/mtr";
    onChange("specification", `${mat} | ${L || 1000} x ${W || 630} mm | Block: ${B || 100} mm | Method: ${methodLbl} | LC: ${lc || "0.001"}`);
    onChange("parameters", [
      { parameter: "Material", basicSize: mat, specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Length (mm)", basicSize: L || "1000", specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Width (mm)", basicSize: W || "630", specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Block Size (mm)", basicSize: B || "100", specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Surface Method", basicSize: m, specLimitMax: "", specLimitMin: "", wearLimit: "" },
      { parameter: "Least Count", basicSize: lc || "0.001", specLimitMax: "", specLimitMin: "", wearLimit: "" },
    ]);
  };

  const syncMultiSizes = (list: string[], prefix = boxSpecPrefix) => {
    setMultiSizes(list);
    setBoxSpecPrefix(prefix);
    const clean = list.map(s => s.trim()).filter(Boolean);
    const specTxt = prefix ? `${prefix} | Sizes: ${clean.join(", ")}` : `Sizes: ${clean.join(", ")}`;
    onChange("specification", specTxt);
    onChange(
      "parameters",
      clean.map((val, idx) => ({
        parameter: inwardMode === "slip_box" ? `Slip ${idx + 1}` : `Nominal ${idx + 1}`,
        basicSize: val,
        specLimitMax: "",
        specLimitMin: "",
        wearLimit: "",
      }))
    );
  };

  const updateParam = (idx: number, key: keyof InwardParameter, val: string) => {
    const updated = form.parameters.map((p, i) => i === idx ? { ...p, [key]: val } : p);
    onChange("parameters", updated);
  };

  const isAutoCalc = (form.method === "Tolerance Method" || form.method === "Grade Method") && isGoNoGo;

  const renderCalcInfoBar = () => {
    if (!calcInfo) return null;
    const isSnapKind = calcInfo.kind === "snap";
    return (
      <div className="flex flex-wrap gap-4 text-xs text-text-secondary bg-orange-50 border border-orange-200 rounded-lg px-4 py-2.5">
        <span>K = <strong className="text-text-primary">{fmt4(calcInfo.K)}</strong></span>
        <span>G = <strong className="text-text-primary">{fmt4(calcInfo.G)}</strong></span>
        <span>T = <strong className="text-text-primary">{calcInfo.T_um} μm</strong></span>
        <span>Grade = <strong className="text-brand-orange">{calcInfo.grade}</strong></span>
        {isSnapKind ? (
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
        {(calcInfo.at_um ?? 0) > 0 && <span>@ = {calcInfo.at_um} μm</span>}
        <span className="ml-auto text-[10px] text-text-muted font-medium uppercase tracking-wide">
          {isSnapKind ? "Outside / Shaft (Table 3)" : "Inside / Hole (Table 2)"}
        </span>
      </div>
    );
  };

  const renderSubformInputs = () => {
    if (inwardMode === "thread_plug" || inwardMode === "thread_ring") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {threadSpecs.length > 0 && (
              <div>
                <label className={l}>Thread Standard Specification (Auto-fill Go/No-Go Pitch Limits)</label>
                <ComboSelect
                  value={selectedStdSpec}
                  onChange={handleThreadSpecSelect}
                  options={["", ...threadSpecs.map(t => t.designation)]}
                  placeholder="Select thread designation..."
                />
              </div>
            )}
            <div>
              <label className={l}>Specification Text</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. M12 x 1.75 6H" />
            </div>
          </div>
        </div>
      );
    }

    if (inwardMode === "taper_thread") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {taperReadings.length > 0 && (
              <div>
                <label className={l}>Taper Thread Standard Specification (#gy51)</label>
                <ComboSelect
                  value={selectedStdSpec}
                  onChange={handleTaperSpecSelect}
                  options={["", ...taperReadings.map(t => t.designation)]}
                  placeholder="Select taper designation..."
                />
              </div>
            )}
            <div>
              <label className={l}>Specification Text</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. 1/2 NPT (Small End / Gauge Plane)" />
            </div>
          </div>
        </div>
      );
    }

    if (inwardMode === "surface_plate") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-orange-50/60 border border-orange-200 rounded-lg px-4 py-3">
          <div className="text-xs font-bold text-orange-800 uppercase tracking-wide">
            Surface Plate Configuration (#gy11)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <div>
              <label className={l}>Material</label>
              <select value={spMaterial} onChange={e => syncSurfacePlateSpec(e.target.value as any, spLength, spWidth, spBlock, spMethod, leastCount)} className={f}>
                <option value="Granite">Granite</option>
                <option value="Cast Iron">Cast Iron</option>
              </select>
            </div>
            <div>
              <label className={l}>Length (mm)</label>
              <input value={spLength} onChange={e => syncSurfacePlateSpec(spMaterial, e.target.value, spWidth, spBlock, spMethod, leastCount)} className={f} placeholder="1000" />
            </div>
            <div>
              <label className={l}>Width (mm)</label>
              <input value={spWidth} onChange={e => syncSurfacePlateSpec(spMaterial, spLength, e.target.value, spBlock, spMethod, leastCount)} className={f} placeholder="630" />
            </div>
            <div>
              <label className={l}>Block Size (mm)</label>
              <input value={spBlock} onChange={e => syncSurfacePlateSpec(spMaterial, spLength, spWidth, e.target.value, spMethod, leastCount)} className={f} placeholder="100" />
            </div>
            <div>
              <label className={l}>Method</label>
              <select value={spMethod} onChange={e => syncSurfacePlateSpec(spMaterial, spLength, spWidth, spBlock, e.target.value as any, leastCount)} className={f}>
                <option value="0">0: Division</option>
                <option value="1">1: µm/block</option>
                <option value="2">2: µm/mtr</option>
              </select>
            </div>
            <div>
              <label className={l}>Least Count</label>
              <input value={leastCount} onChange={e => syncSurfacePlateSpec(spMaterial, spLength, spWidth, spBlock, spMethod, e.target.value)} className={f} placeholder="0.001" />
            </div>
          </div>
          <div>
            <label className={l}>Specification Summary</label>
            <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} />
          </div>
        </div>
      );
    }

    if (inwardMode === "involute_spline") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="text-xs font-bold text-gray-800 uppercase tracking-wide">
            Involute Spline Specification (#gy13)
          </div>
          <div>
            <label className={l}>Spline Designation (spfn13)</label>
            <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. 24 Teeth x 2.0 Mod Involute Spline" />
          </div>
        </div>
      );
    }

    if (inwardMode === "multi_size_od" || inwardMode === "slip_box") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-800 uppercase tracking-wide">
              {inwardMode === "slip_box" ? "Slip / Pin / Wire Box Set Sizes (#gy15)" : "Multi-Dimension Basic Sizes (#gy5)"}
            </span>
            <button
              type="button"
              onClick={() => syncMultiSizes([...multiSizes, ""])}
              className="text-xs bg-brand-orange text-white px-2.5 py-1 rounded font-semibold flex items-center gap-1"
            >
              <Plus className="w-3 h-3" /> Add Size
            </button>
          </div>
          {inwardMode === "slip_box" && (
            <div>
              <label className={l}>Box Specification / Grade</label>
              <input value={boxSpecPrefix} onChange={e => syncMultiSizes(multiSizes, e.target.value)} className={f} placeholder="e.g. M83 Slip Gauge Box Grade 0" />
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
            {multiSizes.map((sz, i) => (
              <div key={i} className="flex items-center gap-1">
                <input
                  value={sz}
                  onChange={e => {
                    const next = [...multiSizes];
                    next[i] = e.target.value;
                    syncMultiSizes(next);
                  }}
                  className={inp}
                  placeholder={`Size ${i + 1}`}
                />
                {multiSizes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => syncMultiSizes(multiSizes.filter((_, idx) => idx !== i))}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                    title="Remove size"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div>
            <label className={l}>Specification Summary</label>
            <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} />
          </div>
        </div>
      );
    }

    if (inwardMode === "single_spec") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3 bg-surface-muted rounded-lg px-4 py-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={l}>Basic Size / Range ({form.unit || "mm"})</label>
              <input
                value={form.size}
                onChange={e => {
                  onChange("size", e.target.value);
                  onChange("specification", e.target.value ? `${e.target.value} ${form.unit || "mm"}` : "");
                }}
                className={f}
                placeholder="e.g. 50.000 or 100x100x100"
              />
            </div>
            <div>
              <label className={l}>Specification</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="Full gauge specification..." />
            </div>
          </div>
        </div>
      );
    }

    if (
      inwardMode === "range_lc" ||
      inwardMode === "dial_plunger" ||
      inwardMode === "dial_lever" ||
      inwardMode === "angle_range"
    ) {
      const dialNames = dialTables
        .filter(d => {
          const dt = (d.gauge_type || "").toLowerCase();
          if (inwardMode === "dial_lever") return !dt || dt.includes("lever");
          if (inwardMode === "dial_plunger") return !dt || dt.includes("plunger");
          return true;
        })
        .map(d => {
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
              <input value={rangeTo} onChange={e => updateRangeSpec(rangeFrom, e.target.value, leastCount)} className={f} placeholder={inwardMode === "angle_range" ? "e.g. 360" : "e.g. 150"} />
            </div>
            <div>
              <label className={l}>Least Count {inwardMode === "angle_range" ? `(${lcUnit})` : ""}</label>
              <div className="flex gap-1.5">
                <input value={leastCount} onChange={e => updateRangeSpec(rangeFrom, rangeTo, e.target.value, inwardMode === "angle_range" ? lcUnit : undefined)} className={f} placeholder="e.g. 0.01" />
                {inwardMode === "angle_range" && (
                  <select value={lcUnit} onChange={e => { setLcUnit(e.target.value); updateRangeSpec(rangeFrom, rangeTo, leastCount, e.target.value); }} className="border border-gray-300 rounded px-2 text-xs bg-white">
                    <option value="min">min</option>
                    <option value="Deg">Deg</option>
                  </select>
                )}
              </div>
            </div>
            <div>
              <label className={l}>Specification Summary</label>
              <input value={form.specification} onChange={e => onChange("specification", e.target.value)} className={f} placeholder="e.g. 0 - 150 mm, LC 0.01" />
            </div>
          </div>
          {(inwardMode === "dial_plunger" || inwardMode === "dial_lever") && dialNames.length > 0 && (
            <div className="w-80">
              <label className={l}>Dial Table Preset (tbl{templateCode})</label>
              <ComboSelect
                value={selectedDialTbl}
                onChange={v => {
                  setSelectedDialTbl(v);
                  if (v) {
                    const base = form.specification.split("| Table:")[0].trim();
                    onChange("specification", base ? `${base} | Table: ${v}` : `Table: ${v}`);
                  }
                }}
                options={["", ...dialNames]}
                placeholder="Select dial table preset..."
              />
            </div>
          )}
        </div>
      );
    }

    const extraTaperBlock = inwardMode === "taper_plug_plain" ? (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-orange-50/70 border border-orange-200 rounded-lg px-4 py-2.5 mb-1">
        <div>
          <label className={l}>Taper (Deg. Min. Sec.)</label>
          <input value={taperAngleDms} onChange={e => setTaperAngleDms(e.target.value)} className={f} placeholder="e.g. 1:10 / 2° 51' 51&quot;" />
        </div>
        <div>
          <label className={l}>Total Gauge Length 1 (mm)</label>
          <input value={taperLen1} onChange={e => setTaperLen1(e.target.value)} className={f} placeholder="e.g. 38.00" />
        </div>
        <div>
          <label className={l}>Total Gauge Length 2 (mm)</label>
          <input value={taperLen2} onChange={e => setTaperLen2(e.target.value)} className={f} placeholder="e.g. 42.00" />
        </div>
      </div>
    ) : null;

    if (form.method === "Tolerance Method") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3">
          {extraTaperBlock}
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
            {isSnap
              ? "Table 3 (Outside/Shaft): Go = (G−Z1) ± H1/2 · No-Go = K ± H1/2 · Wear = G+Y1"
              : "Table 2 (Inside/Hole): Go = (K+Z) ± H/2 · No-Go = G ± H/2 · Wear = K−Y"}
          </p>
        </div>
      );
    }

    if (form.method === "Grade Method") {
      return (
        <div className="md:col-span-2 lg:col-span-3 flex flex-col gap-3">
          {extraTaperBlock}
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
        </div>
      );
    }

    if (extraTaperBlock) {
      return <div className="md:col-span-2 lg:col-span-3">{extraTaperBlock}</div>;
    }

    return null;
  };

  const showParamsTable =
    isGoNoGo ||
    inwardMode === "taper_thread" ||
    inwardMode === "involute_spline" ||
    inwardMode === "multi_size_od" ||
    inwardMode === "slip_box" ||
    inwardMode === "single_spec";

  const renderParamsTable = () => {
    if (!showParamsTable) return null;
    return (
      <div className="md:col-span-2 lg:col-span-3">
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="bg-gray-800 text-white">
              <tr>
                {["Parameter (" + (form.unit || "mm") + ")", "Basic Size", "Spec. Limit Max", "Spec. Limit Min", "Wear Limit"].map(h => (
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
  };

  return (
    <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
      <div className="bg-[#e85d04] text-white px-4 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span>Guage Inward Form</span>
          <span className="text-[10px] bg-black/20 px-2 py-0.5 rounded font-semibold">
            {tplMeta.label}
          </span>
        </div>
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
              if (mappedType) {
                onChange("gaugeType", mappedType);
                const resolved = TEMPLATE_META[resolveGaugeTemplateCode(mappedType, v)];
                if (resolved.defaultUnit) onChange("unit", resolved.defaultUnit);
              }
            }}
            options={gaugeNames}
            placeholder="Select or type gauge name..."
          />
        </div>
        <div>
          <label className={l}>Class:</label>
          <ComboSelect value={form.class} onChange={v => onChange("class", v)} options={["No Type", "Class A", "Class B", "Class C", "Class X", "Digital", "Vernier", "Dial"]} />
        </div>
        <div>
          <label className={l}>Gauge Type:</label>
          <ComboSelect value={form.gaugeType} onChange={v => onChange("gaugeType", v)} options={ALL_GAUGE_TYPE_OPTIONS} />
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
            <p className={`text-[11px] mt-1 font-medium ${getFreqWarning().type === "warn" ? "text-amber-700" : "text-red-600"}`}>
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

        {isGoNoGo && (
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
        )}

        {renderSubformInputs()}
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
