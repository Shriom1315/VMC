import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Table as TableIcon,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Printer,
  FileSpreadsheet,
  Download,
  Copy,
  ChevronDown,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import { dedupeGaugeNames } from "../../lib/gaugeUtils";
import CustomSelect from "../../components/CustomSelect";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface ReadingRecord {
  id: string;
  gaugeType: string;
  readingValue: string;
  numericVal: number;
  created_at?: string;
}

// Fallback gauge types if Supabase gauges fetch is delayed
const FALLBACK_GAUGE_TYPES = [
  "2 D Height Guage",
  "(ILC) Lever Dial..",
  "(PT) Plunger Dial",
  "Air Gauge Unit",
  "Angle Plate",
  "BEVEL PROTRACTOR",
  "BORE GAUGE (Inch)",
  "BORE GAUGE (MULTI)",
  "Bench Centre",
  "Bore Gauge",
  "Caliper",
  "Coating Thickness Foils (Shims)",
  "Coating Thickness gauge/ DFT METER.",
  "Comparator Stand. (FLATNESS)",
  "Contact Type Plug Gauge",
  "Dial Indicator",
  "Electronic Level",
  "Height Gauge",
  "Micrometer",
  "Plain Plug Gauge",
  "Plain Ring Gauge",
  "Snap Gauge",
  "Thread Plug Gauge",
  "Thread Ring Gauge",
  "Vernier Caliper",
];

export default function ReadingMastersPage() {
  const [gaugeTypes, setGaugeTypes] = useState<string[]>(FALLBACK_GAUGE_TYPES);
  const [gaugeAliases, setGaugeAliases] = useState<Record<string, string[]>>({});
  const [selectedType, setSelectedType] = useState<string>("");
  const [newRange, setNewRange] = useState<string>("");
  const [readings, setReadings] = useState<ReadingRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [adding, setAdding] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const newRangeInputRef = useRef<HTMLInputElement>(null);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  // ── Fetch Gauge Options from `gauges` and `reading_masters` ──────────────────
  useEffect(() => {
    const loadGaugeTypes = async () => {
      try {
        const { data: gaugesData } = await supabase
          .from("gauges")
          .select("gauge_name")
          .order("gauge_name", { ascending: true });

        const fromGauges = (gaugesData || [])
          .map((g: any) => g.gauge_name?.trim())
          .filter(Boolean);

        const { data: existingReadings } = await supabase
          .from("reading_masters")
          .select("gauge_type");

        const fromReadings = (existingReadings || [])
          .map((r: any) => r.gauge_type?.trim())
          .filter(Boolean);

        const combinedSource =
          fromGauges.length > 0 || fromReadings.length > 0
            ? [...fromReadings, ...fromGauges]
            : FALLBACK_GAUGE_TYPES;

        const readingSet = new Set<string>(fromReadings);
        const { list: dedupedList, aliases: aliasesMap } = dedupeGaugeNames(
          combinedSource,
          readingSet
        );

        setGaugeAliases(aliasesMap);
        setGaugeTypes(dedupedList);
      } catch (err) {
        console.error("Error loading gauge types:", err);
      }
    };

    loadGaugeTypes();
  }, []);

  // ── Fetch Readings for Selected Gauge Type ───────────────────────────────────
  const fetchReadings = async (type: string) => {
    if (!type) {
      setReadings([]);
      return;
    }

    setLoading(true);
    try {
      const variants = gaugeAliases[type] && gaugeAliases[type].length > 0
        ? gaugeAliases[type]
        : [type];

      const { data, error } = await supabase
        .from("reading_masters")
        .select("*")
        .in("gauge_type", variants)
        .order("created_at", { ascending: true });

      if (error) throw error;

      const parseNumeric = (val: string): number => {
        if (!val) return 0;
        const cleaned = val.replace(/,/g, "").trim();
        const num = parseFloat(cleaned);
        return isNaN(num) ? 0 : num;
      };

      const mapped: ReadingRecord[] = (data || []).map((row: any) => {
        const val = row.parameter_name || row.nominal_value || "";
        return {
          id: String(row.id),
          gaugeType: row.gauge_type,
          readingValue: val,
          numericVal: parseNumeric(val),
          created_at: row.created_at,
        };
      });

      // Sort by numeric value ascending to maintain standard calibration progression
      mapped.sort((a, b) => a.numericVal - b.numericVal);

      setReadings(mapped);
    } catch (err: any) {
      console.error("Error loading readings:", err);
      showNotification("error", err.message || "Failed to load readings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedType) {
      fetchReadings(selectedType);
    } else {
      setReadings([]);
    }
  }, [selectedType]);

  // ── Add New Reading Range ────────────────────────────────────────────────────
  const handleAddRange = async () => {
    const trimmedVal = newRange.trim();
    if (!selectedType) {
      showNotification("error", "Please select a gauge type first.");
      return;
    }
    if (!trimmedVal) {
      showNotification("error", "Please enter a reading range value.");
      newRangeInputRef.current?.focus();
      return;
    }

    // Check for duplicate in current list
    const isDuplicate = readings.some(
      r => r.readingValue.toLowerCase() === trimmedVal.toLowerCase()
    );
    if (isDuplicate) {
      showNotification("error", `Reading value "${trimmedVal}" already exists for this gauge type.`);
      return;
    }

    setAdding(true);
    try {
      const payload = {
        gauge_type: selectedType,
        parameter_name: trimmedVal,
        nominal_value: trimmedVal,
        unit: "mm",
      };

      const { data, error } = await supabase
        .from("reading_masters")
        .insert([payload])
        .select();

      if (error) throw error;

      showNotification("success", `Reading "${trimmedVal}" added successfully!`);
      setNewRange("");
      await fetchReadings(selectedType);
      newRangeInputRef.current?.focus();
    } catch (err: any) {
      console.error("Error adding range:", err);
      showNotification("error", err.message || "Failed to add reading value.");
    } finally {
      setAdding(false);
    }
  };

  // ── Delete Reading Range ─────────────────────────────────────────────────────
  const handleDelete = async (id: string, val: string) => {
    setDeletingId(id);
    try {
      const { error } = await supabase
        .from("reading_masters")
        .delete()
        .eq("id", id);

      if (error) throw error;

      showNotification("success", `Reading "${val}" deleted successfully.`);
      setConfirmDeleteId(null);
      await fetchReadings(selectedType);
    } catch (err: any) {
      console.error("Error deleting reading:", err);
      showNotification("error", err.message || "Failed to delete reading value.");
    } finally {
      setDeletingId(null);
    }
  };

  // ── Export / Copy Helpers ────────────────────────────────────────────────────
  const handleCopy = () => {
    if (readings.length === 0) return;
    const header = `READING VALUE\n`;
    const rows = readings.map(r => r.readingValue).join("\n");
    navigator.clipboard.writeText(header + rows);
    showNotification("success", `Copied ${readings.length} reading values to clipboard.`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* ── Notification Banner ── */}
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

      {/* ── Top Header Banner (TABLES / Reading Master) ── */}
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
              Reading Master
            </h1>
          </div>
        </div>
      </div>

      {/* ── Main Blue Card: New Data form (#e85d04) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20">
        {/* Card Header */}
        <div className="bg-[#e85d04] px-5 py-3 text-white font-bold text-xs uppercase flex items-center justify-between tracking-wide rounded-t-xl shadow-xs">
          <span>New Data form</span>
        </div>

        {/* Card Body */}
        <div className="p-6 space-y-6">
          {/* Top Controls: Type dropdown & New Range input + Add button */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
            {/* Type selector */}
            <div className="lg:col-span-5">
              <label className="block text-xs font-semibold text-gray-800 mb-1">
                Type:
              </label>
              <CustomSelect
                value={selectedType}
                onChange={val => setSelectedType(val)}
                options={gaugeTypes}
                placeholder="Select an Option"
                accentColor="orange"
              />
            </div>

            {/* New Range Input & Add Button */}
            <div className="lg:col-span-7 flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-gray-800 mb-1">
                  New Range:
                </label>
                <input
                  ref={newRangeInputRef}
                  type="text"
                  value={newRange}
                  onChange={e => setNewRange(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") handleAddRange();
                  }}
                  disabled={!selectedType}
                  placeholder={
                    selectedType
                      ? "e.g. 50.0000"
                      : "Select an option first..."
                  }
                  className="w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04] transition-colors shadow-2xs font-mono disabled:bg-surface-subtle disabled:cursor-not-allowed"
                />
              </div>

              <button
                type="button"
                onClick={handleAddRange}
                disabled={!selectedType || !newRange.trim() || adding}
                className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {adding ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Plus size={14} />
                )}
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* ── Table Area (Visible when Type is Selected) ── */}
          {selectedType ? (
            <div className="pt-2">
              <div className="max-w-xl">
                {/* Optional Toolbar: Quick actions */}
                <div className="flex items-center justify-between pb-3 text-xs text-text-muted">
                  <span className="font-medium text-text-secondary">
                    Registered Readings for{" "}
                    <span className="text-[#e85d04] font-semibold">
                      {selectedType}
                    </span>{" "}
                    ({readings.length})
                  </span>
                  {readings.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopy}
                        title="Copy reading values"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-surface-subtle hover:bg-surface-muted text-text-secondary rounded border border-border transition-colors cursor-pointer"
                      >
                        <Copy size={12} />
                        <span>Copy</span>
                      </button>
                      <button
                        type="button"
                        onClick={handlePrint}
                        title="Print list"
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-surface-subtle hover:bg-surface-muted text-text-secondary rounded border border-border transition-colors cursor-pointer print:hidden"
                      >
                        <Printer size={12} />
                        <span>Print</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* The Reading Master Table Matching CalSoft layout */}
                <div className="border border-gray-300 rounded-xl overflow-hidden shadow-2xs bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                      <tr>
                        <th className="px-6 py-2.5 uppercase tracking-wider text-center border-r border-border w-3/4">
                          READING VALUE
                        </th>
                        <th className="px-6 py-2.5 uppercase tracking-wider text-center w-1/4">
                          ACTION
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border bg-white">
                      {loading ? (
                        <tr>
                          <td colSpan={2} className="px-6 py-10 text-center text-text-muted">
                            <div className="flex items-center justify-center gap-2">
                              <span className="w-4 h-4 border-2 border-[#e85d04] border-t-transparent rounded-full animate-spin" />
                              <span>Loading reading values...</span>
                            </div>
                          </td>
                        </tr>
                      ) : readings.length === 0 ? (
                        <tr>
                          <td colSpan={2} className="px-6 py-8 text-center text-text-muted">
                            No reading values defined yet for{" "}
                            <span className="font-semibold text-text-primary">
                              {selectedType}
                            </span>
                            . Enter a value in "New Range" above and click Add.
                          </td>
                        </tr>
                      ) : (
                        readings.map((r, idx) => (
                          <tr
                            key={r.id}
                            className={`hover:bg-orange-50/40 transition-colors ${
                              idx % 2 === 1 ? "bg-surface-subtle/30" : "bg-white"
                            }`}
                          >
                            {/* Reading Value */}
                            <td className="px-6 py-2.5 text-center font-mono font-medium text-text-primary border-r border-border text-sm">
                              {r.readingValue}
                            </td>

                            {/* Action: Delete */}
                            <td className="px-6 py-2.5 text-center">
                              {confirmDeleteId === r.id ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(r.id, r.readingValue)}
                                    disabled={deletingId === r.id}
                                    className="px-2 py-0.5 bg-red-600 hover:bg-red-700 text-white rounded text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    {deletingId === r.id ? "..." : "Confirm"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(r.id)}
                                  className="text-[#e85d04] hover:text-red-600 font-medium text-xs hover:underline transition-colors cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            /* Prompt state when no gauge type is selected */
            <div className="py-8 px-4 border border-dashed border-border rounded-xl text-center bg-surface-subtle/40">
              <p className="text-xs text-text-muted">
                Please select a <span className="font-semibold text-text-secondary">Type</span> above to view and manage its reading master ranges.
              </p>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
