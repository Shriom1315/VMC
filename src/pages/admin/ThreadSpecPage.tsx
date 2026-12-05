import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import { Table as TableIcon, Search, AlertCircle, CheckCircle2, Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import { swalConfirmDelete, swalToast } from "../../lib/sweetAlert";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface ThreadSpecRecord {
  id: string;
  sysId: number;
  gaugeType: string;
  stdSpeci: string;
  goWearMax: string;
  goWearMin: string;
  goWear: string;
  nogoWearMax: string;
  nogoWearMin: string;
  nogoWear: string;
  created_at?: string;
}

const GAUGE_TYPE_OPTIONS = ["Thread Ring Gauge", "Thread Plug Gauge"];

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "stdSpeci", label: "STD.SPECI" },
  { key: "goWearMax", label: "GO WEAR MAX" },
  { key: "goWearMin", label: "GO WEAR MIN" },
  { key: "goWear", label: "GO WEAR" },
  { key: "nogoWearMax", label: "NOGO WEAR MAX" },
  { key: "nogoWearMin", label: "NOGO WEAR MIN" },
  { key: "nogoWear", label: "NOGO WEAR" },
  { key: "gaugeType", label: "CERTI. TYPE" },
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

export default function ThreadSpecPage() {
  const [records, setRecords] = useState<ThreadSpecRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form Mode: null (initial) | "new" (Image 2) | "edit" (Image 3)
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [gaugeType, setGaugeType] = useState<string>("Thread Ring Gauge");
  const [stdSpeci, setStdSpeci] = useState<string>("");
  const [goWearMax, setGoWearMax] = useState<string>("");
  const [goWearMin, setGoWearMin] = useState<string>("");
  const [goWear, setGoWear] = useState<string>("");
  const [nogoWearMax, setNogoWearMax] = useState<string>("");
  const [nogoWearMin, setNogoWearMin] = useState<string>("");
  const [nogoWear, setNogoWear] = useState<string>("");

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
        .from("thread_specs")
        .select("*")
        .order("created_at", { ascending: true });

      if (err) throw err;

      const mapped: ThreadSpecRecord[] = (data || []).map((r: any, idx: number) => {
        const sysId = r.is_std && !isNaN(Number(r.is_std)) ? Number(r.is_std) : 100 + idx;
        return {
          id: r.id,
          sysId,
          gaugeType: r.gauge_type || "Thread Ring Gauge",
          stdSpeci: r.designation || "-",
          goWearMax: String(r.go_wear_max ?? r.major_dia_max ?? "0"),
          goWearMin: String(r.go_wear_min ?? r.major_dia_min ?? "0"),
          goWear: String(r.go_wear_lmt ?? r.pitch_dia_max ?? "0"),
          nogoWearMax: String(r.nogo_wear_max ?? r.pitch_dia_min ?? "0"),
          nogoWearMin: String(r.nogo_wear_min ?? r.minor_dia_min ?? "0"),
          nogoWear: String(r.nogo_wear_lmt ?? r.minor_dia_max ?? "0"),
          created_at: r.created_at,
        };
      });

      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading thread specs:", err);
      showNotification("error", err.message || "Failed to load thread specifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // ── Form helpers ─────────────────────────────────────────────────────────────
  const resetForm = () => {
    setGaugeType("Thread Ring Gauge");
    setStdSpeci("");
    setGoWearMax("");
    setGoWearMin("");
    setGoWear("");
    setNogoWearMax("");
    setNogoWearMin("");
    setNogoWear("");
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    setFormMode("new");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const handleEditClick = (rec: ThreadSpecRecord) => {
    setEditingId(rec.id);
    setGaugeType(rec.gaugeType);
    setStdSpeci(rec.stdSpeci);
    setGoWearMax(rec.goWearMax);
    setGoWearMin(rec.goWearMin);
    setGoWear(rec.goWear);
    setNogoWearMax(rec.nogoWearMax);
    setNogoWearMin(rec.nogoWearMin);
    setNogoWear(rec.nogoWear);
    setFormMode("edit");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // ── Save New ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    try {
      const basePayload = {
        gauge_type: gaugeType,
        designation: stdSpeci.trim() || "-",
        major_dia_max: goWearMax.trim() || "0",
        major_dia_min: goWearMin.trim() || "0",
        pitch_dia_max: goWear.trim() || "0",
        pitch_dia_min: nogoWearMax.trim() || "0",
        minor_dia_min: nogoWearMin.trim() || "0",
        minor_dia_max: nogoWear.trim() || "0",
      };
      const extPayload = {
        ...basePayload,
        go_wear_max: parseFloat(goWearMax) || 0,
        go_wear_min: parseFloat(goWearMin) || 0,
        go_wear_lmt: parseFloat(goWear) || 0,
        nogo_wear_max: parseFloat(nogoWearMax) || 0,
        nogo_wear_min: parseFloat(nogoWearMin) || 0,
        nogo_wear_lmt: parseFloat(nogoWear) || 0,
      };

      let { error } = await supabase.from("thread_specs").insert([extPayload]);
      if (error) {
        ({ error } = await supabase.from("thread_specs").insert([basePayload]));
      }
      if (error) throw error;

      showNotification("success", "Thread specification saved successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error saving thread spec:", err);
      showNotification("error", err.message || "Failed to save specification.");
    }
  };

  // ── Update Existing ──────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!editingId) return;

    try {
      const basePayload = {
        gauge_type: gaugeType,
        designation: stdSpeci.trim() || "-",
        major_dia_max: goWearMax.trim() || "0",
        major_dia_min: goWearMin.trim() || "0",
        pitch_dia_max: goWear.trim() || "0",
        pitch_dia_min: nogoWearMax.trim() || "0",
        minor_dia_min: nogoWearMin.trim() || "0",
        minor_dia_max: nogoWear.trim() || "0",
      };
      const extPayload = {
        ...basePayload,
        go_wear_max: parseFloat(goWearMax) || 0,
        go_wear_min: parseFloat(goWearMin) || 0,
        go_wear_lmt: parseFloat(goWear) || 0,
        nogo_wear_max: parseFloat(nogoWearMax) || 0,
        nogo_wear_min: parseFloat(nogoWearMin) || 0,
        nogo_wear_lmt: parseFloat(nogoWear) || 0,
      };

      let { error } = await supabase.from("thread_specs").update(extPayload).eq("id", editingId);
      if (error) {
        ({ error } = await supabase.from("thread_specs").update(basePayload).eq("id", editingId));
      }
      if (error) throw error;

      showNotification("success", "Thread specification updated successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error updating thread spec:", err);
      showNotification("error", err.message || "Failed to update specification.");
    }
  };

  const handleDelete = async (rec: ThreadSpecRecord) => {
    if (!(await swalConfirmDelete(`Thread spec "${rec.stdSpeci}"`))) return;
    try {
      const { error } = await supabase.from("thread_specs").delete().eq("id", rec.id);
      if (error) throw error;
      swalToast(`Thread spec "${rec.stdSpeci}" deleted`, "info");
      showNotification("success", `Thread spec "${rec.stdSpeci}" deleted.`);
      if (editingId === rec.id) { resetForm(); setFormMode(null); }
      fetchRecords();
    } catch (err: any) {
      showNotification("error", err.message || "Failed to delete specification.");
    }
  };

  // ── Filter & Pagination ──────────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(
      r =>
        r.stdSpeci.toLowerCase().includes(q) ||
        r.gaugeType.toLowerCase().includes(q) ||
        String(r.sysId).includes(q) ||
        r.goWearMax.includes(q) ||
        r.nogoWearMax.includes(q)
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
              Thread Ring/Plug Specification Master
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
            {/* Top row: Gauge Type & Standard Specification */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className={labelCls}>Gauge Type:</label>
                <CustomSelect
                  value={gaugeType}
                  onChange={setGaugeType}
                  options={GAUGE_TYPE_OPTIONS}
                  placeholder="Select an Option"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>
              <div>
                <label className={labelCls}>Standard Specification:</label>
                <input
                  type="text"
                  value={stdSpeci}
                  onChange={e => setStdSpeci(e.target.value)}
                  placeholder="e.g. - or 0-80 UNF-2B"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Parameter Matrix Table (Matching CalSoft layout) */}
            <div className="border border-gray-300 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 border-r border-border w-36 uppercase tracking-wider text-center">
                      PARAMETER (MM)
                    </th>
                    <th className="px-4 py-2.5 border-r border-border uppercase tracking-wider text-center">
                      SPECIFIED LIMIT MAX (MM)
                    </th>
                    <th className="px-4 py-2.5 border-r border-border uppercase tracking-wider text-center">
                      SPECIFIED LIMIT MIN (MM)
                    </th>
                    <th className="px-4 py-2.5 uppercase tracking-wider text-center">
                      WEAR LIMIT (MM)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-white">
                  {/* Row 1: Go */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      Go
                    </td>
                    <td className="p-2 border-r border-border">
                      <input
                        type="text"
                        value={goWearMax}
                        onChange={e => setGoWearMax(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
                    </td>
                    <td className="p-2 border-r border-border">
                      <input
                        type="text"
                        value={goWearMin}
                        onChange={e => setGoWearMin(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={goWear}
                        onChange={e => setGoWear(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
                    </td>
                  </tr>

                  {/* Row 2: No Go */}
                  <tr className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border text-center bg-surface-subtle/30">
                      No Go
                    </td>
                    <td className="p-2 border-r border-border">
                      <input
                        type="text"
                        value={nogoWearMax}
                        onChange={e => setNogoWearMax(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
                    </td>
                    <td className="p-2 border-r border-border">
                      <input
                        type="text"
                        value={nogoWearMin}
                        onChange={e => setNogoWearMin(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="text"
                        value={nogoWear}
                        onChange={e => setNogoWear(e.target.value)}
                        placeholder="0.0000"
                        className={tableInputCls(formMode === "edit")}
                      />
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
              filename="thread-specifications"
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
          <table className="w-full text-left text-xs min-w-[980px]">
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
                {visibleCols.includes("goWearMax") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    GO WEAR MAX
                  </th>
                )}
                {visibleCols.includes("goWearMin") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    GO WEAR MIN
                  </th>
                )}
                {visibleCols.includes("goWear") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    GO WEAR
                  </th>
                )}
                {visibleCols.includes("nogoWearMax") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    NOGO WEAR MAX
                  </th>
                )}
                {visibleCols.includes("nogoWearMin") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    NOGO WEAR MIN
                  </th>
                )}
                {visibleCols.includes("nogoWear") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    NOGO WEAR
                  </th>
                )}
                {visibleCols.includes("gaugeType") && (
                  <th className="px-3.5 py-2.5 border-r border-border uppercase tracking-wider">
                    CERTI. TYPE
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
                    Loading specifications...
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    No matching specifications found.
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
                    {visibleCols.includes("goWearMax") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.goWearMax}
                      </td>
                    )}
                    {visibleCols.includes("goWearMin") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.goWearMin}
                      </td>
                    )}
                    {visibleCols.includes("goWear") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.goWear}
                      </td>
                    )}
                    {visibleCols.includes("nogoWearMax") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.nogoWearMax}
                      </td>
                    )}
                    {visibleCols.includes("nogoWearMin") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.nogoWearMin}
                      </td>
                    )}
                    {visibleCols.includes("nogoWear") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.nogoWear}
                      </td>
                    )}
                    {visibleCols.includes("gaugeType") && (
                      <td className="px-3.5 py-2.5 text-text-secondary border-r border-border">
                        {r.gaugeType}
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
