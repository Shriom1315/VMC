import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import { Table as TableIcon, Search, AlertCircle, CheckCircle2, Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import { swalConfirmDelete, swalToast } from "../../lib/sweetAlert";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface TaperReadingRecord {
  id: string;
  sysId: number;
  type1: string; // Plug / Ring
  type2: string; // GUAGE PLANE / SMALL END
  stdSpeci: string;
  pitchDiaMax: string;
  pitchDiaMin: string;
  maxStep: string;
  basicStep: string;
  minStep: string;
  totalLength: string;
  created_at?: string;
}

const TYPE1_OPTIONS = ["Plug", "Ring"];
const TYPE2_OPTIONS = ["Guage Plane", "Small End"];

const KNOWN_TAPER_SYS_IDS: Record<string, number> = {
  "1 11 BSPT (B)_Plug_GUAGE PLANE": 74,
  "1 ½\"- 11 ½ NPT L1_Plug_GUAGE PLANE": 53,
  "1 ½\"- 11 ½ NPT L1_Plug_SMALL END": 54,
  "1\" NPT L1 (S/L)_Plug_GUAGE PLANE": 42,
  "1\" - 11 BSPT SYS B_Plug_GUAGE PLANE": 59,
  "1\" - 11.1/2 NPT L1_Plug_SMALL END": 55,
  "1\" S2 L1_Plug_SMALL END": 50,
  "1\" S2 L3_Plug_SMALL END": 49,
  "1 - 11.5 NPT L3_Plug_SMALL END": 92,
  "1-1/4 11 BSPT SYS B_Plug_GUAGE PLANE": 60,
};

function getTaperSysId(speci: string, t1: string, t2: string, idx: number): number {
  const key = `${speci}_${t1}_${t2}`;
  if (KNOWN_TAPER_SYS_IDS[key]) return KNOWN_TAPER_SYS_IDS[key];
  return 40 + idx;
}

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "stdSpeci", label: "STD.SPECI" },
  { key: "pitchDiaMax", label: "PITCH DIA MAX" },
  { key: "pitchDiaMin", label: "PITCH DIA MIN" },
  { key: "maxStep", label: "MAX STEP" },
  { key: "basicStep", label: "BASIC STEP" },
  { key: "minStep", label: "MIN STEP" },
  { key: "totalLength", label: "TOTAL LENGTH" },
  { key: "type1", label: "TYPE" },
  { key: "type2", label: "TYPE" },
];

// Consistent UI tokens matching Inward page
const inputCls = (isEdit: boolean) =>
  `w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 ${
    isEdit ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
  } transition-colors shadow-2xs`;

const tableInputCls = (isEdit: boolean) =>
  `w-full bg-white border border-gray-300 rounded-lg px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 ${
    isEdit ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
  } transition-colors shadow-2xs font-mono text-center`;

const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

export default function TaperThreadPage() {
  const [records, setRecords] = useState<TaperReadingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form Mode: null (initial) | "new" (Image 1) | "edit" (Image 4)
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [type1, setType1] = useState<string>("Plug");
  const [type2, setType2] = useState<string>("Guage Plane");
  const [stdSpeci, setStdSpeci] = useState<string>("");
  const [pitchDiaMax, setPitchDiaMax] = useState<string>("");
  const [pitchDiaMin, setPitchDiaMin] = useState<string>("");
  const [maxStep, setMaxStep] = useState<string>("");
  const [basicStep, setBasicStep] = useState<string>("");
  const [minStep, setMinStep] = useState<string>("");
  const [totalLength, setTotalLength] = useState<string>("");

  // Table controls
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  // ── Fetch Records ────────────────────────────────────────────────────────────
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const { data, error: err } = await supabase
        .from("taper_readings")
        .select("*")
        .order("created_at", { ascending: true });

      if (err) throw err;

      const mapped: TaperReadingRecord[] = (data || []).map((r: any, idx: number) => {
        const t1 = r.gauge_type || "Plug";
        const t2 = (r.taper_ratio || "GUAGE PLANE").toUpperCase();
        const sysId = getTaperSysId(r.designation || "", t1, t2, idx);

        return {
          id: r.id,
          sysId,
          type1: t1,
          type2: t2,
          stdSpeci: r.designation || "-",
          pitchDiaMax: String(r.pitch_dia_max ?? r.small_end_dia ?? ""),
          pitchDiaMin: String(r.pitch_dia_min ?? r.large_end_dia ?? ""),
          maxStep: String(r.max_step ?? r.gauge_length ?? ""),
          basicStep: String(r.basic_step ?? r.standoff ?? ""),
          minStep: String(r.min_step ?? r.is_std ?? ""),
          totalLength: String(r.total_length ?? r.remark ?? ""),
          created_at: r.created_at,
        };
      });

      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading taper readings:", err);
      showNotification("error", err.message || "Failed to load reading records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // ── Form helpers ─────────────────────────────────────────────────────────────
  const resetForm = () => {
    setType1("Plug");
    setType2("Guage Plane");
    setStdSpeci("");
    setPitchDiaMax("");
    setPitchDiaMin("");
    setMaxStep("");
    setBasicStep("");
    setMinStep("");
    setTotalLength("");
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    setFormMode("new");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const handleEditClick = (rec: TaperReadingRecord) => {
    setEditingId(rec.id);
    setType1(rec.type1);
    setType2(rec.type2 === "GUAGE PLANE" ? "Guage Plane" : "Small End");
    setStdSpeci(rec.stdSpeci);
    setPitchDiaMax(rec.pitchDiaMax);
    setPitchDiaMin(rec.pitchDiaMin);
    setMaxStep(rec.maxStep);
    setBasicStep(rec.basicStep);
    setMinStep(rec.minStep);
    setTotalLength(rec.totalLength);
    setFormMode("edit");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // ── Save New ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    try {
      const basePayload = {
        gauge_type: type1,
        taper_ratio: type2.toUpperCase(),
        designation: stdSpeci.trim() || "-",
        small_end_dia: pitchDiaMax.trim(),
        large_end_dia: pitchDiaMin.trim(),
        gauge_length: maxStep.trim(),
        standoff: basicStep.trim(),
        is_std: minStep.trim(),
        remark: totalLength.trim(),
      };
      const extPayload = {
        ...basePayload,
        pitch_dia_max: parseFloat(pitchDiaMax) || null,
        pitch_dia_min: parseFloat(pitchDiaMin) || null,
        max_step: parseFloat(maxStep) || null,
        basic_step: parseFloat(basicStep) || null,
        min_step: parseFloat(minStep) || null,
        total_length: parseFloat(totalLength) || null,
      };

      let { error } = await supabase.from("taper_readings").insert([extPayload]);
      if (error) {
        ({ error } = await supabase.from("taper_readings").insert([basePayload]));
      }
      if (error) throw error;

      showNotification("success", "Reading master record saved successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error saving taper reading:", err);
      showNotification("error", err.message || "Failed to save reading record.");
    }
  };

  // ── Update Existing ──────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!editingId) return;

    try {
      const basePayload = {
        gauge_type: type1,
        taper_ratio: type2.toUpperCase(),
        designation: stdSpeci.trim() || "-",
        small_end_dia: pitchDiaMax.trim(),
        large_end_dia: pitchDiaMin.trim(),
        gauge_length: maxStep.trim(),
        standoff: basicStep.trim(),
        is_std: minStep.trim(),
        remark: totalLength.trim(),
      };
      const extPayload = {
        ...basePayload,
        pitch_dia_max: parseFloat(pitchDiaMax) || null,
        pitch_dia_min: parseFloat(pitchDiaMin) || null,
        max_step: parseFloat(maxStep) || null,
        basic_step: parseFloat(basicStep) || null,
        min_step: parseFloat(minStep) || null,
        total_length: parseFloat(totalLength) || null,
      };

      let { error } = await supabase.from("taper_readings").update(extPayload).eq("id", editingId);
      if (error) {
        ({ error } = await supabase.from("taper_readings").update(basePayload).eq("id", editingId));
      }
      if (error) throw error;

      showNotification("success", "Reading master record updated successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error updating taper reading:", err);
      showNotification("error", err.message || "Failed to update reading record.");
    }
  };

  const handleDelete = async (rec: TaperReadingRecord) => {
    if (!(await swalConfirmDelete(`Taper reading "${rec.stdSpeci}"`))) return;
    try {
      const { error } = await supabase.from("taper_readings").delete().eq("id", rec.id);
      if (error) throw error;
      swalToast(`Taper reading "${rec.stdSpeci}" deleted`, "info");
      showNotification("success", `Taper reading "${rec.stdSpeci}" deleted.`);
      if (editingId === rec.id) { resetForm(); setFormMode(null); }
      fetchRecords();
    } catch (err: any) {
      showNotification("error", err.message || "Failed to delete reading record.");
    }
  };

  // ── Filter & Pagination ──────────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(
      r =>
        r.stdSpeci.toLowerCase().includes(q) ||
        r.type1.toLowerCase().includes(q) ||
        r.type2.toLowerCase().includes(q) ||
        String(r.sysId).includes(q) ||
        r.pitchDiaMax.includes(q) ||
        r.pitchDiaMin.includes(q)
    );
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-5"
    >
      {/* Toast Notification */}
      {notification && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm transition-all ${
            notification.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{notification.text}</span>
        </div>
      )}

      {/* ── Page Header (Matching Inward Page Header style) ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-xs">
            <TableIcon size={22} />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
              TABLES
            </span>
            <h1 className="text-xl font-bold text-text-primary tracking-tight">
              Reading Master Table
            </h1>
          </div>
        </div>

        {/* Top "New" Button (Visible in initial view AND edit view, hidden in new form mode) */}
        {formMode !== "new" && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Plus size={15} />
            New
          </button>
        )}
      </div>

      {/* ── Form Card (New: #e85d04 | Edit: #d9534f) ── */}
      {formMode && (
        <div
          ref={formRef}
          className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20 animate-fadeIn"
        >
          {/* Header Banner */}
          <div
            className={`px-5 py-3 text-white font-bold text-xs uppercase flex items-center justify-between tracking-wide rounded-t-xl ${
              formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
            }`}
          >
            <span>{formMode === "edit" ? "Edit Data form" : "New Data form"}</span>
            <button
              onClick={() => {
                resetForm();
                setFormMode(null);
              }}
              className="text-[11px] bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded text-white font-medium flex items-center gap-1 transition-colors cursor-pointer"
            >
              <X size={13} />
              <span>Cancel</span>
            </button>
          </div>

          {/* Form Body */}
          <div className="p-6 space-y-5 bg-white text-xs">
            {/* Top row: Type (2 dropdowns) & Standard Specification */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Type:</label>
                <div className="grid grid-cols-2 gap-3">
                  <CustomSelect
                    value={type1}
                    onChange={setType1}
                    options={TYPE1_OPTIONS}
                    placeholder="Select Type"
                    accentColor={formMode === "edit" ? "red" : "orange"}
                  />
                  <CustomSelect
                    value={type2}
                    onChange={setType2}
                    options={TYPE2_OPTIONS}
                    placeholder="Select Subtype"
                    accentColor={formMode === "edit" ? "red" : "orange"}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Standard Specification:</label>
                <input
                  type="text"
                  value={stdSpeci}
                  onChange={e => setStdSpeci(e.target.value)}
                  placeholder="e.g. 1 11 BSPT (B)"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Parameter Matrix Table (Matching CalSoft layout) */}
            <div className="border border-gray-300 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 border-r border-border w-48 uppercase tracking-wider text-center">
                      PARAMETER (MM)
                    </th>
                    <th className="px-4 py-2.5 border-r border-border uppercase tracking-wider text-center">
                      SPECIFIED LIMIT MAX (MM)
                    </th>
                    <th className="px-4 py-2.5 uppercase tracking-wider text-center">
                      SPECIFIED LIMIT MIN (MM)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-white">
                  {/* Row 1: PITCH DIAL */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      PITCH DIAL
                    </td>
                    <td className="p-2 border-r border-border">
                      <div className="max-w-xs mx-auto">
                        <input
                          type="text"
                          value={pitchDiaMax}
                          onChange={e => setPitchDiaMax(e.target.value)}
                          placeholder="e.g. 31.778"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                    <td className="p-2">
                      <div className="max-w-xs mx-auto">
                        <input
                          type="text"
                          value={pitchDiaMin}
                          onChange={e => setPitchDiaMin(e.target.value)}
                          placeholder="e.g. 31.762"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                  </tr>

                  {/* Row 2: MAX STEP */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      MAX STEP
                    </td>
                    <td colSpan={2} className="p-2">
                      <div className="max-w-md mx-auto">
                        <input
                          type="text"
                          value={maxStep}
                          onChange={e => setMaxStep(e.target.value)}
                          placeholder="e.g. 12.368 (-0.025)"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                  </tr>

                  {/* Row 3: BASIC STEP */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      BASIC STEP
                    </td>
                    <td colSpan={2} className="p-2">
                      <div className="max-w-md mx-auto">
                        <input
                          type="text"
                          value={basicStep}
                          onChange={e => setBasicStep(e.target.value)}
                          placeholder="e.g. 10.668 (-0.025)"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                  </tr>

                  {/* Row 4: MIN STEP */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      MIN STEP
                    </td>
                    <td colSpan={2} className="p-2">
                      <div className="max-w-md mx-auto">
                        <input
                          type="text"
                          value={minStep}
                          onChange={e => setMinStep(e.target.value)}
                          placeholder="e.g. 7.951 (-0.025)"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                  </tr>

                  {/* Row 5: TOTAL LENGTH */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      TOTAL LENGTH
                    </td>
                    <td colSpan={2} className="p-2">
                      <div className="max-w-md mx-auto">
                        <input
                          type="text"
                          value={totalLength}
                          onChange={e => setTotalLength(e.target.value)}
                          placeholder="e.g. 18.377 (-0.127)"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Action Buttons Footer (matching Inward action bar) */}
            <div className="px-6 py-4 border-t border-border flex items-center gap-2.5 bg-surface-subtle/30 -mx-6 -mb-6 mt-6 rounded-b-xl">
              {formMode === "new" ? (
                <>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setFormMode(null);
                    }}
                    className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
                  >
                    Close
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleUpdate}
                    className="bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setFormMode(null);
                    }}
                    className="bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors shadow-sm cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Data Table Card (Matching Inward Data Table card style) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        {/* Banner Header */}
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between tracking-wide">
          <span>Data Table</span>
        </div>

        {/* Table Controls (Show, Export, Search) */}
        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle/50 border-b border-border text-xs">
          {/* Page Size */}
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Show</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-gray-300 rounded-md px-2 py-1.5 bg-white text-text-primary text-xs focus:outline-none focus:ring-1 focus:ring-[#e85d04] cursor-pointer"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-text-secondary">entries</span>
          </div>

          {/* Export Toolbar & Search */}
          <div className="flex items-center gap-3 flex-wrap">
            <ExportToolbar
              columns={EXPORT_COLS}
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
              data={filteredRecords}
              filename="taper-thread-readings"
            />

            <div className="flex items-center gap-2">
              <span className="text-text-secondary font-medium">Search:</span>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="border border-gray-300 rounded-md px-2.5 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48 shadow-2xs"
                  placeholder="Search specification..."
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1050px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("sysId") && (
                  <th className="px-3 py-2.5 border-r border-border text-center w-14 uppercase tracking-wider">
                    ID
                  </th>
                )}
                {visibleCols.includes("stdSpeci") && (
                  <th className="px-3.5 py-2.5 border-r border-border uppercase tracking-wider">
                    STD.SPECI
                  </th>
                )}
                {visibleCols.includes("pitchDiaMax") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    PITCH DIA MAX
                  </th>
                )}
                {visibleCols.includes("pitchDiaMin") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    PITCH DIA MIN
                  </th>
                )}
                {visibleCols.includes("maxStep") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    MAX STEP
                  </th>
                )}
                {visibleCols.includes("basicStep") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    BASIC STEP
                  </th>
                )}
                {visibleCols.includes("minStep") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    MIN STEP
                  </th>
                )}
                {visibleCols.includes("totalLength") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    TOTAL LENGTH
                  </th>
                )}
                {visibleCols.includes("type1") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    TYPE
                  </th>
                )}
                {visibleCols.includes("type2") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    TYPE
                  </th>
                )}
                <th className="px-3 py-2.5 text-center w-24 uppercase tracking-wider">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    <div className="w-5 h-5 border-2 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    Loading reading records...
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    No matching reading records found.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r, idx) => (
                  <tr
                    key={r.id || idx}
                    className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${
                      editingId === r.id && formMode === "edit" ? "bg-red-50/40" : ""
                    }`}
                  >
                    {visibleCols.includes("sysId") && (
                      <td className="px-3 py-2.5 font-mono font-bold text-gray-800 border-r border-border text-center">
                        {r.sysId}
                      </td>
                    )}
                    {visibleCols.includes("stdSpeci") && (
                      <td className="px-3.5 py-2.5 font-semibold text-text-primary border-r border-border">
                        {r.stdSpeci}
                      </td>
                    )}
                    {visibleCols.includes("pitchDiaMax") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.pitchDiaMax}
                      </td>
                    )}
                    {visibleCols.includes("pitchDiaMin") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.pitchDiaMin}
                      </td>
                    )}
                    {visibleCols.includes("maxStep") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.maxStep}
                      </td>
                    )}
                    {visibleCols.includes("basicStep") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.basicStep}
                      </td>
                    )}
                    {visibleCols.includes("minStep") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.minStep}
                      </td>
                    )}
                    {visibleCols.includes("totalLength") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.totalLength}
                      </td>
                    )}
                    {visibleCols.includes("type1") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center">
                        {r.type1}
                      </td>
                    )}
                    {visibleCols.includes("type2") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center">
                        {r.type2}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditClick(r)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold py-1 px-3 rounded shadow-sm transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold py-1 px-2.5 rounded transition-colors cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer / Pagination */}
        <div className="p-3.5 bg-white border-t border-border flex flex-col md:flex-row md:items-center md:justify-between gap-3 text-xs text-text-secondary">
          <div>
            Showing{" "}
            {filteredRecords.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filteredRecords.length)} of{" "}
            {filteredRecords.length.toLocaleString()} entries
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(1)}
              className="px-2.5 py-1 border border-gray-300 rounded bg-white hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              First
            </button>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              className="px-2.5 py-1 border border-gray-300 rounded bg-white hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Previous
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
              .map((p, i, arr) => {
                const prev = arr[i - 1];
                return (
                  <React.Fragment key={p}>
                    {prev && p - prev > 1 && <span className="px-1 text-gray-400">...</span>}
                    <button
                      type="button"
                      onClick={() => setCurrentPage(p)}
                      className={`px-2.5 py-1 border rounded cursor-pointer transition-colors ${
                        currentPage === p
                          ? "bg-[#e85d04] text-white border-[#e85d04] font-bold"
                          : "border-border bg-white hover:bg-surface-subtle text-text-primary"
                      }`}
                    >
                      {p}
                    </button>
                  </React.Fragment>
                );
              })}

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 border border-gray-300 rounded bg-white hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Next
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="px-2.5 py-1 border border-gray-300 rounded bg-white hover:bg-surface-subtle disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              Last
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
