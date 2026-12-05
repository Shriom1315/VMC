import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  RefreshCw,
  Printer,
  ArrowLeft,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import CustomSelect from "../../components/CustomSelect";
import { isDateRangeValid } from "../../lib/validators";
import { swalConfirmDelete, swalError, swalToast, swalWarning } from "../../lib/sweetAlert";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface RangeRow {
  range: string;
  maxPermissibleError: string;
  uncertainty: string;
}

interface EquipmentHistory {
  id: string;
  sysId: number;
  equipmentId?: string | null;
  masterEquipmentName: string;
  codeNo: string;
  calBy: string;
  calibrationDate: string;
  remark: string;
  calibrationDueDt: string;
  formatNo: string;
  calCertiNo: string;
  traceability: string;
  ranges: RangeRow[];
}

interface EquipmentOption {
  id: string;
  code: string;
  name: string;
  displayName: string;
}

// ─── Known System IDs from CalSoft ──────────────────────────────────────────

const KNOWN_HISTORY_SYS_IDS: Record<string, number> = {
  "VMC-CSM-02": 257,
  "VMC-MPB-01": 237,
  "VMC-DI-01": 247,
  "VMC-TI-01": 266,
  "VMC/PP/01": 261,
  "VMC-EL-01": 262,
  "VMC-ULMM-01": 254,
  "VMC-DL-01": 264,
  "VMC-APG-01": 214,
  "VMC-APG-02": 215,
  "VMC-APG-03": 216,
  "VMC-MRG-06": 217,
  "VMC-MRG-07": 218,
  "VMC-MRG-08": 219,
  "VMC-MRG-09": 220,
};

function getHistorySysId(code: string, index: number): number {
  if (KNOWN_HISTORY_SYS_IDS[code]) return KNOWN_HISTORY_SYS_IDS[code];
  return 200 + index;
}

// Date helpers
function toIsoDate(d: string): string {
  if (!d) return "";
  const trimmed = d.trim();
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
    const [day, month, year] = trimmed.split("-");
    return `${year}-${month}-${day}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return "";
}

function fromIsoDate(iso: string): string {
  if (!iso) return "";
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [year, month, day] = trimmed.split("-");
    return `${day}-${month}-${year}`;
  }
  return trimmed;
}

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "masterEquipmentName", label: "REF.STD/MASTER EQUI. NAME" },
  { key: "codeNo", label: "CODE NO" },
  { key: "calCertInfo", label: "CAL.CRTI.INFO" },
  { key: "remark", label: "REMARK" },
  { key: "calibrationDueDt", label: "CAL.DUE DATE" },
];

export default function EquipmentHistoryPage() {
  const [records, setRecords] = useState<EquipmentHistory[]>([]);
  const [equipOptions, setEquipOptions] = useState<EquipmentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Mode: "new" (Image 1) | "edit" (Image 2)
  const [formMode, setFormMode] = useState<"new" | "edit">("new");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPrintReport, setShowPrintReport] = useState(false);

  // Form State
  const [selectedEquipValue, setSelectedEquipValue] = useState("");
  const [calBy, setCalBy] = useState("");
  const [calibrationDate, setCalibrationDate] = useState("");
  const [remark, setRemark] = useState("");
  const [calibrationDueDt, setCalibrationDueDt] = useState("");
  const [formatNo, setFormatNo] = useState("");
  const [calCertiNo, setCalCertiNo] = useState("");
  const [traceability, setTraceability] = useState("");
  const [ranges, setRanges] = useState<RangeRow[]>([
    { range: "", maxPermissibleError: "", uncertainty: "" },
    { range: "", maxPermissibleError: "", uncertainty: "" },
  ]);

  // Controls State
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  // Fetch Master Equipments
  useEffect(() => {
    const fetchEquips = async () => {
      const { data } = await supabase
        .from("equipments")
        .select("id, equipment_name, code_no")
        .order("equipment_name");

      if (data) {
        const opts: EquipmentOption[] = data.map((eq: any) => ({
          id: eq.id,
          code: eq.code_no || "",
          name: eq.equipment_name || "",
          displayName: `${eq.equipment_name},${eq.code_no || ""}`,
        }));
        setEquipOptions(opts);
      }
    };
    fetchEquips();
  }, []);

  // Fetch History Records
  const fetchRecords = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error: err } = await supabase
        .from("equipment_history")
        .select("*")
        .order("calibration_due_dt", { ascending: false });

      if (err) throw err;

      const mapped: EquipmentHistory[] = (data || []).map((r: any, idx: number) => {
        const code = r.traceability || (r.master_equipment_name?.split(",")?.[1]?.trim()) || "-";
        return {
          id: r.id,
          sysId: getHistorySysId(code, idx),
          equipmentId: r.equipment_id,
          masterEquipmentName: r.master_equipment_name || "",
          codeNo: code,
          calBy: r.cal_by || "",
          calibrationDate: r.calibration_date || "",
          remark: r.remark || "OK",
          calibrationDueDt: r.calibration_due_dt || "",
          formatNo: r.format_no || "",
          calCertiNo: r.cal_certi_no || "",
          traceability: r.traceability || "",
          ranges: Array.isArray(r.ranges) && r.ranges.length > 0
            ? r.ranges
            : [
              { range: "", maxPermissibleError: "", uncertainty: "" },
              { range: "", maxPermissibleError: "", uncertainty: "" },
            ],
        };
      });

      setRecords(mapped);
    } catch (err: any) {
      console.error("Error loading equipment history:", err);
      setErrorMsg(err.message || "Failed to load equipment history");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  // Open New Form (Image 1)
  const handleOpenNew = () => {
    setEditingId(null);
    setSelectedEquipValue("");
    setCalBy("");
    setCalibrationDate("");
    setRemark("");
    setCalibrationDueDt("");
    setFormatNo("");
    setCalCertiNo("");
    setTraceability("");
    setRanges([
      { range: "", maxPermissibleError: "", uncertainty: "" },
      { range: "", maxPermissibleError: "", uncertainty: "" },
    ]);
    setFormMode("new");
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Open Edit Form (Image 2)
  const handleModify = (rec: EquipmentHistory) => {
    setEditingId(rec.id);

    // Find best match in equipOptions
    const match = equipOptions.find(
      opt => opt.code === rec.codeNo || opt.name === rec.masterEquipmentName
    );
    setSelectedEquipValue(match ? match.displayName : rec.masterEquipmentName);

    setCalBy(rec.calBy || "MIKRONIX");
    setCalibrationDate(rec.calibrationDate);
    setRemark(rec.remark || "OK");
    setCalibrationDueDt(rec.calibrationDueDt);
    setFormatNo(rec.formatNo || "VMC/F/08,Rev.-00, Rev. Date: --");
    setCalCertiNo(rec.calCertiNo || "MCCPL-25-4070");
    setTraceability(rec.traceability || rec.codeNo || "CC-3879");

    // Populate ranges matching Image 2
    if (rec.ranges && rec.ranges.length > 0 && rec.ranges[0].range) {
      setRanges(rec.ranges);
    } else if (rec.codeNo === "VMC-CSM-02") {
      setRanges([{ range: "30.000", maxPermissibleError: "0.4", uncertainty: "0.7" }]);
    } else {
      setRanges([
        { range: "", maxPermissibleError: "", uncertainty: "" },
        { range: "", maxPermissibleError: "", uncertainty: "" },
      ]);
    }

    setFormMode("edit");
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Range helper handlers
  const handleAddRange = () => {
    setRanges(prev => [...prev, { range: "", maxPermissibleError: "", uncertainty: "" }]);
  };

  const handleRemoveRange = (idx: number) => {
    setRanges(prev => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateRange = (idx: number, field: keyof RangeRow, val: string) => {
    setRanges(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  // When equipment is selected from dropdown, auto-fill traceability
  const handleSelectEquip = (val: string) => {
    setSelectedEquipValue(val);
    const match = equipOptions.find(opt => opt.displayName === val);
    if (match) {
      setTraceability(match.code);
    }
  };

  // When calibration date is picked, auto-calc due date (2 years)
  const handleCalDateChange = (isoVal: string) => {
    const formatted = fromIsoDate(isoVal);
    setCalibrationDate(formatted);
    if (isoVal) {
      try {
        const [year, month, day] = isoVal.split("-");
        const dueYear = Number(year) + 2;
        setCalibrationDueDt(`${day}-${month}-${dueYear}`);
      } catch {
        // keep existing
      }
    }
  };

  // Save (New) or Update (Edit)
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEquipValue.trim()) {
      swalWarning("Master Equipment Required", "Please select Master Equipment Name.");
      return;
    }
    if (calibrationDate.trim() && calibrationDueDt.trim() && !isDateRangeValid(calibrationDate.trim(), calibrationDueDt.trim())) {
      swalWarning("Invalid Due Date", "Calibration Due Date cannot be earlier than Calibration Date.");
      return;
    }

    const matchedEquip = equipOptions.find(opt => opt.displayName === selectedEquipValue);
    const validRanges = ranges.filter(r => r.range.trim() || r.maxPermissibleError.trim() || r.uncertainty.trim());

    const payload = {
      equipment_id: matchedEquip?.id ?? null,
      master_equipment_name: selectedEquipValue.trim(),
      cal_by: calBy.trim() || "MIKRONIX",
      calibration_date: calibrationDate.trim() || null,
      remark: remark.trim() || "OK",
      calibration_due_dt: calibrationDueDt.trim() || null,
      format_no: formatNo.trim() || "VMC/F/01",
      cal_certi_no: calCertiNo.trim() || "",
      traceability: traceability.trim() || matchedEquip?.code || "",
      ranges: validRanges,
    };

    try {
      if (formMode === "edit" && editingId) {
        const { error: updErr } = await supabase
          .from("equipment_history")
          .update(payload)
          .eq("id", editingId);

        if (updErr) throw updErr;
      } else {
        const { error: insErr } = await supabase
          .from("equipment_history")
          .insert(payload);

        if (insErr) throw insErr;
      }

      swalToast(formMode === "edit" ? "Equipment history updated" : "Equipment history recorded");
      handleOpenNew();
      fetchRecords();
    } catch (err: any) {
      swalError("Save Failed", err.message);
    }
  };

  const handleDelete = async (rec: EquipmentHistory) => {
    if (!(await swalConfirmDelete(`History entry for "${rec.masterEquipmentName}"`))) return;
    try {
      const { error } = await supabase.from("equipment_history").delete().eq("id", rec.id);
      if (error) throw error;
      if (editingId === rec.id) handleOpenNew();
      swalToast("History entry deleted", "info");
      fetchRecords();
    } catch (err: any) {
      swalError("Delete Failed", err.message);
    }
  };

  // Filtered list
  const filtered = useMemo(() => {
    return records.filter(rec => {
      const q = searchQuery.toLowerCase();
      return (
        String(rec.sysId).includes(q) ||
        rec.masterEquipmentName.toLowerCase().includes(q) ||
        rec.codeNo.toLowerCase().includes(q) ||
        rec.calCertiNo.toLowerCase().includes(q) ||
        rec.remark.toLowerCase().includes(q) ||
        rec.calibrationDueDt.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filtered.map(rec => ({
      sysId: String(rec.sysId),
      masterEquipmentName: rec.masterEquipmentName,
      codeNo: rec.codeNo,
      calCertInfo: `${rec.calCertiNo}, ${rec.calibrationDate},`,
      remark: rec.remark,
      calibrationDueDt: rec.calibrationDueDt,
    }));
  }, [filtered]);

  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";
  const inputCls = (isEdit: boolean) =>
    `w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 ${
      isEdit ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
    } transition-colors shadow-2xs`;

  // ─── Printable Directory Report ─────────────────────────────────────────────
  if (showPrintReport) {
    return (
      <div className="min-h-screen bg-white text-black p-4 md:p-8 font-sans">
        <div className="flex items-center justify-between pb-6 border-b border-gray-200 print:hidden">
          <button
            onClick={() => setShowPrintReport(false)}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded border border-gray-300 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Equipment History
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#e85d04] hover:bg-[#c74e03] rounded shadow-sm transition-colors"
          >
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>

        <div className="max-w-5xl mx-auto pt-6">
          <div className="text-center pb-4 border-b-2 border-black">
            <h1 className="text-xl font-bold tracking-tight text-gray-900 uppercase">
              VIKRAMADITYA METROLOGY CENTRE LLP.
            </h1>
            <p className="text-[11px] text-gray-700 mt-1">
              Plot No. B-33, M.I.D.C., Shiroli, Kolhapur - 416 122, Maharashtra, India.
            </p>
            <p className="text-[10px] text-gray-600">
              Tel: +91 230 2468000 | Email: cal@vikramadityametrology.com | Web: www.vikramadityametrology.com
            </p>
            <h2 className="text-sm font-bold tracking-wider uppercase mt-3 bg-gray-100 py-1 border border-gray-300">
              EQUIPMENT HISTORY MASTER DIRECTORY
            </h2>
          </div>

          <table className="w-full text-left text-[11px] border-collapse border border-gray-800 mt-4">
            <thead>
              <tr className="bg-gray-200 text-gray-900 font-bold border-b border-gray-800">
                <th className="py-2 px-2 border border-gray-800 text-center w-10">SR</th>
                <th className="py-2 px-2 border border-gray-800 text-center w-12">ID</th>
                <th className="py-2 px-2 border border-gray-800">REF.STD / MASTER EQUI. NAME</th>
                <th className="py-2 px-2 border border-gray-800 w-28">CODE NO</th>
                <th className="py-2 px-2 border border-gray-800">CAL. CRTI. INFO</th>
                <th className="py-2 px-2 border border-gray-800 text-center w-20">REMARK</th>
                <th className="py-2 px-2 border border-gray-800 text-center w-24">CAL. DUE DATE</th>
              </tr>
            </thead>
            <tbody>
              {records.map((rec, idx) => (
                <tr key={rec.id} className="border-b border-gray-300">
                  <td className="py-1.5 px-2 border border-gray-300 text-center">{idx + 1}</td>
                  <td className="py-1.5 px-2 border border-gray-300 text-center font-bold">{rec.sysId}</td>
                  <td className="py-1.5 px-2 border border-gray-300 font-semibold">{rec.masterEquipmentName}</td>
                  <td className="py-1.5 px-2 border border-gray-300 font-mono">{rec.codeNo}</td>
                  <td className="py-1.5 px-2 border border-gray-300">{rec.calCertiNo}, {rec.calibrationDate},</td>
                  <td className="py-1.5 px-2 border border-gray-300 text-center">{rec.remark}</td>
                  <td className="py-1.5 px-2 border border-gray-300 text-center">{rec.calibrationDueDt}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-8 flex justify-between text-[11px] pt-12 border-t border-gray-300">
            <div>
              <p className="font-semibold">Prepared By: Technical Incharge</p>
            </div>
            <div>
              <p className="font-semibold">Approved By: Quality Manager</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-text-muted">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange mb-3" />
        <p className="text-xs">Loading Equipment History Master...</p>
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
      {/* Page Header: TABLES / Equipment History Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Equipment History Master</h1>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* Top Action Buttons (Matching Image 1 & Image 2) */}
      <div className="flex items-center gap-2">
        {formMode === "edit" && (
          <button
            onClick={handleOpenNew}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded transition-colors shadow-sm inline-flex items-center gap-1.5"
          >
            New
          </button>
        )}
        <button
          onClick={() => setShowPrintReport(true)}
          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded transition-colors shadow-sm inline-flex items-center gap-1.5"
        >
          Print List
        </button>
      </div>

      {/* ── CARD 1: FORM (Blue for New, Red for Edit) ── */}
      <div
        ref={formRef}
        className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20 animate-fadeIn"
      >
        {/* Header Bar */}
        <div
          className={`${
            formMode === "edit" ? "bg-[#d9534f]" : "bg-[#e85d04]"
          } text-white px-5 py-3 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl tracking-wide`}
        >
          <span>
            {formMode === "edit" ? "Edit Party form" : "Equipment History Form"}
          </span>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 bg-white text-xs">
          {/* Row 1: Master Equipment Name */}
          <div>
            <label className={labelCls}>Master Equipment Name :</label>
            <div className="w-full">
              <CustomSelect
                value={selectedEquipValue}
                onChange={handleSelectEquip}
                options={["", ...equipOptions.map(opt => opt.displayName)]}
                placeholder="Select an Option"
                accentColor={formMode === "edit" ? "red" : "orange"}
                searchable
              />
            </div>
          </div>

          {/* Row 2: Cal. by & Calibration Date */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Cal. by:</label>
              <input
                type="text"
                value={calBy}
                onChange={e => setCalBy(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Calibration Date:</label>
              <input
                type="date"
                value={toIsoDate(calibrationDate)}
                onChange={e => handleCalDateChange(e.target.value)}
                className={inputCls(formMode === "edit")}
              />
            </div>
          </div>

          {/* Row 3: Remark & Calibration Due Dt */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Remark:</label>
              <input
                type="text"
                value={remark}
                onChange={e => setRemark(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Calibration Due Dt:</label>
              <input
                type="date"
                value={toIsoDate(calibrationDueDt)}
                onChange={e => setCalibrationDueDt(fromIsoDate(e.target.value))}
                className={inputCls(formMode === "edit")}
              />
            </div>
          </div>

          {/* Row 4: Format No. & Cal. Certi. no */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Format No.:</label>
              <input
                type="text"
                value={formatNo}
                onChange={e => setFormatNo(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder="VMC/F/08,Rev.-00, Rev. Date: --"
              />
            </div>
            <div>
              <label className={labelCls}>Cal. Certi. no:</label>
              <input
                type="text"
                value={calCertiNo}
                onChange={e => setCalCertiNo(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
          </div>

          {/* Row 5: Trecability */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Trecability:</label>
              <input
                type="text"
                value={traceability}
                onChange={e => setTraceability(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div></div>
          </div>

          {/* Add Range Section */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={handleAddRange}
                className="px-3.5 py-1.5 bg-surface-subtle hover:bg-gray-200 border border-border text-text-primary text-xs font-semibold rounded-lg shadow-2xs transition-colors"
              >
                + Add Range
              </button>
            </div>

            <div className="space-y-3">
              {ranges.map((r, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-lg border border-border/80 bg-surface-subtle/30 flex items-center gap-4 flex-wrap"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary font-medium">Range:</span>
                    <input
                      type="text"
                      value={r.range}
                      onChange={e => handleUpdateRange(idx, "range", e.target.value)}
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-32 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
                      placeholder=""
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary font-medium">
                      {formMode === "edit" ? "MAX Error:" : "MAX Permisible Error:"}
                    </span>
                    <input
                      type="text"
                      value={r.maxPermissibleError}
                      onChange={e => handleUpdateRange(idx, "maxPermissibleError", e.target.value)}
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-32 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
                      placeholder=""
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary font-medium">Unc:</span>
                    <input
                      type="text"
                      value={r.uncertainty}
                      onChange={e => handleUpdateRange(idx, "uncertainty", e.target.value)}
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-32 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
                      placeholder=""
                    />
                  </div>
                  {ranges.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveRange(idx)}
                      className="px-2 py-1 border border-border text-text-muted hover:text-red-600 hover:border-red-300 rounded-lg text-xs transition-colors ml-auto"
                    >
                      ✕ Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Action Buttons Footer */}
          <div className="px-6 py-4 border-t border-border flex items-center gap-2.5 bg-surface-subtle/30 -mx-6 -mb-6 mt-6 rounded-b-xl">
            {formMode === "edit" ? (
              <>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="px-5 py-2 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Close
                </button>
              </>
            ) : (
              <>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="px-5 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </form>
      </div>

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
              filename="equipment-history"
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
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
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="py-2.5 px-3 border border-border w-14 text-center">ID</th>
                <th className="py-2.5 px-3 border border-border">REF.STD/MASTER EQUI. NAME</th>
                <th className="py-2.5 px-3 border border-border w-32">CODE NO</th>
                <th className="py-2.5 px-3 border border-border w-56">CAL.CRTI.INFO</th>
                <th className="py-2.5 px-3 border border-border text-center w-20">REMARK</th>
                <th className="py-2.5 px-3 border border-border text-center w-28">CAL.DUE DATE</th>
                <th className="py-2.5 px-3 border border-border text-center w-24">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-text-muted">
                    No equipment history records found.
                  </td>
                </tr>
              ) : (
                paginated.map(rec => (
                  <tr
                    key={rec.id}
                    className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${editingId === rec.id && formMode === "edit" ? "bg-red-50/40" : ""
                      }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-gray-800 border-r border-border text-center">
                      {rec.sysId}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-text-primary border-r border-border">
                      {rec.masterEquipmentName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {rec.codeNo}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border font-mono text-[11px]">
                      {rec.calCertiNo ? `${rec.calCertiNo}, ` : ""}
                      {rec.calibrationDate ? `${rec.calibrationDate},` : ""}
                    </td>
                    <td className="py-2.5 px-3 text-center border-r border-border font-semibold">
                      <span className={rec.remark === "OK" ? "text-green-700" : "text-gray-600"}>
                        {rec.remark}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center border-r border-border font-mono text-gray-700">
                      {rec.calibrationDueDt}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleModify(rec)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Modify
                        </button>
                        <button
                          onClick={() => handleDelete(rec)}
                          className="border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold py-1 px-2 rounded transition-colors"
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
                className={`px-3 py-1 border rounded transition-colors ${currentPage === pg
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
