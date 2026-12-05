import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import CustomSelect from "../../components/CustomSelect";
import { swalConfirmDelete, swalError, swalToast, swalWarning } from "../../lib/sweetAlert";

interface Gauge {
  id: string;
  sysId: number;
  gaugeName: string;
  isNo: string;
  nonNablNo: string;
  nablNo: string;
  rawDatasheetFrmt: string;
  certCode: string;
  calibrationMethod: string;
  gaugeType: string;
  envConditions: string;
}

const KNOWN_GAUGE_IDS: Record<string, number> = {
  "(ILC) Lever Dial..": 68,
  "(PT) Plunger Dial": 62,
  "2 D Height Guage": 32,
  "Air Gauge Unit": 57,
  "Angle Plate": 1,
  "Bench Centre": 34,
  "BEVEL PROTRACTOR": 58,
  "Bore Gauge": 29,
  "BORE GAUGE (Inch)": 73,
  "BORE GAUGE (MULTI)": 50,
};

function getGaugeSysId(name: string, index: number): number {
  if (KNOWN_GAUGE_IDS[name]) return KNOWN_GAUGE_IDS[name];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) & 0xffffffff;
  }
  return (Math.abs(hash) % 90) + 1;
}

const GAUGE_TYPES = [
  "",
  "Fixe Range Gauge",
  "Fixed Range Gauge",
  "OD Limit Gauge",
  "ID Limit Gauge",
  "Plain Plug Gauge",
  "Snap Gauge",
  "Paddle Plug Gauge",
  "Thread Plug Gauge",
  "Thread Ring Gauge",
  "Plain Ring Gauge",
  "Dial Indicator",
  "Vernier Caliper",
  "Micrometer",
  "Height Gauge",
  "Depth Micrometer",
  "Bore Gauge",
  "Surface Plate",
  "Comparator Stand",
  "Angle Plate",
  "V Block",
  "Master Ring",
  "Digital Dial Gauge",
];

const DEFAULT_ENV = "20°C ± 2°C & Humidity 40 to 60 % Rh.";

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId",             label: "ID" },
  { key: "gaugeName",         label: "NAME" },
  { key: "isNo",              label: "IS STANDARD" },
  { key: "certCode",          label: "GAUGE CODE" },
  { key: "calibrationMethod",  label: "CALIBRATION METHOD" },
  { key: "nablNo",            label: "NABL F NO" },
  { key: "nonNablNo",         label: "NON NABL F NO" },
  { key: "rawDatasheetFrmt",  label: "DS F NO" },
  { key: "gaugeType",         label: "GAUGE TYPE" },
  { key: "envConditions",     label: "ENV.COND." },
];

export default function GaugeInfoPage() {
  const [gauges, setGauges] = useState<Gauge[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Mode: "new" | "edit" | null (default is null: shows [New] button and Data Table)
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [gaugeName, setGaugeName] = useState("");
  const [isNo, setIsNo] = useState("");
  const [nonNablNo, setNonNablNo] = useState("");
  const [nablNo, setNablNo] = useState("");
  const [rawDatasheetFrmt, setRawDatasheetFrmt] = useState("");
  const [certCode, setCertCode] = useState("");
  const [calibrationMethod, setCalibrationMethod] = useState("");
  const [gaugeType, setGaugeType] = useState("");
  const [envConditions, setEnvConditions] = useState("");

  // Controls State
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  // Fetch Gauges
  const fetchGauges = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error: err } = await supabase
        .from("gauges")
        .select("*")
        .order("created_at", { ascending: true });

      if (err) throw err;

      const mapped: Gauge[] = (data || []).map((r: any, idx: number) => ({
        id: r.id,
        sysId: getGaugeSysId(r.gauge_name, idx),
        gaugeName: r.gauge_name || "",
        isNo: r.is_no || "-",
        nonNablNo: r.non_nabl_no || "VMC/F/55, Rev.-00, Rev. Date: --",
        nablNo: r.nabl_no || "VMC/F/55, Rev.-00, Rev. Date: --",
        rawDatasheetFrmt: r.raw_datasheet_frmt || r.datasheet || "-",
        certCode: r.cert_code || r.certificate || "-",
        calibrationMethod: r.calibration_method || r.calibration || "-",
        gaugeType: r.gauge_type || "",
        envConditions: r.env_conditions || DEFAULT_ENV,
      }));

      setGauges(mapped);
    } catch (err: any) {
      console.error("Error loading gauges:", err);
      setErrorMsg(err.message || "Failed to load gauges");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGauges();
  }, []);

  // Open "New Gauge form" (Image 1) - Hides [New] button and displays Blue form
  const handleOpenNewForm = () => {
    setEditingId(null);
    setGaugeName("");
    setIsNo("");
    setNonNablNo("");
    setNablNo("");
    setRawDatasheetFrmt("");
    setCertCode("");
    setCalibrationMethod("");
    setGaugeType("");
    setEnvConditions("");
    setFormMode("new");
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Open "Edit Guage form" (Image 2) - Displays [New] button above Red form
  const handleEdit = (g: Gauge) => {
    setEditingId(g.id);
    setGaugeName(g.gaugeName);
    setIsNo(g.isNo === "-" ? "" : g.isNo);
    setNonNablNo(g.nonNablNo);
    setNablNo(g.nablNo);
    setRawDatasheetFrmt(g.rawDatasheetFrmt === "-" ? "" : g.rawDatasheetFrmt);
    setCertCode(g.certCode === "-" ? "" : g.certCode);
    setCalibrationMethod(g.calibrationMethod === "-" ? "" : g.calibrationMethod);
    setGaugeType(g.gaugeType || "Fixe Range Gauge");
    setEnvConditions(g.envConditions || DEFAULT_ENV);
    setFormMode("edit");

    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Close form - Restores initial view with [New] button and Data Table
  const handleCloseForm = () => {
    setEditingId(null);
    setGaugeName("");
    setIsNo("");
    setNonNablNo("");
    setNablNo("");
    setRawDatasheetFrmt("");
    setCertCode("");
    setCalibrationMethod("");
    setGaugeType("");
    setEnvConditions("");
    setFormMode(null);
  };

  // Save (New) or Update (Edit)
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gaugeName.trim()) {
      swalWarning("Gauge Name Required", "Please enter a valid Gauge / Instrument Name.");
      return;
    }

    const payload = {
      gauge_name: gaugeName.trim(),
      is_no: isNo.trim() || "-",
      non_nabl_no: nonNablNo.trim() || "VMC/F/55, Rev.-00, Rev. Date: --",
      nabl_no: nablNo.trim() || "VMC/F/55, Rev.-00, Rev. Date: --",
      raw_datasheet_frmt: rawDatasheetFrmt.trim() || "-",
      cert_code: certCode.trim() || "-",
      calibration_method: calibrationMethod.trim() || "-",
      gauge_type: gaugeType || "Fixe Range Gauge",
      env_conditions: envConditions.trim() || DEFAULT_ENV,
      datasheet: rawDatasheetFrmt.trim() || "-",
      certificate: certCode.trim() || "-",
      calibration: calibrationMethod.trim() || "-",
    };

    try {
      if (formMode === "edit" && editingId) {
        const { error } = await supabase
          .from("gauges")
          .update(payload)
          .eq("id", editingId);

        if (error) throw error;
        swalToast("Gauge master updated");
        handleCloseForm();
      } else {
        const { error } = await supabase.from("gauges").insert(payload);
        if (error) throw error;
        swalToast("New gauge added");
        handleCloseForm();
      }

      fetchGauges();
    } catch (err: any) {
      swalError("Save Failed", err.message);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await swalConfirmDelete(`Gauge "${name}"`))) return;
    try {
      const { error } = await supabase.from("gauges").delete().eq("id", id);
      if (error) throw error;
      if (editingId === id) handleCloseForm();
      swalToast(`Deleted "${name}"`, "info");
      fetchGauges();
    } catch (err: any) {
      swalError("Delete Failed", err.message);
    }
  };

  // Filtered gauges for table
  const filtered = useMemo(() => {
    return gauges.filter(g => {
      const q = searchQuery.toLowerCase();
      return (
        String(g.sysId).includes(q) ||
        g.gaugeName.toLowerCase().includes(q) ||
        g.isNo.toLowerCase().includes(q) ||
        g.certCode.toLowerCase().includes(q) ||
        g.calibrationMethod.toLowerCase().includes(q) ||
        g.rawDatasheetFrmt.toLowerCase().includes(q) ||
        g.envConditions.toLowerCase().includes(q)
      );
    });
  }, [gauges, searchQuery]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filtered.map(g => ({
      sysId: String(g.sysId),
      gaugeName: g.gaugeName,
      isNo: g.isNo,
      certCode: g.certCode,
      calibrationMethod: g.calibrationMethod,
      nablNo: g.nablNo,
      nonNablNo: g.nonNablNo,
      rawDatasheetFrmt: g.rawDatasheetFrmt,
      gaugeType: g.gaugeType,
      envConditions: g.envConditions,
    }));
  }, [filtered]);

  const inputCls = "w-full border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04]";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-text-muted">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange mb-3" />
        <p className="text-xs">Loading Gauge Master...</p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* Page Header: TABLES / Gauge Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#e85d04] bg-orange-50/50 flex items-center justify-center text-[#e85d04] shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Gauge Master</h1>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* Top [New] Button (Green #e85d04: visible initially & when editing, hidden when creating New) */}
      {formMode !== "new" && (
        <div>
          <button
            onClick={handleOpenNewForm}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded transition-colors shadow-sm inline-flex items-center gap-1.5"
          >
            New
          </button>
        </div>
      )}

      {/* ── CARD 1: FORM (Blue for New, Red for Edit) ── */}
      {formMode !== null && (
        <div
          ref={formRef}
          className={`bg-white rounded-xl border ${
            formMode === "edit" ? "border-red-300" : "border-orange-200"
          } shadow-sm overflow-visible relative z-20 animate-fadeIn`}
        >
          {/* Header Bar */}
          <div
            className={`${
              formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
            } text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl`}
          >
            <span>{formMode === "edit" ? "Edit Guage form" : "New Gauge form"}</span>
          </div>

          <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
            {/* Row 1: Gauge Name & IS Standered No. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Gauge Name :</label>
                <input
                  type="text"
                  required
                  value={gaugeName}
                  onChange={e => setGaugeName(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder=""
                />
              </div>
              <div>
                <label className={labelCls}>IS Standered No.:</label>
                <input
                  type="text"
                  value={isNo}
                  onChange={e => setIsNo(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder=""
                />
              </div>
            </div>

            {/* Row 2: Non NABL & NABL certi. frmt No. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Non NABL certi. frmt No.:</label>
                <input
                  type="text"
                  value={nonNablNo}
                  onChange={e => setNonNablNo(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="VMC/F/55, Rev.-00, Rev. Date: --"
                />
              </div>
              <div>
                <label className={labelCls}>NABL certi. frmt No.:</label>
                <input
                  type="text"
                  value={nablNo}
                  onChange={e => setNablNo(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="VMC/F/55, Rev.-00, Rev. Date: --"
                />
              </div>
            </div>

            {/* Row 3: Raw datasheet frmt No. */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Raw datasheet frmt No.:</label>
                <input
                  type="text"
                  value={rawDatasheetFrmt}
                  onChange={e => setRawDatasheetFrmt(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="VMC/F-45/P-07"
                />
              </div>
              <div></div>
            </div>

            {/* Row 4: Certificate Code & Caliration Method */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Certificate Code:</label>
                <input
                  type="text"
                  value={certCode}
                  onChange={e => setCertCode(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="VMC-LD"
                />
              </div>
              <div>
                <label className={labelCls}>Caliration Method:</label>
                <input
                  type="text"
                  value={calibrationMethod}
                  onChange={e => setCalibrationMethod(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="VMC/P/07"
                />
              </div>
            </div>

            {/* Row 5: Gauge Type & Environmental Conditions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Gauge Type:</label>
                <CustomSelect
                  value={gaugeType}
                  onChange={setGaugeType}
                  options={GAUGE_TYPES.filter(Boolean)}
                  placeholder="Select Gauge Type"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>
              <div>
                <label className={labelCls}>Environmental Conditions:</label>
                <input
                  type="text"
                  value={envConditions}
                  onChange={e => setEnvConditions(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none ${
                    formMode === "edit"
                      ? "border-gray-300 focus:border-[#d9534f]"
                      : "border-gray-300 focus:border-[#e85d04]"
                  }`}
                  placeholder="temperature"
                />
              </div>
            </div>

            {/* Buttons Section */}
            <div className="pt-2 flex items-center gap-2">
              {formMode === "edit" ? (
                <>
                  <button
                    type="submit"
                    className="px-5 py-1.5 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition-colors"
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseForm}
                    className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="submit"
                    className="px-5 py-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded shadow-sm transition-colors"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseForm}
                    className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}

      {/* ── CARD 2: DATA TABLE (Blue Header #e85d04) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
          <span>Data Table</span>
        </div>

        {/* Controls Bar */}
        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Show</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-gray-300 rounded px-2 py-1 bg-white text-text-primary text-xs"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-text-secondary">entries</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <ExportToolbar
              data={exportData}
              columns={EXPORT_COLS}
              filename="gauge-master"
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">search:</span>
              <input
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
                placeholder=""
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1100px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="py-2.5 px-3 border border-border w-14 text-center">ID</th>
                <th className="py-2.5 px-3 border border-border w-48">NAME</th>
                <th className="py-2.5 px-3 border border-border w-36">IS STANDARD</th>
                <th className="py-2.5 px-3 border border-border w-32">GAUGE CODE</th>
                <th className="py-2.5 px-3 border border-border w-36">CALIBRATION METHOD</th>
                <th className="py-2.5 px-3 border border-border w-44">NABL F NO</th>
                <th className="py-2.5 px-3 border border-border w-44">NON NABL F NO</th>
                <th className="py-2.5 px-3 border border-border w-32">DS F NO</th>
                <th className="py-2.5 px-3 border border-border w-28">GAUGE TYPE</th>
                <th className="py-2.5 px-3 border border-border">ENV.COND.</th>
                <th className="py-2.5 px-3 border border-border text-center w-28">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-4 py-10 text-center text-text-muted">
                    No gauge records found.
                  </td>
                </tr>
              ) : (
                paginated.map(g => (
                  <tr
                    key={g.id}
                    className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${
                      editingId === g.id && formMode === "edit" ? "bg-red-50/40" : ""
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-gray-800 border-r border-border text-center">
                      {g.sysId}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-text-primary border-r border-border">
                      {g.gaugeName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {g.isNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {g.certCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {g.calibrationMethod}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border text-[10.5px] leading-tight">
                      {g.nablNo}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border text-[10.5px] leading-tight">
                      {g.nonNablNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {g.rawDatasheetFrmt}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border">
                      {g.gaugeType}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border leading-tight text-[11px]">
                      {g.envConditions}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleEdit(g)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-2xs"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(g.id, g.gaugeName)}
                          className="bg-[#d9534f] hover:bg-red-700 text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-2xs"
                          title="Delete Gauge"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
          <div>
            Showing{" "}
            {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filtered.length)} of{" "}
            {filtered.length.toLocaleString()} entries
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              First
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Previous
            </button>

            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(pg => (
              <button
                key={pg}
                onClick={() => setCurrentPage(pg)}
                className={`px-3 py-1 border rounded transition-colors ${
                  currentPage === pg
                    ? "bg-[#e85d04] text-white border-[#e85d04] font-semibold"
                    : "border-border hover:bg-surface-muted text-text-secondary"
                }`}
              >
                {pg}
              </button>
            ))}

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || totalPages === 0}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Next
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage >= totalPages || totalPages === 0}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Last
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
