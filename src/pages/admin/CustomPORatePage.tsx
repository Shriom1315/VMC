import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  FileText,
  Search,
  Plus,
  Trash2,
  AlertCircle,
  CheckCircle2,
  X,
  Edit2,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import CustomSelect from "../../components/CustomSelect";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CustomPORate {
  id: string;
  partyName: string;
  gaugeType: string;
  processType: string;
  calibType: string;
  repairRate: number;
  calibRate: number;
  discountPercent: number;
  effectiveFrom: string;
  remark: string;
}

const GAUGE_TYPES = [
  "OD Limit Gauge", "ID Limit Gauge", "Plain Plug Gauge", "Plain Ring Gauge",
  "Thread Plug Gauge", "Thread Ring Gauge", "Taper Plug Gauge", "Taper Ring Gauge",
  "Dial Indicator", "Vernier Caliper", "Micrometer", "Height Gauge",
  "Depth Micrometer", "Bore Gauge", "Comparator Stand", "Angle Plate",
  "V Block", "Master Ring", "Digital Dial Gauge", "External Micrometer",
  "Air Gauge", "CMM", "Surface Plate", "Torque Wrench", "Pressure Gauge",
];

const PROCESS_TYPES = ["Calibration", "Repair", "Repair & Calibration"];
const CALIB_TYPES = ["NABL", "Non-NABL", "ILC"];

const COLUMNS: ColumnDef[] = [
  { key: "partyName", label: "PARTY" },
  { key: "gaugeType", label: "GAUGE TYPE" },
  { key: "processType", label: "PROCESS" },
  { key: "calibType", label: "CALIB. TYPE" },
  { key: "repairRate", label: "REPAIR (₹)" },
  { key: "calibRate", label: "CALIB. (₹)" },
  { key: "discountPercent", label: "DISCOUNT %" },
  { key: "effectiveFrom", label: "EFFECTIVE FROM" },
];

export default function CustomPORatePage() {
  const [records, setRecords] = useState<CustomPORate[]>([]);
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [visibleCols, setVisibleCols] = useState(COLUMNS.map(c => c.key));
  const [loading, setLoading] = useState(true);
  const [partyNames, setPartyNames] = useState<string[]>([]);
  const [partyList, setPartyList] = useState<{ id: string; name: string }[]>([]);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form
  const [partyName, setPartyName] = useState("");
  const [gaugeType, setGaugeType] = useState(GAUGE_TYPES[0]);
  const [processType, setProcessType] = useState("Calibration");
  const [calibType, setCalibType] = useState("NABL");
  const [repairRate, setRepairRate] = useState("");
  const [calibRate, setCalibRate] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [remark, setRemark] = useState("");

  const formRef = useRef<HTMLDivElement>(null);

  const showNotification = (type: "success" | "error", text: string) => {
    setNotification({ type, text });
    setTimeout(() => setNotification(null), 4000);
  };

  const [standardRates, setStandardRates] = useState<{ id: string; gauge_type: string; calib_rate: number; repair_rate: number }[]>([]);

  const fetchStandardRates = async () => {
    const { data } = await supabase.from("rates").select("id, gauge_type, calib_rate, repair_rate");
    setStandardRates((data ?? []) as any[]);
  };
  const fetchRecords = async () => {
    setLoading(true);
    try {
      const { data, error: err } = await supabase
        .from("custom_po_rates")
        .select("*, parties(id, name)")
        .order("id");

      if (err) throw err;

      setRecords(
        (data ?? []).map((r: any) => ({
          id: r.id,
          partyName: r.parties?.name ?? r.party_name ?? "",
          gaugeType: r.gauge_type ?? "",
          processType: r.process_type ?? "",
          calibType: r.calib_type ?? "",
          repairRate: Number(r.repair_rate ?? 0),
          calibRate: Number(r.calib_rate ?? 0),
          discountPercent: Number(r.discount_percent ?? 0),
          effectiveFrom: r.effective_from ?? "",
          remark: r.remark ?? "",
        }))
      );
    } catch (err: any) {
      console.error("Fetch error:", err);
      showNotification("error", err.message || "Failed to load custom PO rates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
    fetchStandardRates();
    supabase
      .from("parties")
      .select("id, name")
      .order("name")
      .then(({ data }) => {
        const list = data ?? [];
        setPartyList(list);
        const names = list.map((p: any) => p.name).filter(Boolean);
        setPartyNames(names);
        if (names.length > 0 && !partyName) setPartyName(names[0]);
      });
  }, []);

  const resetForm = () => {
    setPartyName(partyNames[0] || "");
    setGaugeType(GAUGE_TYPES[0]);
    setProcessType("Calibration");
    setCalibType("NABL");
    setRepairRate("");
    setCalibRate("");
    setDiscountPercent("");
    setEffectiveFrom(new Date().toISOString().split("T")[0]);
    setRemark("");
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    setFormMode("new");
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleEdit = (r: CustomPORate) => {
    setEditingId(r.id);
    setPartyName(r.partyName);
    setGaugeType(r.gaugeType);
    setProcessType(r.processType);
    setCalibType(r.calibType);
    setRepairRate(String(r.repairRate));
    setCalibRate(String(r.calibRate));
    setDiscountPercent(String(r.discountPercent));
    setEffectiveFrom(r.effectiveFrom);
    setRemark(r.remark);
    setFormMode("edit");
    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const getStdRateForGauge = (gt: string) =>
    standardRates.find(r => (r.gauge_type || "").toLowerCase() === (gt || "").toLowerCase());

  const handleCalibRateChange = (val: string) => {
    setCalibRate(val);
    const std = getStdRateForGauge(gaugeType);
    const num = parseFloat(val);
    if (std && std.calib_rate > 0 && !isNaN(num)) {
      const disc = ((1 - num / std.calib_rate) * 100).toFixed(1);
      setDiscountPercent(disc);
    }
  };

  const handleDiscountChange = (val: string) => {
    setDiscountPercent(val);
    const std = getStdRateForGauge(gaugeType);
    const d = parseFloat(val);
    if (std && std.calib_rate > 0 && !isNaN(d)) {
      const net = (std.calib_rate * (1 - d / 100)).toFixed(2);
      setCalibRate(net);
    }
  };

  const buildPayload = (includeRateId = true) => {
    const matched = partyList.find(p => p.name === partyName);
    const matchedRate = getStdRateForGauge(gaugeType);
    return {
      party_id: matched?.id ?? null,
      party_name: partyName,
      ...(includeRateId && matchedRate?.id ? { rate_id: matchedRate.id } : {}),
      gauge_type: gaugeType,
      process_type: processType,
      calib_type: calibType,
      repair_rate: parseFloat(repairRate) || 0,
      calib_rate: parseFloat(calibRate) || 0,
      discount_percent: parseFloat(discountPercent) || 0,
      effective_from: effectiveFrom || null,
      remark,
    };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyName.trim()) {
      showNotification("error", "Party is required.");
      return;
    }

    try {
      let { error: err } = await supabase.from("custom_po_rates").insert(buildPayload(true));
      if (err) {
        ({ error: err } = await supabase.from("custom_po_rates").insert(buildPayload(false)));
      }
      if (err) throw err;

      showNotification("success", "Custom PO Rate saved successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Save error:", err);
      showNotification("error", err.message || "Failed to save rate.");
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;

    try {
      let { error: err } = await supabase.from("custom_po_rates").update(buildPayload(true)).eq("id", editingId);
      if (err) {
        ({ error: err } = await supabase.from("custom_po_rates").update(buildPayload(false)).eq("id", editingId));
      }
      if (err) throw err;

      showNotification("success", "Custom PO Rate updated successfully!");
      resetForm();
      setFormMode(null);
      fetchRecords();
    } catch (err: any) {
      console.error("Update error:", err);
      showNotification("error", err.message || "Failed to update rate.");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    try {
      const { error: err } = await supabase.from("custom_po_rates").delete().eq("id", id);
      if (err) throw err;

      showNotification("success", `Rate record for "${name}" deleted.`);
      setDeleteConfirmId(null);
      if (editingId === id) {
        resetForm();
        setFormMode(null);
      }
      fetchRecords();
    } catch (err: any) {
      console.error("Delete error:", err);
      showNotification("error", err.message || "Failed to delete rate.");
    }
  };

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(r =>
      [r.partyName, r.gaugeType, r.processType, r.calibType, r.remark].some(v =>
        (v ?? "").toLowerCase().includes(q)
      )
    );
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filtered.map(r => ({
      partyName: r.partyName,
      gaugeType: r.gaugeType,
      processType: r.processType,
      calibType: r.calibType,
      repairRate: r.repairRate,
      calibRate: r.calibRate,
      discountPercent: r.discountPercent,
      effectiveFrom: r.effectiveFrom,
    }));
  }, [filtered]);

  const inputCls = (isEdit: boolean) =>
    `w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 ${
      isEdit ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
    } transition-colors shadow-2xs`;

  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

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

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-full border-2 flex items-center justify-center shadow-2xs ${
              formMode === "edit"
                ? "border-red-600 text-red-600 bg-red-50/50"
                : "border-[#e85d04] text-[#e85d04] bg-orange-50/50"
            }`}
          >
            <FileText size={20} />
          </div>
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">
              TABLES
            </span>
            <h1 className="text-xl font-bold text-text-primary tracking-tight">
              Custom PO Rate Master
            </h1>
          </div>
        </div>

        {formMode !== "new" && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus size={15} />
            <span>New</span>
          </button>
        )}
      </div>

      {/* ── Form Card (New: #e85d04 | Edit: #d9534f) ── */}
      {formMode && (
        <div
          ref={formRef}
          className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20 animate-fadeIn"
        >
          <div
            className={`px-5 py-3 text-white font-bold text-xs uppercase flex items-center justify-between tracking-wide rounded-t-xl ${
              formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
            }`}
          >
            <span>{formMode === "edit" ? "Edit Custom Rate form" : "New Custom Rate form"}</span>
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

          <form onSubmit={formMode === "edit" ? handleUpdate : handleSave} className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className={labelCls}>Party</label>
                <CustomSelect
                  value={partyName}
                  onChange={setPartyName}
                  options={partyNames}
                  placeholder="Select Party"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>

              <div>
                <label className={labelCls}>Gauge Type</label>
                <CustomSelect
                  value={gaugeType}
                  onChange={(gt) => {
                    setGaugeType(gt);
                    const std = getStdRateForGauge(gt);
                    if (std) {
                      setRepairRate(String(std.repair_rate || 0));
                      setCalibRate(String(std.calib_rate || 0));
                      setDiscountPercent("0");
                    }
                  }}
                  options={GAUGE_TYPES}
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>

              <div>
                <label className={labelCls}>Process Type</label>
                <CustomSelect
                  value={processType}
                  onChange={setProcessType}
                  options={PROCESS_TYPES}
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>

              <div>
                <label className={labelCls}>Calibration Type</label>
                <CustomSelect
                  value={calibType}
                  onChange={setCalibType}
                  options={CALIB_TYPES}
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className={labelCls}>Repair Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={repairRate}
                  onChange={e => setRepairRate(e.target.value)}
                  placeholder="0.00"
                  className={inputCls(formMode === "edit")}
                />
              </div>

              <div>
                <label className={labelCls}>Calibration Rate (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={calibRate}
                  onChange={e => handleCalibRateChange(e.target.value)}
                  placeholder="0.00"
                  className={inputCls(formMode === "edit")}
                />
              </div>

              <div>
                <label className={labelCls}>Discount %</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={discountPercent}
                  onChange={e => handleDiscountChange(e.target.value)}
                  placeholder="0.0"
                  className={inputCls(formMode === "edit")}
                />
              </div>

              <div>
                <label className={labelCls}>Effective From</label>
                <input
                  type="date"
                  value={effectiveFrom}
                  onChange={e => setEffectiveFrom(e.target.value)}
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Remark</label>
              <input
                type="text"
                value={remark}
                onChange={e => setRemark(e.target.value)}
                placeholder="Optional notes or PO reference..."
                className={inputCls(formMode === "edit")}
              />
            </div>

            <div className="pt-2 flex items-center gap-3">
              {formMode === "edit" ? (
                <>
                  <button
                    type="submit"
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
                    type="submit"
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
          </form>
        </div>
      )}

      {/* ── Table Card ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] px-5 py-3 text-white font-bold text-xs uppercase tracking-wide flex items-center justify-between">
          <span>DATA TABLE</span>
          <span className="text-[11px] font-normal text-white/80">
            Total: {records.length} custom rates
          </span>
        </div>

        <div className="p-4 border-b border-border flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-surface-subtle/20 text-xs">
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

          <ExportToolbar
            data={exportData}
            columns={COLUMNS}
            filename="custom-po-rates"
            visibleColumns={visibleCols}
            onVisibilityChange={cols => {
              setVisibleCols(cols);
              setCurrentPage(1);
            }}
          />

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
                placeholder="Search party or gauge..."
                className="w-full bg-white border border-gray-300 rounded-lg pl-3 pr-8 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
              />
              <Search
                size={14}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("partyName") && (
                  <th className="px-4 py-2.5 border-r border-border text-left">
                    PARTY
                  </th>
                )}
                {visibleCols.includes("gaugeType") && (
                  <th className="px-4 py-2.5 border-r border-border text-left">
                    GAUGE TYPE
                  </th>
                )}
                {visibleCols.includes("processType") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    PROCESS
                  </th>
                )}
                {visibleCols.includes("calibType") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    CALIB. TYPE
                  </th>
                )}
                {visibleCols.includes("repairRate") && (
                  <th className="px-3 py-2.5 border-r border-border text-center font-mono">
                    REPAIR (₹)
                  </th>
                )}
                {visibleCols.includes("calibRate") && (
                  <th className="px-3 py-2.5 border-r border-border text-center font-mono">
                    CALIB. (₹)
                  </th>
                )}
                {visibleCols.includes("discountPercent") && (
                  <th className="px-3 py-2.5 border-r border-border text-center font-mono">
                    DISCOUNT %
                  </th>
                )}
                {visibleCols.includes("effectiveFrom") && (
                  <th className="px-3 py-2.5 border-r border-border text-center">
                    EFFECTIVE FROM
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
                      <span>Loading custom PO rates...</span>
                    </div>
                  </td>
                </tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-6 py-10 text-center text-text-muted">
                    No custom rates registered yet. Click "+ New" above to add.
                  </td>
                </tr>
              ) : (
                paginated.map((r, idx) => (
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
                    {visibleCols.includes("partyName") && (
                      <td className="px-4 py-2.5 font-semibold text-text-primary border-r border-border uppercase">
                        {r.partyName}
                      </td>
                    )}
                    {visibleCols.includes("gaugeType") && (
                      <td className="px-4 py-2.5 text-text-primary border-r border-border">
                        {r.gaugeType}
                      </td>
                    )}
                    {visibleCols.includes("processType") && (
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-surface-subtle border border-border">
                          {r.processType}
                        </span>
                      </td>
                    )}
                    {visibleCols.includes("calibType") && (
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-orange-50 text-[#e85d04] border border-orange-200">
                          {r.calibType}
                        </span>
                      </td>
                    )}
                    {visibleCols.includes("repairRate") && (
                      <td className="px-3 py-2.5 text-center font-mono text-text-primary border-r border-border font-medium">
                        ₹{r.repairRate.toFixed(2)}
                      </td>
                    )}
                    {visibleCols.includes("calibRate") && (
                      <td className="px-3 py-2.5 text-center font-mono text-text-primary border-r border-border font-medium">
                        ₹{r.calibRate.toFixed(2)}
                      </td>
                    )}
                    {visibleCols.includes("discountPercent") && (
                      <td className="px-3 py-2.5 text-center font-mono text-green-700 font-semibold border-r border-border">
                        {r.discountPercent}%
                      </td>
                    )}
                    {visibleCols.includes("effectiveFrom") && (
                      <td className="px-3 py-2.5 text-center text-text-secondary border-r border-border">
                        {r.effectiveFrom || "-"}
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-center">
                      <div className="inline-flex items-center gap-2 justify-center">
                        <button
                          type="button"
                          onClick={() => handleEdit(r)}
                          className="px-3 py-1 bg-[#e85d04] hover:bg-[#005a91] text-white text-[11px] font-semibold rounded transition-colors cursor-pointer shadow-2xs"
                        >
                          Edit
                        </button>
                        {deleteConfirmId === r.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(r.id, r.partyName)}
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
                            title="Delete custom rate"
                            className="p-1 text-text-muted hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-text-secondary bg-surface-subtle/10">
          <span>
            Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} entries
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
