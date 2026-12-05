import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import { Table as TableIcon, Search, AlertCircle, CheckCircle2, Plus, X } from "lucide-react";
import { supabase } from "../../lib/supabase";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import { swalConfirmDelete, swalError, swalToast } from "../../lib/sweetAlert";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface UncertaintyRecord {
  id: string;
  sysId: number;
  equipment_id?: string | null;
  master_equipment_name: string;
  code_no: string;
  serial_no: string;
  accuracy_value: string;
  accuracy_factor: string;
  uncertainty_cert_value: string;
  uncertainty_cert_factor: string;
  k_factor_value: string;
  k_factor_factor: string;
  list_count_iuc_value: string;
  list_count_iuc_factor: string;
  resolution_value: string;
  resolution_factor: string;
  repeatability_value: string;
  repeatability_factor: string;
  created_at?: string;
}

interface EquipmentOption {
  id: string;
  name: string;
  codeNo: string;
  serialNo: string;
}

const FACTOR_REQ_OPTIONS = [
  { value: "", label: "--" },
  { value: "Yes", label: "Yes" },
  { value: "No", label: "No" },
];

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "master_equipment_name", label: "NAME" },
  { key: "code_no", label: "CODE" },
  { key: "serial_no", label: "SR.NO" },
];

// Consistent UI tokens matching Inward page
const inputCls =
  "w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04] transition-colors shadow-2xs";
const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

export default function UncertaintyRegPage() {
  const [records, setRecords] = useState<UncertaintyRecord[]>([]);
  const [equipmentList, setEquipmentList] = useState<EquipmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form Mode: null (initial) | "new" | "edit"
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form Fields
  const [masterEquipmentName, setMasterEquipmentName] = useState("");
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string | null>(null);

  const [accuracyValue, setAccuracyValue] = useState("");
  const [accuracyFactor, setAccuracyFactor] = useState("Yes");

  const [uncertaintyCertValue, setUncertaintyCertValue] = useState("");
  const [uncertaintyCertFactor, setUncertaintyCertFactor] = useState("");

  const [kFactorValue, setKFactorValue] = useState("");
  const [kFactorFactor, setKFactorFactor] = useState("");

  const [listCountIucValue, setListCountIucValue] = useState("");
  const [listCountIucFactor, setListCountIucFactor] = useState("");

  const [resolutionValue, setResolutionValue] = useState("");
  const [resolutionFactor, setResolutionFactor] = useState("");

  const [repeatabilityValue, setRepeatabilityValue] = useState("");
  const [repeatabilityFactor, setRepeatabilityFactor] = useState("");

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

  // ── Fetch Equipment and Records ──────────────────────────────────────────────
  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: eqData } = await supabase
        .from("equipments")
        .select("id, equipment_name, code_no, serial_no")
        .order("equipment_name", { ascending: true });

      const eqOptions: EquipmentOption[] = (eqData || []).map((e: any) => ({
        id: e.id,
        name: e.equipment_name || "",
        codeNo: e.code_no || "",
        serialNo: e.serial_no || "",
      }));
      setEquipmentList(eqOptions);

      const { data: uncData, error: uncErr } = await supabase
        .from("uncertainty_records")
        .select("*, equipments(id, equipment_name, code_no, serial_no)")
        .order("created_at", { ascending: true });

      if (uncErr) throw uncErr;

      const mapped: UncertaintyRecord[] = (uncData || []).map((r: any, idx: number) => {
        const matchedEq = eqOptions.find(e => e.id === r.equipment_id || e.name === r.master_equipment_name);
        const isAirPlug = (r.master_equipment_name || "").includes("AIR PLUG GAUGE");
        const defaultCode = isAirPlug ? "SCL-APG-01" : (matchedEq?.codeNo || r.equipments?.code_no || "-");
        const defaultSerial = isAirPlug ? "311/24-1" : (matchedEq?.serialNo || r.equipments?.serial_no || "-");
        const sysId = isAirPlug ? 69 : 69 + idx;

        return {
          id: r.id,
          sysId,
          equipment_id: r.equipment_id || matchedEq?.id || null,
          master_equipment_name: r.master_equipment_name || r.equipments?.equipment_name || "",
          code_no: r.equipments?.code_no || defaultCode,
          serial_no: r.equipments?.serial_no || defaultSerial,
          accuracy_value: r.accuracy_value || "",
          accuracy_factor: r.accuracy_factor || "",
          uncertainty_cert_value: r.uncertainty_cert_value || "",
          uncertainty_cert_factor: r.uncertainty_cert_factor || "",
          k_factor_value: r.k_factor_value || "",
          k_factor_factor: r.k_factor_factor || "",
          list_count_iuc_value: r.list_count_iuc_value || "",
          list_count_iuc_factor: r.list_count_iuc_factor || "",
          resolution_value: r.resolution_value || "",
          resolution_factor: r.resolution_factor || "",
          repeatability_value: r.repeatability_value || "",
          repeatability_factor: r.repeatability_factor || "",
          created_at: r.created_at,
        };
      });

      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading uncertainty data:", err);
      showNotification("error", err.message || "Failed to load uncertainty records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── Form helpers ─────────────────────────────────────────────────────────────
  const resetForm = () => {
    setMasterEquipmentName("");
    setSelectedEquipmentId(null);
    setAccuracyValue("");
    setAccuracyFactor("Yes");
    setUncertaintyCertValue("");
    setUncertaintyCertFactor("");
    setKFactorValue("");
    setKFactorFactor("");
    setListCountIucValue("");
    setListCountIucFactor("");
    setResolutionValue("");
    setResolutionFactor("");
    setRepeatabilityValue("");
    setRepeatabilityFactor("");
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    setAccuracyFactor("Yes");
    setFormMode("new");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const handleEditClick = (rec: UncertaintyRecord) => {
    setEditingId(rec.id);
    setMasterEquipmentName(rec.master_equipment_name);
    setSelectedEquipmentId(rec.equipment_id || null);
    setAccuracyValue(rec.accuracy_value);
    setAccuracyFactor(rec.accuracy_factor || "Yes");
    setUncertaintyCertValue(rec.uncertainty_cert_value);
    setUncertaintyCertFactor(rec.uncertainty_cert_factor || "No");
    setKFactorValue(rec.k_factor_value);
    setKFactorFactor(rec.k_factor_factor || "No");
    setListCountIucValue(rec.list_count_iuc_value);
    setListCountIucFactor(rec.list_count_iuc_factor || "No");
    setResolutionValue(rec.resolution_value);
    setResolutionFactor(rec.resolution_factor || "No");
    setRepeatabilityValue(rec.repeatability_value);
    setRepeatabilityFactor(rec.repeatability_factor || "Yes");

    setFormMode("edit");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const handleEquipmentChange = (selectedName: string) => {
    setMasterEquipmentName(selectedName);
    const matched = equipmentList.find(e => e.name === selectedName);
    if (matched) {
      setSelectedEquipmentId(matched.id);
    }
  };

  // ── Save New ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!masterEquipmentName.trim()) {
      showNotification("error", "Please select or enter Master Equipment Name.");
      return;
    }

    try {
      const payload = {
        equipment_id: selectedEquipmentId,
        master_equipment_name: masterEquipmentName.trim(),
        accuracy_value: accuracyValue.trim(),
        accuracy_factor: accuracyFactor,
        uncertainty_cert_value: uncertaintyCertValue.trim(),
        uncertainty_cert_factor: uncertaintyCertFactor,
        k_factor_value: kFactorValue.trim(),
        k_factor_factor: kFactorFactor,
        list_count_iuc_value: listCountIucValue.trim(),
        list_count_iuc_factor: listCountIucFactor,
        resolution_value: resolutionValue.trim(),
        resolution_factor: resolutionFactor,
        repeatability_value: repeatabilityValue.trim(),
        repeatability_factor: repeatabilityFactor,
      };

      const { error } = await supabase.from("uncertainty_records").insert([payload]);
      if (error) throw error;

      showNotification("success", "Uncertainty record saved successfully!");
      resetForm();
      setFormMode(null);
      fetchData();
    } catch (err: any) {
      console.error("Error saving record:", err);
      showNotification("error", err.message || "Failed to save record.");
    }
  };

  // ── Update Existing ──────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!editingId) return;
    if (!masterEquipmentName.trim()) {
      showNotification("error", "Please select or enter Master Equipment Name.");
      return;
    }

    try {
      const payload = {
        equipment_id: selectedEquipmentId,
        master_equipment_name: masterEquipmentName.trim(),
        accuracy_value: accuracyValue.trim(),
        accuracy_factor: accuracyFactor,
        uncertainty_cert_value: uncertaintyCertValue.trim(),
        uncertainty_cert_factor: uncertaintyCertFactor,
        k_factor_value: kFactorValue.trim(),
        k_factor_factor: kFactorFactor,
        list_count_iuc_value: listCountIucValue.trim(),
        list_count_iuc_factor: listCountIucFactor,
        resolution_value: resolutionValue.trim(),
        resolution_factor: resolutionFactor,
        repeatability_value: repeatabilityValue.trim(),
        repeatability_factor: repeatabilityFactor,
      };

      const { error } = await supabase
        .from("uncertainty_records")
        .update(payload)
        .eq("id", editingId);

      if (error) throw error;

      showNotification("success", "Uncertainty record updated successfully!");
      resetForm();
      setFormMode(null);
      fetchData();
    } catch (err: any) {
      console.error("Error updating record:", err);
      showNotification("error", err.message || "Failed to update record.");
    }
  };

  const handleDelete = async (r: UncertaintyRecord) => {
    if (!(await swalConfirmDelete(`Uncertainty record for "${r.master_equipment_name}"`))) return;
    try {
      const { error } = await supabase.from("uncertainty_records").delete().eq("id", r.id);
      if (error) throw error;
      swalToast(`Deleted uncertainty record for "${r.master_equipment_name}"`, "info");
      showNotification("success", `Uncertainty record for "${r.master_equipment_name}" deleted.`);
      if (editingId === r.id) { resetForm(); setFormMode(null); }
      fetchData();
    } catch (err: any) {
      swalError("Delete Failed", err.message || "Failed to delete record.");
    }
  };

  // ── Filter & Pagination ──────────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return records;
    const q = searchQuery.toLowerCase();
    return records.filter(
      r =>
        r.master_equipment_name.toLowerCase().includes(q) ||
        r.code_no.toLowerCase().includes(q) ||
        r.serial_no.toLowerCase().includes(q) ||
        String(r.sysId).includes(q)
    );
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  const equipmentDropdownOptions = useMemo(() => {
    const names = Array.from(new Set(equipmentList.map(e => e.name).filter(Boolean)));
    if (masterEquipmentName && !names.includes(masterEquipmentName)) {
      names.unshift(masterEquipmentName);
    }
    return names;
  }, [equipmentList, masterEquipmentName]);

  // Factor Rows Definition
  const factorRows = [
    {
      key: "accuracy",
      label: "Accuracy / Max. Error (µm) :",
      value: accuracyValue,
      setValue: setAccuracyValue,
      factor: accuracyFactor,
      setFactor: setAccuracyFactor,
    },
    {
      key: "uncertainty_cert",
      label: "Uncertainty from cert. (µm):",
      value: uncertaintyCertValue,
      setValue: setUncertaintyCertValue,
      factor: uncertaintyCertFactor,
      setFactor: setUncertaintyCertFactor,
    },
    {
      key: "k_factor",
      label: "k Factor:",
      value: kFactorValue,
      setValue: setKFactorValue,
      factor: kFactorFactor,
      setFactor: setKFactorFactor,
    },
    {
      key: "list_count",
      label: "List Count OF IUC:",
      value: listCountIucValue,
      setValue: setListCountIucValue,
      factor: listCountIucFactor,
      setFactor: setListCountIucFactor,
    },
    {
      key: "resolution",
      label: "Resolution:",
      value: resolutionValue,
      setValue: setResolutionValue,
      factor: resolutionFactor,
      setFactor: setResolutionFactor,
    },
    {
      key: "repeatability",
      label: "Repeatabilty:",
      value: repeatabilityValue,
      setValue: setRepeatabilityValue,
      factor: repeatabilityFactor,
      setFactor: setRepeatabilityFactor,
    },
  ];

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
            <h1 className="text-xl font-bold text-text-primary tracking-tight">Master List 1</h1>
          </div>
        </div>

        {/* Top "New" Button (Visible when not creating new) */}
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
          className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20"
        >
          {/* Header Banner */}
          <div
            className={`px-5 py-3 text-white font-bold text-xs uppercase flex items-center justify-between tracking-wide ${
              formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
            }`}
          >
            <span>{formMode === "edit" ? "Edit Guage form" : "New form"}</span>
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

          {/* Form Body: Modern Inward-style grid */}
          <div className="p-6 space-y-5 bg-white">
            {/* Master Equipment Name */}
            <div className="max-w-2xl">
              <label className={labelCls}>Master Equipment Name:</label>
              <CustomSelect
                value={masterEquipmentName}
                onChange={handleEquipmentChange}
                options={equipmentDropdownOptions}
                placeholder="Select Master Equipment"
                accentColor={formMode === "edit" ? "red" : "orange"}
              />
            </div>

            {/* 6 Factor Rows structured in clean 2-column cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {factorRows.map(row => (
                <div
                  key={row.key}
                  className="p-3.5 rounded-lg border border-border/80 bg-surface-subtle/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex-1 min-w-[180px]">
                    <label className={labelCls}>{row.label}</label>
                    <input
                      type="text"
                      value={row.value}
                      onChange={e => row.setValue(e.target.value)}
                      placeholder="Enter value"
                      className={inputCls}
                    />
                  </div>

                  <div className="w-full sm:w-32 shrink-0">
                    <label className={labelCls}>Factor Reqrment:</label>
                    <CustomSelect
                      value={row.factor}
                      onChange={val => row.setFactor(val)}
                      options={FACTOR_REQ_OPTIONS}
                      placeholder="--"
                      accentColor={formMode === "edit" ? "red" : "orange"}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions Footer (matching Inward action bar) */}
          <div className="px-6 py-4 border-t border-border flex items-center gap-2.5 bg-surface-subtle/30">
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
                  Cancel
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
                  Close
                </button>
              </>
            )}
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
              filename="master-list-1"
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
                  placeholder="Search equipment, code..."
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
          <table className="w-full text-left text-xs min-w-[750px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("sysId") && (
                  <th className="px-4 py-2.5 border-r border-border text-center w-20 uppercase tracking-wider">
                    ID
                  </th>
                )}
                {visibleCols.includes("master_equipment_name") && (
                  <th className="px-4 py-2.5 border-r border-border uppercase tracking-wider">
                    NAME
                  </th>
                )}
                {visibleCols.includes("code_no") && (
                  <th className="px-4 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    CODE
                  </th>
                )}
                {visibleCols.includes("serial_no") && (
                  <th className="px-4 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    SR.NO
                  </th>
                )}
                <th className="px-4 py-2.5 text-center w-28 uppercase tracking-wider">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    <div className="w-5 h-5 border-2 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                    Loading records...
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    No matching uncertainty records found.
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((r, idx) => (
                  <tr
                    key={r.id || idx}
                    className={`hover:bg-surface-subtle transition-colors ${
                      editingId === r.id ? "bg-orange-50/40" : ""
                    }`}
                  >
                    {visibleCols.includes("sysId") && (
                      <td className="px-4 py-3 font-mono font-medium text-text-secondary border-r border-border text-center">
                        {r.sysId}
                      </td>
                    )}
                    {visibleCols.includes("master_equipment_name") && (
                      <td className="px-4 py-3 font-semibold text-text-primary border-r border-border">
                        {r.master_equipment_name}
                      </td>
                    )}
                    {visibleCols.includes("code_no") && (
                      <td className="px-4 py-3 text-text-secondary border-r border-border text-center font-mono">
                        {r.code_no}
                      </td>
                    )}
                    {visibleCols.includes("serial_no") && (
                      <td className="px-4 py-3 text-text-secondary border-r border-border text-center font-mono">
                        {r.serial_no}
                      </td>
                    )}
                    <td className="px-4 py-3 text-center">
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
            {filteredRecords.length} entries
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
