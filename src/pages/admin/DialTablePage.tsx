import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Table as TableIcon,
  Search,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Plus,
  X,
  FileSpreadsheet,
  Printer,
  Copy,
  ChevronDown,
} from "lucide-react";
import { supabase, isMissingSchemaError } from "../../lib/supabase";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface DialTableRecord {
  id: string;
  sysId: number;
  tableName: string;
  dialType: string; // "Plunger" | "Lever"
  range: string;
  travel: string;
  created_at?: string;
}

const DIAL_TYPES = ["Plunger", "Lever"];

const EXPORT_COLUMNS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "tableName", label: "TABLE NAME" },
  { key: "dialType", label: "DIAL TYPE" },
  { key: "range", label: "RANGE" },
  { key: "travel", label: "TRAVEL" },
];

export default function DialTablePage() {
  const [records, setRecords] = useState<DialTableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form State
  const [range, setRange] = useState("");
  const [travel, setTravel] = useState("");
  const [tableName, setTableName] = useState("");
  const [dialType, setDialType] = useState("Plunger");
  const [generatedSteps, setGeneratedSteps] = useState<number[] | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Table List Controls
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(40);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLUMNS.map(c => c.key));

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  // ── Fetch Dial Tables ────────────────────────────────────────────────────────
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("dial_table")
        .select("*")
        .order("created_at", { ascending: true });

      if (error) throw error;

      const mapped: DialTableRecord[] = (data || []).map((row: any, idx: number) => {
        let meta: any = {};
        try {
          if (row.remark && row.remark.startsWith("{")) {
            meta = JSON.parse(row.remark);
          }
        } catch {
          meta = {};
        }

        const sysId =
          meta.sysId ||
          (row.dial_divisions ? parseInt(row.dial_divisions, 10) : null) ||
          idx + 1;

        const tblName = meta.tableName || row.calib_value || `Dial Table ${sysId}`;
        const dType = meta.dialType || row.gauge_type || "Plunger";
        const rVal = meta.range || row.range_from || "0";
        const tVal = meta.travel || row.range_to || "0";

        return {
          id: row.id,
          sysId,
          tableName: tblName,
          dialType: dType,
          range: rVal,
          travel: tVal,
          created_at: row.created_at,
        };
      });

      // Sort by sysId ascending to match screenshot order exactly
      mapped.sort((a, b) => a.sysId - b.sysId);
      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading dial tables:", err);
      showNotification("error", err.message || "Failed to load dial tables.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // ── Generate Table Preview ───────────────────────────────────────────────────
  const handleGenerateTable = (e: React.FormEvent) => {
    e.preventDefault();
    const rNum = parseFloat(range);
    const tNum = parseFloat(travel);

    if (isNaN(rNum) || rNum <= 0) {
      showNotification("error", "Please enter a valid numeric Range greater than 0.");
      return;
    }
    if (isNaN(tNum) || tNum <= 0) {
      showNotification("error", "Please enter a valid numeric Travel step greater than 0.");
      return;
    }

    // Auto-generate step progression from 0 to Range in steps of Travel
    const steps: number[] = [];
    let cur = 0;
    while (cur <= rNum + 0.00001) {
      steps.push(Math.round(cur * 10000) / 10000);
      cur += tNum;
      if (steps.length > 100) break; // safety guard
    }
    setGeneratedSteps(steps);

    // Auto-fill suggested table name if empty
    if (!tableName.trim()) {
      setTableName(`${dialType} Dial Range ${range} Travel ${travel} mm`);
    }
  };

  // ── Save New Dial Table ──────────────────────────────────────────────────────
  const handleSaveTable = async () => {
    if (!range.trim() || !travel.trim()) {
      showNotification("error", "Please enter Range and Travel.");
      return;
    }
    const finalName = tableName.trim() || `${dialType} Dial Range ${range} (Travel ${travel})`;

    setIsSubmitting(true);
    try {
      // Find next sysId
      const maxSysId = records.reduce((max, r) => (r.sysId > max ? r.sysId : max), 0);
      const nextSysId = maxSysId + 1;

      const payload = {
        gauge_type: dialType,
        range_from: range.trim(),
        range_to: travel.trim(),
        calib_value: finalName,
        dial_divisions: String(nextSysId),
        remark: JSON.stringify({
          sysId: nextSysId,
          tableName: finalName,
          dialType,
          range: range.trim(),
          travel: travel.trim(),
          steps: generatedSteps,
        }),
      };

      const { data: insertedRow, error } = await supabase.from("dial_table").insert([payload]).select("id").single();
      if (error) throw error;

      if (insertedRow?.id && generatedSteps && generatedSteps.length > 0) {
        const { error: stepErr } = await supabase.from("dial_table_steps").insert(
          generatedSteps.map((val, idx) => ({
            dial_table_id: insertedRow.id,
            step_no: idx + 1,
            nominal_value: String(val),
          }))
        );
        if (stepErr && !isMissingSchemaError(stepErr)) {
          console.warn("dial_table_steps insert:", stepErr.message);
        }
      }

      showNotification("success", `Table "${finalName}" added successfully!`);
      setRange("");
      setTravel("");
      setTableName("");
      setGeneratedSteps(null);
      await fetchRecords();
    } catch (err: any) {
      console.error("Error saving dial table:", err);
      showNotification("error", err.message || "Failed to save dial table.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Delete Dial Table ────────────────────────────────────────────────────────
  const handleDelete = async (id: string, name: string) => {
    try {
      const { error } = await supabase.from("dial_table").delete().eq("id", id);
      if (error) throw error;

      showNotification("success", `Table "${name}" deleted successfully.`);
      setDeleteConfirmId(null);
      await fetchRecords();
    } catch (err: any) {
      console.error("Error deleting dial table:", err);
      showNotification("error", err.message || "Failed to delete record.");
    }
  };

  // ── Filtered & Paginated Records ─────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(r =>
      [
        String(r.sysId),
        r.tableName,
        r.dialType,
        r.range,
        r.travel,
      ].some(val => val.toLowerCase().includes(q))
    );
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filteredRecords.map(r => ({
      sysId: r.sysId,
      tableName: r.tableName,
      dialType: r.dialType,
      range: r.range,
      travel: r.travel,
    }));
  }, [filteredRecords]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* ── Notification Toast ── */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`px-4 py-3 rounded-lg text-xs font-semibold flex items-center justify-between shadow-sm ${
              notification.type === "success"
                ? "bg-green-50 text-green-800 border border-green-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {notification.type === "success" ? (
                <CheckCircle2 size={16} className="text-green-600 shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-red-600 shrink-0" />
              )}
              <span>{notification.text}</span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="text-xs opacity-60 hover:opacity-100 ml-4 cursor-pointer"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Top Header Banner (TABLES / Dial Table Master) ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full border-2 border-[#e85d04] flex items-center justify-center text-[#e85d04] bg-orange-50/50 shadow-2xs">
            <TableIcon size={20} />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
              TABLES
            </span>
            <h1 className="text-xl font-bold text-text-primary tracking-tight">
              Dial Table Master
            </h1>
          </div>
        </div>
      </div>

      {/* ── 2-Column Responsive Layout Matching CalSoft ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ── Left Column: New Table Form (#e85d04) ── */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-border shadow-sm overflow-hidden sticky top-4">
          {/* Card Header */}
          <div className="bg-[#e85d04] px-5 py-3 text-white font-bold text-xs uppercase tracking-wide">
            <span>New Table Form</span>
          </div>

          {/* Form Body */}
          <form onSubmit={handleGenerateTable} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-800 mb-1">
                  Range:
                </label>
                <input
                  type="text"
                  value={range}
                  onChange={e => setRange(e.target.value)}
                  placeholder="e.g. 5"
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04] transition-colors shadow-2xs font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-800 mb-1">
                  Travel:
                </label>
                <input
                  type="text"
                  value={travel}
                  onChange={e => setTravel(e.target.value)}
                  placeholder="e.g. 0.2"
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04] transition-colors shadow-2xs font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-800 mb-1">
                  Dial Type:
                </label>
                <CustomSelect
                  value={dialType}
                  onChange={setDialType}
                  options={DIAL_TYPES}
                  accentColor="orange"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-800 mb-1">
                  Table Name:
                </label>
                <input
                  type="text"
                  value={tableName}
                  onChange={e => setTableName(e.target.value)}
                  placeholder="e.g. Plunger Dial 0.002-5.000 mm"
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04] transition-colors shadow-2xs"
                />
              </div>
            </div>

            {/* Generate Table Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={!range.trim() || !travel.trim()}
                className="w-full py-2.5 bg-[#e85d04] hover:bg-[#005a91] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Generate Table
              </button>
            </div>

            {/* Generated Steps Preview Area */}
            {generatedSteps && (
              <div className="p-4 bg-surface-subtle/50 border border-gray-300 rounded-lg space-y-3 animate-fadeIn text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-text-primary">
                    Generated Calibration Points ({generatedSteps.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setGeneratedSteps(null)}
                    className="text-text-muted hover:text-text-primary text-[11px]"
                  >
                    Clear
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto p-2 bg-white rounded border border-border font-mono text-[11px] grid grid-cols-4 gap-1.5 text-center">
                  {generatedSteps.map((s, i) => (
                    <span key={i} className="bg-surface-subtle py-0.5 rounded">
                      {s.toFixed(3)}
                    </span>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleSaveTable}
                  disabled={isSubmitting}
                  className="w-full py-2 bg-green-600 hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  {isSubmitting ? "Saving..." : "Confirm & Save Table to Master"}
                </button>
              </div>
            )}
          </form>
        </div>

        {/* ── Right Column: Table List (#e85d04) ── */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          {/* Card Header */}
          <div className="bg-[#e85d04] px-5 py-3 text-white font-bold text-xs uppercase tracking-wide flex items-center justify-between">
            <span>Table List</span>
            <span className="text-[11px] font-normal text-white/80">
              Total: {records.length} tables
            </span>
          </div>

          {/* Search Bar & Toolbar */}
          <div className="p-4 border-b border-border flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-subtle/20 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-text-secondary font-medium">Show</span>
              <select
                value={pageSize}
                onChange={e => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="border border-gray-300 rounded-lg px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={40}>40</option>
                <option value={100}>100</option>
              </select>
              <span className="text-text-secondary font-medium">entries</span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-text-secondary font-medium">Search:</span>
              <div className="relative flex-1 sm:w-56">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Filter by table name or type..."
                  className="w-full bg-white border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
                <Search
                  size={14}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
                />
              </div>
            </div>
          </div>

          {/* Table Container */}
          <div className="overflow-x-auto max-h-[700px] overflow-y-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 border-r border-border text-center w-12">
                    ID
                  </th>
                  <th className="px-4 py-2.5 border-r border-border text-left">
                    TABLE NAME
                  </th>
                  <th className="px-3 py-2.5 border-r border-border text-center w-24">
                    DIAL TYPE
                  </th>
                  <th className="px-3 py-2.5 border-r border-border text-center w-20">
                    RANGE
                  </th>
                  <th className="px-3 py-2.5 border-r border-border text-center w-20">
                    TRAVEL
                  </th>
                  <th className="px-3 py-2.5 text-center w-16">
                    ACTION
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-text-muted">
                      <div className="flex items-center justify-center gap-2">
                        <span className="w-4 h-4 border-2 border-[#e85d04] border-t-transparent rounded-full animate-spin" />
                        <span>Loading dial tables...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-10 text-center text-text-muted">
                      No dial tables found matching your search.
                    </td>
                  </tr>
                ) : (
                  paginatedRecords.map((r, idx) => (
                    <tr
                      key={r.id}
                      className={`hover:bg-orange-50/40 transition-colors ${
                        idx % 2 === 1 ? "bg-surface-subtle/30" : "bg-white"
                      }`}
                    >
                      {/* ID */}
                      <td className="px-3 py-2.5 text-center font-mono font-medium text-text-secondary border-r border-border">
                        {r.sysId}
                      </td>

                      {/* Table Name */}
                      <td className="px-4 py-2.5 font-medium text-text-primary border-r border-border">
                        {r.tableName}
                      </td>

                      {/* Dial Type */}
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            r.dialType === "Lever"
                              ? "bg-amber-50 text-amber-700 border border-amber-200"
                              : "bg-orange-50 text-[#e85d04] border border-orange-200"
                          }`}
                        >
                          {r.dialType}
                        </span>
                      </td>

                      {/* Range */}
                      <td className="px-3 py-2.5 text-center font-mono text-text-primary border-r border-border font-medium">
                        {r.range}
                      </td>

                      {/* Travel */}
                      <td className="px-3 py-2.5 text-center font-mono text-text-primary border-r border-border font-medium">
                        {r.travel}
                      </td>

                      {/* Action: Trash delete */}
                      <td className="px-3 py-2.5 text-center">
                        {deleteConfirmId === r.id ? (
                          <div className="inline-flex items-center gap-1.5 justify-center">
                            <button
                              type="button"
                              onClick={() => handleDelete(r.id, r.tableName)}
                              className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[10px] font-bold"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="text-[10px] text-text-secondary hover:text-text-primary"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmId(r.id)}
                            title="Delete table"
                            className="p-1 text-text-muted hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="px-5 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary bg-surface-subtle/10">
            <span>
              Showing {filteredRecords.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
              {Math.min(currentPage * pageSize, filteredRecords.length)} of {filteredRecords.length}{" "}
              entries
            </span>

            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-3 py-1 border border-gray-300 rounded-lg bg-white hover:bg-surface-subtle disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Previous
                </button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(pg => (
                  <button
                    key={pg}
                    onClick={() => setCurrentPage(pg)}
                    className={`w-7 h-7 flex items-center justify-center rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      currentPage === pg
                        ? "bg-[#e85d04] text-white shadow-xs"
                        : "border border-border bg-white hover:bg-surface-subtle text-text-primary"
                    }`}
                  >
                    {pg}
                  </button>
                ))}
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages || totalPages === 0}
                  className="px-3 py-1 border border-gray-300 rounded-lg bg-white hover:bg-surface-subtle disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
