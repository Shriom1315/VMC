import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Wrench,
  Search,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  X,
  Edit2,
  Copy,
  Printer,
  ChevronDown,
} from "lucide-react";
import { supabase, isMissingSchemaError } from "../../lib/supabase";
import { swalConfirmDelete, swalToast } from "../../lib/sweetAlert";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface RepairPartItem {
  description: string;
  rate: string;
  makeOther: string;
}

interface RepairInstrumentRecord {
  id: string;
  sysId: number;
  gaugeName: string;
  className: string; // "No Type" | "Digital" | "Vernier" | "Dial"
  make: string;
  rangeFrom: string;
  rangeTo: string;
  leastCount: string;
  otherInfo: string;
  parts: RepairPartItem[];
  created_at?: string;
}

const CLASS_OPTIONS = ["No Type", "Digital", "Vernier", "Dial"];

const GAUGE_OPTIONS_FALLBACK = [
  "35 2 D Height Guage",
  "40 (ILC) Lever Dial..",
  "35 (PT) Plunger Dial",
  "40 Air Gauge Unit",
  "8 Angle Plate",
  "9 Bench Centre",
  "44 BEVEL PROTRACTOR",
  "40 Bore Gauge",
  "40 BORE GAUGE (Inch)",
  "40 BORE GAUGE (MULTI)",
  "31 Caliper",
  "5 Coating Thickness Foils (Shims)",
  "40 Coating Thickness gauge/ DFT METER.",
  "16 Comparator Stand. (FLATNESS)",
  "40 Contact Type Plug Gauge",
  "32 Depth Caliper.",
  "38 Depth Micrometer",
  "10 Dial Snap Gauge",
  "40 Dial Thickness Gauge",
  "44 Digital Angle Gauge",
  "41 Digital Dial Gauge.",
  "38 External Micrometer.",
  "5 Feeler Gauge",
  "1 Flush Pin Gauge",
  "2 FLUSH PIN GAUGE (SNAP TYPE)",
  "1 Flush Pin Gauge (Special )",
  "7 Gap Gauge (ID SETTING MASTER)",
  "36 Height Guage",
  "40 Internal Caliper",
];

const EXPORT_COLUMNS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "gaugeName", label: "GAUGE NAME" },
  { key: "className", label: "CLASS" },
  { key: "make", label: "MAKE" },
  { key: "range", label: "RANGE" },
  { key: "leastCount", label: "LEAST COUNT" },
  { key: "otherInfo", label: "OTHER INFO" },
  { key: "partsSummary", label: "PARTS & CHARGES" },
];

// Inward page UI tokens
const inputCls = (isEdit: boolean) =>
  `w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 ${
    isEdit
      ? "focus:ring-red-600 focus:border-red-600"
      : "focus:ring-[#e85d04] focus:border-[#e85d04]"
  } transition-colors shadow-2xs`;

const tableInputCls = (isEdit: boolean) =>
  `w-full bg-white border border-gray-300 rounded-lg px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 ${
    isEdit
      ? "focus:ring-red-600 focus:border-red-600"
      : "focus:ring-[#e85d04] focus:border-[#e85d04]"
  } transition-colors shadow-2xs font-mono`;

const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

export default function InstrumentRepairPage() {
  const [records, setRecords] = useState<RepairInstrumentRecord[]>([]);
  const [gaugeOptions, setGaugeOptions] = useState<string[]>(GAUGE_OPTIONS_FALLBACK);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Form Mode: null (view only) | "new" (Image 1) | "edit" (Image 2)
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form fields
  const [gaugeName, setGaugeName] = useState<string>("");
  const [className, setClassName] = useState<string>("No Type");
  const [make, setMake] = useState<string>("");
  const [rangeFrom, setRangeFrom] = useState<string>("");
  const [rangeTo, setRangeTo] = useState<string>("");
  const [leastCount, setLeastCount] = useState<string>("");
  const [otherInfo, setOtherInfo] = useState<string>("-");
  const [parts, setParts] = useState<RepairPartItem[]>([
    { description: "", rate: "", makeOther: "" },
  ]);

  // Data table state
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLUMNS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  // ── Load Gauge Options ───────────────────────────────────────────────────────
  useEffect(() => {
    const loadGauges = async () => {
      try {
        const { data } = await supabase
          .from("gauges")
          .select("gauge_name")
          .order("gauge_name", { ascending: true });

        if (data && data.length > 0) {
          const names = Array.from(
            new Set([
              ...GAUGE_OPTIONS_FALLBACK,
              ...data.map((g: any) => g.gauge_name).filter(Boolean),
            ])
          ).sort((a, b) => a.localeCompare(b));
          setGaugeOptions(names);
        }
      } catch (err) {
        console.error("Error loading gauge options:", err);
      }
    };
    loadGauges();
  }, []);

  // ── Fetch Records ────────────────────────────────────────────────────────────
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const [{ data, error }, partsRes] = await Promise.all([
        supabase.from("instrument_repairs").select("*").order("created_at", { ascending: true }),
        supabase.from("instrument_repair_parts").select("*"),
      ]);

      if (error) throw error;

      const partsByRepairId: Record<string, RepairPartItem[]> = {};
      if (!partsRes.error && partsRes.data) {
        (partsRes.data as any[]).forEach(pr => {
          if (!pr.repair_id) return;
          if (!partsByRepairId[pr.repair_id]) partsByRepairId[pr.repair_id] = [];
          partsByRepairId[pr.repair_id].push({
            description: pr.part_description || "",
            rate: pr.rate != null ? String(pr.rate) : "",
            makeOther: pr.make_other || "",
          });
        });
      } else if (partsRes.error && !isMissingSchemaError(partsRes.error)) {
        console.warn("instrument_repair_parts warning:", partsRes.error.message);
      }

      const mapped: RepairInstrumentRecord[] = (data || []).map((row: any, idx: number) => {
        let parsedFault: any = {};
        try {
          if (row.fault_description && row.fault_description.startsWith("{")) {
            parsedFault = JSON.parse(row.fault_description);
          }
        } catch {
          parsedFault = {};
        }

        let parsedParts: RepairPartItem[] = [];
        try {
          if (row.repair_action && row.repair_action.startsWith("[")) {
            parsedParts = JSON.parse(row.repair_action);
          }
        } catch {
          parsedParts = [];
        }

        // CalSoft screenshot row 3 corresponds to ID 3
        const sysId = idx === 0 ? 3 : idx + 3;

        return {
          id: row.id,
          sysId,
          gaugeName: row.equipment_name || "",
          className: row.code_no || "No Type",
          make: row.repaired_by || "",
          rangeFrom: parsedFault.range_from ?? "",
          rangeTo: parsedFault.range_to ?? "",
          leastCount: parsedFault.least_count ?? "",
          otherInfo: parsedFault.other_info ?? row.remark ?? "-",
          parts: partsByRepairId[row.id]?.length
            ? partsByRepairId[row.id]
            : parsedParts.length > 0 ? parsedParts : [
            {
              description: row.fault_description || "",
              rate: String(row.cost || ""),
              makeOther: row.repaired_by || "",
            },
          ],
          created_at: row.created_at,
        };
      });

      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading repair records:", err);
      showNotification("error", err.message || "Failed to load repair records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // ── Form Helpers ─────────────────────────────────────────────────────────────
  const resetForm = () => {
    setGaugeName("");
    setClassName("No Type");
    setMake("");
    setRangeFrom("");
    setRangeTo("");
    setLeastCount("");
    setOtherInfo("-");
    setParts([{ description: "", rate: "", makeOther: "" }]);
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    setFormMode("new");
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleEditClick = (rec: RepairInstrumentRecord) => {
    setEditingId(rec.id);
    setGaugeName(rec.gaugeName);
    setClassName(rec.className || "No Type");
    setMake(rec.make);
    setRangeFrom(rec.rangeFrom);
    setRangeTo(rec.rangeTo);
    setLeastCount(rec.leastCount);
    setOtherInfo(rec.otherInfo);
    setParts(
      rec.parts.length > 0
        ? rec.parts
        : [{ description: "", rate: "", makeOther: "" }]
    );
    setFormMode("edit");
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  // ── Parts Table Management ───────────────────────────────────────────────────
  const handleAddPartRow = () => {
    setParts(prev => [...prev, { description: "", rate: "", makeOther: "" }]);
  };

  const handleRemovePartRow = (index: number) => {
    if (parts.length === 1) {
      setParts([{ description: "", rate: "", makeOther: "" }]);
      return;
    }
    setParts(prev => prev.filter((_, i) => i !== index));
  };

  const handlePartChange = (index: number, field: keyof RepairPartItem, val: string) => {
    setParts(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: val };
      return copy;
    });
  };

  // ── Save New ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!gaugeName.trim()) {
      showNotification("error", "Please select a Gauge Name.");
      return;
    }

    try {
      const totalCost = parts.reduce((acc, p) => acc + (parseFloat(p.rate) || 0), 0);
      const payload = {
        equipment_name: gaugeName.trim(),
        code_no: className,
        repaired_by: make.trim(),
        fault_description: JSON.stringify({
          range_from: rangeFrom.trim(),
          range_to: rangeTo.trim(),
          least_count: leastCount.trim(),
          other_info: otherInfo.trim(),
        }),
        repair_action: JSON.stringify(parts),
        cost: totalCost,
        status: "Active",
        remark: otherInfo.trim(),
      };

      const { data: insRow, error } = await supabase.from("instrument_repairs").insert([payload]).select("id").single();
      if (error) throw error;

      if (insRow?.id && parts.length > 0) {
        const { error: pErr } = await supabase.from("instrument_repair_parts").insert(
          parts.filter(p => p.description.trim()).map(p => ({
            repair_id: insRow.id,
            part_description: p.description.trim(),
            rate: parseFloat(p.rate) || 0,
            make_other: p.makeOther.trim() || null,
          }))
        );
        if (pErr && !isMissingSchemaError(pErr)) console.warn("instrument_repair_parts insert:", pErr.message);
      }

      showNotification("success", "Repair instrument record saved successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error saving repair instrument:", err);
      showNotification("error", err.message || "Failed to save record.");
    }
  };

  // ── Update Existing ──────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!editingId) return;
    if (!gaugeName.trim()) {
      showNotification("error", "Please select a Gauge Name.");
      return;
    }

    try {
      const totalCost = parts.reduce((acc, p) => acc + (parseFloat(p.rate) || 0), 0);
      const payload = {
        equipment_name: gaugeName.trim(),
        code_no: className,
        repaired_by: make.trim(),
        fault_description: JSON.stringify({
          range_from: rangeFrom.trim(),
          range_to: rangeTo.trim(),
          least_count: leastCount.trim(),
          other_info: otherInfo.trim(),
        }),
        repair_action: JSON.stringify(parts),
        cost: totalCost,
        status: "Active",
        remark: otherInfo.trim(),
      };

      const { error } = await supabase
        .from("instrument_repairs")
        .update(payload)
        .eq("id", editingId);

      if (error) throw error;

      const { error: delErr } = await supabase.from("instrument_repair_parts").delete().eq("repair_id", editingId);
      if (!delErr && parts.length > 0) {
        await supabase.from("instrument_repair_parts").insert(
          parts.filter(p => p.description.trim()).map(p => ({
            repair_id: editingId,
            part_description: p.description.trim(),
            rate: parseFloat(p.rate) || 0,
            make_other: p.makeOther.trim() || null,
          }))
        );
      } else if (delErr && !isMissingSchemaError(delErr)) {
        console.warn("instrument_repair_parts update:", delErr.message);
      }

      showNotification("success", "Repair instrument record updated successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Error updating repair instrument:", err);
      showNotification("error", err.message || "Failed to update record.");
    }
  };

  // ── Delete Record ────────────────────────────────────────────────────────────
  const handleDelete = async (id: string, name: string) => {
    if (!(await swalConfirmDelete(`Repair record for "${name}"`))) {
      return;
    }

    try {
      const { error } = await supabase
        .from("instrument_repairs")
        .delete()
        .eq("id", id);

      if (error) throw error;

      swalToast(`Record for "${name}" deleted`, "info");
      showNotification("success", `Record for "${name}" deleted successfully.`);
      if (editingId === id) {
        resetForm();
        setFormMode(null);
      }
      fetchRecords();
    } catch (err: any) {
      console.error("Error deleting record:", err);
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
        r.gaugeName,
        r.className,
        r.make,
        r.rangeFrom,
        r.rangeTo,
        r.leastCount,
        r.otherInfo,
      ].some(val => val.toLowerCase().includes(q))
    );
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // Export dataset
  const exportData = useMemo(() => {
    return filteredRecords.map(r => ({
      sysId: r.sysId,
      gaugeName: r.gaugeName,
      className: r.className,
      make: r.make,
      range: `${r.rangeFrom || "0"} - ${r.rangeTo || "-"}`,
      leastCount: r.leastCount,
      otherInfo: r.otherInfo,
      partsSummary: r.parts
        .map(p => `${p.description} (Rs. ${p.rate})`)
        .filter(Boolean)
        .join("; "),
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

      {/* ── Page Header matching CalSoft ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center shadow-2xs ${
              formMode === "edit"
                ? "border-red-600 text-red-600 bg-red-50/50"
                : "border-[#e85d04] text-[#e85d04] bg-orange-50/50"
            }`}
          >
            <Wrench size={20} />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
              {formMode === "edit" ? "MASTER" : "TABLES"}
            </span>
            <h1 className="text-xl font-bold text-text-primary tracking-tight">
              {formMode === "edit" ? "Modify Repair Instrument" : "Repair Instrument Master"}
            </h1>
          </div>
        </div>

        {/* Top "New" Button (visible in list mode and edit mode) */}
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
          {/* Card Header Banner */}
          <div
            className={`px-5 py-3 text-white font-bold text-xs uppercase flex items-center justify-between tracking-wide rounded-t-xl ${
              formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
            }`}
          >
            <span>
              {formMode === "edit"
                ? "Modify Repair Instrument"
                : "Repair Gauge/ Instrument Master"}
            </span>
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
            {/* Row 1: Guage Name, Class, Make */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
              <div className="md:col-span-6">
                <label className={labelCls}>Guage Name</label>
                <CustomSelect
                  value={gaugeName}
                  onChange={setGaugeName}
                  options={gaugeOptions}
                  placeholder="Select an Option"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>

              <div className="md:col-span-3">
                <label className={labelCls}>Class:</label>
                <CustomSelect
                  value={className}
                  onChange={setClassName}
                  options={CLASS_OPTIONS}
                  placeholder="Select Class"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>

              <div className="md:col-span-3">
                <label className={labelCls}>Make:</label>
                <input
                  type="text"
                  value={make}
                  onChange={e => setMake(e.target.value)}
                  placeholder="e.g. MITUTOYO"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Row 2: Range From, Range to, Least Count */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div>
                <label className={labelCls}>Range From</label>
                <input
                  type="text"
                  value={rangeFrom}
                  onChange={e => setRangeFrom(e.target.value)}
                  placeholder="e.g. 0"
                  className={inputCls(formMode === "edit")}
                />
              </div>
              <div>
                <label className={labelCls}>Range to:</label>
                <input
                  type="text"
                  value={rangeTo}
                  onChange={e => setRangeTo(e.target.value)}
                  placeholder="e.g. 300"
                  className={inputCls(formMode === "edit")}
                />
              </div>
              <div>
                <label className={labelCls}>Least Count:</label>
                <input
                  type="text"
                  value={leastCount}
                  onChange={e => setLeastCount(e.target.value)}
                  placeholder="e.g. 0.01"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Row 3: Other Info */}
            <div>
              <label className={labelCls}>Other Info</label>
              <input
                type="text"
                value={otherInfo}
                onChange={e => setOtherInfo(e.target.value)}
                placeholder="-"
                className={inputCls(formMode === "edit")}
              />
            </div>

            {/* Dynamic Matrix Sub-Table for Parts / Description */}
            <div className="border border-gray-300 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 uppercase tracking-wider text-left border-r border-border w-1/2">
                      DESCRIPTION
                    </th>
                    <th className="px-4 py-2.5 uppercase tracking-wider text-center border-r border-border w-1/6">
                      RATE RS.
                    </th>
                    <th className="px-4 py-2.5 uppercase tracking-wider text-center border-r border-border w-1/4">
                      MAKE/ OTHER
                    </th>
                    <th className="px-3 py-2.5 text-center w-16">
                      <button
                        type="button"
                        onClick={handleAddPartRow}
                        title="Add row"
                        className="inline-flex items-center justify-center w-6 h-6 bg-white/20 hover:bg-white/30 rounded text-white font-bold transition-colors cursor-pointer"
                      >
                        +
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-white">
                  {parts.map((item, idx) => (
                    <tr key={idx} className="hover:bg-surface-subtle/50 transition-colors">
                      {/* Description */}
                      <td className="p-2 border-r border-border">
                        <input
                          type="text"
                          value={item.description}
                          onChange={e => handlePartChange(idx, "description", e.target.value)}
                          placeholder="e.g. Clamping Screw (top screw) M2.5"
                          className={tableInputCls(formMode === "edit")}
                        />
                      </td>

                      {/* Rate Rs. */}
                      <td className="p-2 border-r border-border">
                        <input
                          type="text"
                          value={item.rate}
                          onChange={e => handlePartChange(idx, "rate", e.target.value)}
                          placeholder="e.g. 18"
                          className={`${tableInputCls(formMode === "edit")} text-center`}
                        />
                      </td>

                      {/* Make / Other */}
                      <td className="p-2 border-r border-border">
                        <input
                          type="text"
                          value={item.makeOther}
                          onChange={e => handlePartChange(idx, "makeOther", e.target.value)}
                          placeholder="e.g. Indian"
                          className={`${tableInputCls(formMode === "edit")} text-center`}
                        />
                      </td>

                      {/* Delete Row Action */}
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemovePartRow(idx)}
                          title="Remove item"
                          className="w-7 h-7 inline-flex items-center justify-center text-text-muted hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer text-xs font-bold"
                        >
                          X
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Action Bar */}
            <div className="pt-2 flex items-center gap-3">
              {formMode === "edit" ? (
                <>
                  <button
                    type="button"
                    onClick={handleUpdate}
                    className="px-6 py-2 bg-[#d9534f] hover:bg-[#c9302c] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setFormMode(null);
                    }}
                    className="px-5 py-2 border border-border text-text-secondary hover:text-text-primary hover:bg-surface-subtle text-xs font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-6 py-2 bg-[#e85d04] hover:bg-[#005a91] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setFormMode(null);
                    }}
                    className="px-5 py-2 bg-[#e85d04]/90 hover:bg-[#e85d04] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Data Table Card ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        {/* Table Banner */}
        <div className="bg-[#e85d04] px-5 py-3 text-white font-bold text-xs uppercase tracking-wide">
          <span>DATA TABLE</span>
        </div>

        {/* Toolbar & Search Controls */}
        <div className="p-4 border-b border-border flex flex-col md:flex-row items-center justify-between gap-4 bg-surface-subtle/20 text-xs">
          {/* Entries per page */}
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
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-text-secondary font-medium">entries</span>
          </div>

          {/* Export Toolbar */}
          <ExportToolbar
            data={exportData}
            columns={EXPORT_COLUMNS}
            filename="repair-instruments"
            visibleColumns={visibleCols}
            onVisibilityChange={cols => {
              setVisibleCols(cols);
              setCurrentPage(1);
            }}
          />

          {/* Search Box */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <span className="text-text-secondary font-medium">search:</span>
            <div className="relative flex-1 md:w-56">
              <input
                type="text"
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search instrument..."
                className="w-full bg-white border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
              />
              <Search
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
            </div>
          </div>
        </div>

        {/* The Main Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("sysId") && (
                  <th className="px-3 py-2.5 border-r border-border text-center w-14">
                    ID
                  </th>
                )}
                {visibleCols.includes("gaugeName") && (
                  <th className="px-4 py-2.5 border-r border-border text-left">
                    GAUGE NAME
                  </th>
                )}
                {visibleCols.includes("className") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    CLASS
                  </th>
                )}
                {visibleCols.includes("make") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    MAKE
                  </th>
                )}
                {visibleCols.includes("range") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    RANGE
                  </th>
                )}
                {visibleCols.includes("leastCount") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    LEAST COUNT
                  </th>
                )}
                {visibleCols.includes("otherInfo") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    OTHER INFO
                  </th>
                )}
                {visibleCols.includes("partsSummary") && (
                  <th className="px-4 py-2.5 border-r border-border text-left">
                    PARTS & CHARGES
                  </th>
                )}
                <th className="px-4 py-2.5 text-center w-28">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white">
              {loading ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-6 py-10 text-center text-text-muted">
                    <div className="flex items-center justify-center gap-2">
                      <span className="w-4 h-4 border-2 border-[#e85d04] border-t-transparent rounded-full animate-spin" />
                      <span>Loading repair instruments...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-6 py-10 text-center text-text-muted">
                    No repair instruments registered yet. Click "+ New" above to add.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r, idx) => (
                  <tr
                    key={r.id}
                    className={`hover:bg-orange-50/40 transition-colors ${
                      editingId === r.id
                        ? "bg-red-50/50"
                        : idx % 2 === 1
                        ? "bg-surface-subtle/30"
                        : "bg-white"
                    }`}
                  >
                    {visibleCols.includes("sysId") && (
                      <td className="px-3 py-2.5 text-center font-mono font-medium text-text-secondary border-r border-border">
                        {r.sysId}
                      </td>
                    )}
                    {visibleCols.includes("gaugeName") && (
                      <td className="px-4 py-2.5 font-semibold text-text-primary border-r border-border">
                        {r.gaugeName}
                      </td>
                    )}
                    {visibleCols.includes("className") && (
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-surface-subtle border border-border">
                          {r.className}
                        </span>
                      </td>
                    )}
                    {visibleCols.includes("make") && (
                      <td className="px-3 py-2.5 text-center font-medium text-text-primary border-r border-border">
                        {r.make || "-"}
                      </td>
                    )}
                    {visibleCols.includes("range") && (
                      <td className="px-3 py-2.5 text-center font-mono text-text-secondary border-r border-border">
                        {r.rangeFrom || "0"} - {r.rangeTo || "-"}
                      </td>
                    )}
                    {visibleCols.includes("leastCount") && (
                      <td className="px-3 py-2.5 text-center font-mono text-text-secondary border-r border-border">
                        {r.leastCount || "-"}
                      </td>
                    )}
                    {visibleCols.includes("otherInfo") && (
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        {r.otherInfo || "-"}
                      </td>
                    )}
                    {visibleCols.includes("partsSummary") && (
                      <td className="px-4 py-2.5 text-text-secondary border-r border-border">
                        <div className="space-y-1">
                          {r.parts.map((p, pIdx) => (
                            <div key={pIdx} className="text-[11px] flex items-center justify-between gap-2">
                              <span className="font-medium text-text-primary">{p.description}</span>
                              {p.rate && (
                                <span className="text-[#e85d04] font-semibold font-mono">
                                  ₹{p.rate}
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-center">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleEditClick(r)}
                          className="px-3 py-1 bg-[#e85d04] hover:bg-[#005a91] text-white text-[11px] font-semibold rounded transition-colors cursor-pointer shadow-2xs"
                        >
                          Modify
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id, r.gaugeName)}
                          className="text-text-muted hover:text-red-600 transition-colors p-1 cursor-pointer"
                          title="Delete record"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-5 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary bg-surface-subtle/10">
          <span>
            Showing {filteredRecords.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filteredRecords.length)} of {filteredRecords.length}{" "}
            entries
          </span>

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
        </div>
      </div>
    </motion.div>
  );
}
