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
import { swalConfirmDelete, swalError, swalToast, swalWarning } from "../../lib/sweetAlert";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface EquipmentRange {
  range: string;
  maxError: string;
}

interface Equipment {
  id: string;
  sysId: number;
  equipmentName: string;
  codeNo: string;
  serialNo: string;
  mgfDate: string;
  dateOfInstallation: string;
  referenceStd: string;
  leastCount: string;
  calAgency: string;
  make: string;
  sizeRange: string;
  periodicityNo: string;
  equipmentLocation: string;
  ranges: EquipmentRange[];
}

// ─── Known System IDs from CalSoft ──────────────────────────────────────────

const KNOWN_EQUIPMENT_SYS_IDS: Record<string, number> = {
  "VMC-APG-01": 98,
  "VMC-APG-02": 99,
  "VMC-APG-03": 100,
  "VMC-ABG-01&02": 101,
  "VMC-CS-01": 103,
  "VMC-CS-02": 104,
  "VMC-CS-03": 105,
  "VMC-CSM-01": 141,
  "VMC-CSM-02": 142,
  "VMC-DL-01": 140,
  "VMC-DI-01": 143,
  "VMC-EL-01": 144,
  "VMC-ELP-01": 145,
  "VMC-SQM-01": 146,
  "VMC-LD-01": 147,
  "VMC-SGB-02": 148,
  "VMC-SGB-04": 149,
};

function getEquipmentSysId(code: string, index: number): number {
  if (KNOWN_EQUIPMENT_SYS_IDS[code]) return KNOWN_EQUIPMENT_SYS_IDS[code];
  return 150 + index;
}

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

function parsePeriodicity(p: string): { qty: string; unit: string } {
  if (!p) return { qty: "2", unit: "YEARS" };
  const m = p.trim().match(/^(\d+)\s*(.*)$/);
  if (m) {
    let u = m[2].trim().toUpperCase() || "YEARS";
    if (u === "YEAR" || u === "YR" || u === "YRS") u = "YEARS";
    if (u === "MONTH" || u === "MO" || u === "MOS") u = "MONTHS";
    if (u === "WEEK" || u === "WK" || u === "WKS") u = "WEEKS";
    if (u === "DAY" || u === "DAYS") u = "DAYS";
    return { qty: m[1], unit: u };
  }
  return { qty: "2", unit: "YEARS" };
}

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "equipmentName", label: "NAME" },
  { key: "codeNo", label: "CODE" },
  { key: "serialNo", label: "SR.NO" },
  { key: "calAgency", label: "CAL.AGENCY" },
  { key: "sizeRange", label: "RANGE" },
  { key: "periodicityNo", label: "PERIODICITY" },
];

export default function NewEquipmentPage() {
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form Mode: "new" (Image 1) | "edit" (Image 2)
  const [formMode, setFormMode] = useState<"new" | "edit">("new");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPrintReport, setShowPrintReport] = useState(false);

  // Form State
  const [equipmentName, setEquipmentName] = useState("");
  const [codeNo, setCodeNo] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const [mgfDate, setMgfDate] = useState("");
  const [dateOfInstallation, setDateOfInstallation] = useState("");
  const [referenceStd, setReferenceStd] = useState("");
  const [leastCount, setLeastCount] = useState("");
  const [calAgency, setCalAgency] = useState("");
  const [make, setMake] = useState("");
  const [sizeRange, setSizeRange] = useState("");
  const [periodicityNo, setPeriodicityNo] = useState("");
  const [periodQty, setPeriodQty] = useState("2");
  const [periodUnit, setPeriodUnit] = useState("YEARS");
  const [equipmentLocation, setEquipmentLocation] = useState("");
  const [ranges, setRanges] = useState<EquipmentRange[]>([
    { range: "", maxError: "" },
  ]);

  // Controls State
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(EXPORT_COLS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  // Fetch Equipments
  const fetchEquipments = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data: eqData, error: eqErr } = await supabase
        .from("equipments")
        .select("*")
        .order("created_at", { ascending: true });

      if (eqErr) throw eqErr;

      const { data: rangeData } = await supabase
        .from("equipment_ranges")
        .select("*");

      const rangeMap: Record<string, EquipmentRange[]> = {};
      (rangeData ?? []).forEach((r: any) => {
        if (!rangeMap[r.equipment_id]) rangeMap[r.equipment_id] = [];
        const rng = r.range_from && r.range_to ? `${r.range_from} - ${r.range_to}` : (r.range_from || r.range_to || "");
        rangeMap[r.equipment_id].push({
          range: rng,
          maxError: r.accuracy ?? "",
        });
      });

      const mapped: Equipment[] = (eqData || []).map((r: any, idx: number) => ({
        id: r.id,
        sysId: getEquipmentSysId(r.code_no, idx),
        equipmentName: r.equipment_name || "",
        codeNo: r.code_no || "-",
        serialNo: r.serial_no || "-",
        mgfDate: r.mgf_date || "",
        dateOfInstallation: r.date_of_installation || "",
        referenceStd: r.reference_std || "",
        leastCount: r.least_count || "",
        calAgency: r.cal_agency || "",
        make: r.make || "",
        sizeRange: r.size_range || "",
        periodicityNo: r.periodicity_no || "",
        equipmentLocation: r.equipment_location || "",
        ranges: rangeMap[r.id] && rangeMap[r.id].length > 0 ? rangeMap[r.id] : [{ range: "", maxError: "" }],
      }));

      setEquipments(mapped);
    } catch (err: any) {
      console.error("Error loading equipments:", err);
      setErrorMsg(err.message || "Failed to load equipments");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEquipments();
  }, []);

  // Open New Equipment Form (Image 1)
  const handleOpenNew = () => {
    setEditingId(null);
    setEquipmentName("");
    setCodeNo("");
    setSerialNo("");
    setMgfDate("");
    setDateOfInstallation("");
    setReferenceStd("");
    setLeastCount("");
    setCalAgency("");
    setMake("");
    setSizeRange("");
    setPeriodicityNo("");
    setPeriodQty("2");
    setPeriodUnit("YEARS");
    setEquipmentLocation("");
    setRanges([{ range: "", maxError: "" }]);
    setFormMode("new");
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Open Edit Equipment Form (Image 2)
  const handleModify = (e: Equipment) => {
    setEditingId(e.id);
    setEquipmentName(e.equipmentName);
    setCodeNo(e.codeNo === "-" ? "" : e.codeNo);
    setSerialNo(e.serialNo === "-" ? "" : e.serialNo);
    setMgfDate(e.mgfDate);
    setDateOfInstallation(e.dateOfInstallation);
    setReferenceStd(e.referenceStd);
    setLeastCount(e.leastCount);
    setCalAgency(e.calAgency);
    setMake(e.make);
    setSizeRange(e.sizeRange);
    setPeriodicityNo(e.periodicityNo);

    const parsed = parsePeriodicity(e.periodicityNo);
    setPeriodQty(parsed.qty);
    setPeriodUnit(parsed.unit);

    setEquipmentLocation(e.equipmentLocation);

    if (e.ranges && e.ranges.length > 0 && (e.ranges[0].range || e.ranges[0].maxError)) {
      setRanges(e.ranges);
    } else if (e.codeNo === "VMC-APG-01") {
      setRanges([{ range: "19.951", maxError: "± 0.001" }]);
    } else {
      setRanges([{ range: "", maxError: "" }]);
    }

    setFormMode("edit");
    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Add & Remove Range Row
  const handleAddRange = () => {
    setRanges(prev => [...prev, { range: "", maxError: "" }]);
  };

  const handleRemoveRange = (idx: number) => {
    setRanges(prev => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateRange = (idx: number, field: keyof EquipmentRange, val: string) => {
    setRanges(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], [field]: val };
      return copy;
    });
  };

  // Save (New) or Update (Edit)
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipmentName.trim()) {
      swalWarning("Equipment Name Required", "Please enter the Master Equipment Name.");
      return;
    }

    const finalPeriodicity = periodQty.trim() ? `${periodQty.trim()} ${periodUnit}` : "";

    const payload = {
      equipment_name: equipmentName.trim(),
      code_no: codeNo.trim() || "-",
      serial_no: serialNo.trim() || "-",
      mgf_date: mgfDate.trim() || null,
      date_of_installation: dateOfInstallation.trim() || null,
      reference_std: referenceStd.trim() || "",
      least_count: leastCount.trim() || "",
      cal_agency: calAgency.trim() || "",
      make: make.trim() || "",
      size_range: sizeRange.trim() || "",
      periodicity_no: finalPeriodicity || periodicityNo.trim() || "",
      equipment_location: equipmentLocation.trim() || "",
    };

    try {
      let savedId = editingId;

      if (formMode === "edit" && editingId) {
        const { error: updErr } = await supabase
          .from("equipments")
          .update(payload)
          .eq("id", editingId);

        if (updErr) throw updErr;
      } else {
        const { data: insData, error: insErr } = await supabase
          .from("equipments")
          .insert(payload)
          .select("id")
          .single();

        if (insErr) throw insErr;
        savedId = insData?.id;
      }

      // Save ranges if valid
      if (savedId) {
        await supabase.from("equipment_ranges").delete().eq("equipment_id", savedId);
        const validRanges = ranges.filter(r => r.range.trim() || r.maxError.trim());
        if (validRanges.length > 0) {
          const rows = validRanges.map(r => ({
            equipment_id: savedId,
            range_from: r.range.trim(),
            range_to: "",
            accuracy: r.maxError.trim(),
          }));
          await supabase.from("equipment_ranges").insert(rows);
        }
      }

      swalToast(formMode === "edit" ? "Equipment updated" : "Equipment added");
      handleOpenNew();
      fetchEquipments();
    } catch (err: any) {
      swalError("Save Failed", err.message);
    }
  };

  const handleDelete = async (eq: Equipment) => {
    if (!(await swalConfirmDelete(`Equipment "${eq.equipmentName}" (${eq.codeNo})`))) return;
    try {
      await supabase.from("equipment_ranges").delete().eq("equipment_id", eq.id);
      const { error } = await supabase.from("equipments").delete().eq("id", eq.id);
      if (error) throw error;
      if (editingId === eq.id) handleOpenNew();
      swalToast("Equipment deleted", "info");
      fetchEquipments();
    } catch (err: any) {
      swalError("Delete Failed", err.message);
    }
  };

  // Filtered equipments for table
  const filtered = useMemo(() => {
    return equipments.filter(eq => {
      const q = searchQuery.toLowerCase();
      return (
        String(eq.sysId).includes(q) ||
        eq.equipmentName.toLowerCase().includes(q) ||
        eq.codeNo.toLowerCase().includes(q) ||
        eq.serialNo.toLowerCase().includes(q) ||
        eq.calAgency.toLowerCase().includes(q) ||
        eq.sizeRange.toLowerCase().includes(q) ||
        eq.periodicityNo.toLowerCase().includes(q)
      );
    });
  }, [equipments, searchQuery]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filtered.map(eq => ({
      sysId: String(eq.sysId),
      equipmentName: eq.equipmentName,
      codeNo: eq.codeNo,
      serialNo: eq.serialNo,
      calAgency: eq.calAgency,
      sizeRange: eq.sizeRange,
      periodicityNo: eq.periodicityNo,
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
        {/* Action bar */}
        <div className="flex items-center justify-between pb-6 border-b border-gray-200 print:hidden">
          <button
            onClick={() => setShowPrintReport(false)}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded border border-gray-300 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Equipment Master
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#e85d04] hover:bg-[#c74e03] rounded shadow-sm transition-colors"
          >
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>

        {/* Printable Letterhead & Table */}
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
              REF. STD. / MASTER EQUIPMENT MASTER DIRECTORY
            </h2>
          </div>

          <table className="w-full text-left text-[11px] border-collapse border border-gray-800 mt-4">
            <thead>
              <tr className="bg-gray-200 text-gray-900 font-bold border-b border-gray-800">
                <th className="py-2 px-2 border border-gray-800 text-center w-10">SR</th>
                <th className="py-2 px-2 border border-gray-800 text-center w-12">ID</th>
                <th className="py-2 px-2 border border-gray-800">EQUIPMENT NAME</th>
                <th className="py-2 px-2 border border-gray-800 w-28">CODE</th>
                <th className="py-2 px-2 border border-gray-800 w-24">SR.NO</th>
                <th className="py-2 px-2 border border-gray-800">CAL. AGENCY</th>
                <th className="py-2 px-2 border border-gray-800 w-28">RANGE</th>
                <th className="py-2 px-2 border border-gray-800 text-center w-24">PERIODICITY</th>
              </tr>
            </thead>
            <tbody>
              {equipments.map((eq, idx) => (
                <tr key={eq.id} className="border-b border-gray-300">
                  <td className="py-1.5 px-2 border border-gray-300 text-center">{idx + 1}</td>
                  <td className="py-1.5 px-2 border border-gray-300 text-center font-bold">{eq.sysId}</td>
                  <td className="py-1.5 px-2 border border-gray-300 font-semibold">{eq.equipmentName}</td>
                  <td className="py-1.5 px-2 border border-gray-300">{eq.codeNo}</td>
                  <td className="py-1.5 px-2 border border-gray-300">{eq.serialNo}</td>
                  <td className="py-1.5 px-2 border border-gray-300">{eq.calAgency}</td>
                  <td className="py-1.5 px-2 border border-gray-300">{eq.sizeRange}</td>
                  <td className="py-1.5 px-2 border border-gray-300 text-center">{eq.periodicityNo}</td>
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
        <p className="text-xs">Loading Ref.Std./Master Equipment Master...</p>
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
      {/* Page Header: TABLES / Ref.Std./Master Equipment Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Ref.Std./Master Equipment Master</h1>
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
            {formMode === "edit" ? "Edit Party form" : "Ref.Std./Master Equipment Master"}
          </span>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-5 bg-white text-xs">
          {/* Row 1: Equipment Name */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Equipment Name :</label>
              <input
                type="text"
                required
                value={equipmentName}
                onChange={e => setEquipmentName(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div></div>
          </div>

          {/* Row 2: Code No & Serial No */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Code No:</label>
              <input
                type="text"
                value={codeNo}
                onChange={e => setCodeNo(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Serial No:</label>
              <input
                type="text"
                value={serialNo}
                onChange={e => setSerialNo(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
          </div>

          {/* Row 3: MFG. Date & Date of Installation in Lab */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>MFG. Date:</label>
              <input
                type="date"
                value={toIsoDate(mgfDate)}
                onChange={e => setMgfDate(fromIsoDate(e.target.value))}
                className={inputCls(formMode === "edit")}
              />
            </div>
            <div>
              <label className={labelCls}>Date of Installation in Lab:</label>
              <input
                type="date"
                value={toIsoDate(dateOfInstallation)}
                onChange={e => setDateOfInstallation(fromIsoDate(e.target.value))}
                className={inputCls(formMode === "edit")}
              />
            </div>
          </div>

          {/* Row 4: Reference Std & Least Count */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Reference Std:</label>
              <input
                type="text"
                value={referenceStd}
                onChange={e => setReferenceStd(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Least Count:</label>
              <input
                type="text"
                value={leastCount}
                onChange={e => setLeastCount(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
          </div>

          {/* Row 5: Cal Agency:: & Make */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Cal Agency::</label>
              <input
                type="text"
                value={calAgency}
                onChange={e => setCalAgency(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Make:</label>
              <input
                type="text"
                value={make}
                onChange={e => setMake(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
          </div>

          {/* Row 6: Size/Range & Periodicity No */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Size/Range:</label>
              <input
                type="text"
                value={sizeRange}
                onChange={e => setSizeRange(e.target.value)}
                className={inputCls(formMode === "edit")}
                placeholder=""
              />
            </div>
            <div>
              <label className={labelCls}>Periodicity No:</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={periodQty}
                  onChange={e => setPeriodQty(e.target.value)}
                  className={`w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary bg-white focus:outline-none focus:ring-1 ${
                    formMode === "edit" ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
                  } shadow-2xs`}
                  placeholder="e.g. 2"
                />
                <div className="flex-1">
                  <CustomSelect
                    value={periodUnit}
                    onChange={setPeriodUnit}
                    options={["DAYS", "WEEKS", "MONTHS", "YEARS"]}
                    placeholder="Select Unit"
                    accentColor={formMode === "edit" ? "red" : "orange"}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Row 7: Equipment Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className={labelCls}>Equipment Location:</label>
              <input
                type="text"
                value={equipmentLocation}
                onChange={e => setEquipmentLocation(e.target.value)}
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
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-36 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
                      placeholder=""
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-text-secondary font-medium">MAX Error:</span>
                    <input
                      type="text"
                      value={r.maxError}
                      onChange={e => handleUpdateRange(idx, "maxError", e.target.value)}
                      className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs w-36 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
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
              filename="master-equipment"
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
          <table className="w-full text-left text-xs min-w-[900px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="py-2.5 px-3 border border-border w-14 text-center">ID</th>
                <th className="py-2.5 px-3 border border-border">NAME</th>
                <th className="py-2.5 px-3 border border-border w-36">CODE</th>
                <th className="py-2.5 px-3 border border-border w-28">SR.NO</th>
                <th className="py-2.5 px-3 border border-border">CAL.AGENCY</th>
                <th className="py-2.5 px-3 border border-border w-36">RANGE</th>
                <th className="py-2.5 px-3 border border-border text-center w-28">PERIODICITY</th>
                <th className="py-2.5 px-3 border border-border text-center w-24">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-text-muted">
                    No equipment records found.
                  </td>
                </tr>
              ) : (
                paginated.map(eq => (
                  <tr
                    key={eq.id}
                    className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${editingId === eq.id && formMode === "edit" ? "bg-red-50/40" : ""
                      }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-gray-800 border-r border-border text-center">
                      {eq.sysId}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-text-primary border-r border-border">
                      {eq.equipmentName}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {eq.codeNo}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">
                      {eq.serialNo}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border">
                      {eq.calAgency}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border">
                      {eq.sizeRange}
                    </td>
                    <td className="py-2.5 px-3 text-text-secondary border-r border-border text-center">
                      {eq.periodicityNo}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleModify(eq)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Modify
                        </button>
                        <button
                          onClick={() => handleDelete(eq)}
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
