import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  Search,
  Printer,
  ArrowLeft,
  X,
  Plus,
  Check,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface ScopeRecord {
  id: string;
  sysId: number;
  gaugeType: string;
  leastCount: string;
  rangeFrom: string;
  rangeTo: string;
  rangeDisplay: string;
  validDate: string;
  uncertaintyMeasurement: string;
  confidanceLevel: string;
  calibLocation: string;
  remark: string;
  equipmentUseForCali: string[];
  masterEquipmentList: string[];
}

interface EquipmentOption {
  id: string;
  sysId: number;
  name: string;
  codeNo: string;
  sizeRange: string;
  displayName: string;
}

// ─── Known System IDs from CalSoft ──────────────────────────────────────────

const KNOWN_SCOPE_SYS_IDS: Record<string, number> = {
  "2 D Height Guage_0_600": 17,
  "2 D Height Guage_0_1200": 89,
  "2 D Height Guage_0_450": 135,
  "Air Gauge Unit_-0.080_0.080": 1,
  "Air Gauge Unit_-0.080_-0.080": 1,
  "Bench Centre_50_300": 2,
  "BEVEL PROTRACTOR_0_360_10 Sec.": 3,
  "BEVEL PROTRACTOR_0_360_5": 86,
  "BEVEL PROTRACTOR_0_360_10 Sec._3min": 109,
  "BEVEL PROTRACTOR_0_360_1\"": 125,
  "Bore Gauge_0_500": 4,
};

const KNOWN_EQUIPMENT_SYS_IDS: Record<string, number> = {
  "VMC-APG-01": 98,
  "VMC-APG-02": 99,
  "VMC-APG-03": 100,
  "VMC-ABG-01&02": 101,
  "VMC-CTFS-01": 102,
  "VMC-CS-01": 103,
  "VMC-CS-02": 104,
  "VMC-CS-03": 105,
  "VMC-SQM-01": 106,
  "VMC-MRG-01": 107,
  "VMC-MRG-02": 108,
  "VMC-MRG-03": 109,
  "VMC-MRG-04": 110,
  "VMC-SGB-02": 124,
  "VMC-SGB-04": 126,
  "VMC-SPG-01": 139,
  "VMC-CSM-01": 141,
  "VMC-CSM-02": 142,
  "VMC-DL-01": 140,
};

function getScopeSysId(type: string, from: string, to: string, lc: string, unc: string, index: number): number {
  const k1 = `${type}_${from}_${to}`;
  if (KNOWN_SCOPE_SYS_IDS[k1]) return KNOWN_SCOPE_SYS_IDS[k1];
  const k2 = `${type}_${from}_${to}_${lc}`;
  if (KNOWN_SCOPE_SYS_IDS[k2]) return KNOWN_SCOPE_SYS_IDS[k2];
  if (type === "BEVEL PROTRACTOR" && lc.includes("10 Sec.") && unc.includes("3 min")) return 109;
  return index + 1;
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

const CALIBRATION_LOCATIONS = [
  "Site Facility",
  "Permanent Facility",
  "Mobile Facility",
];

const EXPORT_COLS: ColumnDef[] = [
  { key: "sysId", label: "ID" },
  { key: "gaugeType", label: "EQUIPMENT TYPE" },
  { key: "rangeDisplay", label: "RANGE" },
  { key: "leastCount", label: "LEAST COUNT" },
  { key: "uncertaintyMeasurement", label: "UNCERTAINTY" },
  { key: "calibLocation", label: "CAL. LOCATION" },
  { key: "validDate", label: "VALIDITY" },
  { key: "remark", label: "REMARK" },
];

// Consistent UI tokens matching Inward page
const inputCls = (isEdit: boolean) =>
  `w-full bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 ${
    isEdit ? "focus:ring-red-600 focus:border-red-600" : "focus:ring-[#e85d04] focus:border-[#e85d04]"
  } transition-colors shadow-2xs`;

const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

// ─── Multi-Select Pill Picker Component ────────────────────────────────────────

interface MultiSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: string[];
  placeholder?: string;
  accentColor?: "orange" | "red";
}

function MultiSelectPicker({
  value,
  onChange,
  options,
  placeholder = "Select Some Options",
  accentColor = "orange",
}: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredOptions = useMemo(() => {
    // Exclude already selected items so once an equipment is selected, it is removed from the dropdown list
    const availableOptions = options.filter(opt => !value.includes(opt));
    if (!searchTerm.trim()) return availableOptions;
    const q = searchTerm.toLowerCase();
    return availableOptions.filter(opt => opt.toLowerCase().includes(q));
  }, [options, value, searchTerm]);

  const selectOption = (opt: string) => {
    onChange([...value, opt]);
  };

  const removeOption = (e: React.MouseEvent, opt: string) => {
    e.stopPropagation();
    onChange(value.filter(v => v !== opt));
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Box containing pills and dropdown trigger */}
      <div
        onClick={() => setIsOpen(!isOpen)}
        className="min-h-[42px] w-full bg-white border border-gray-300 rounded-lg p-1.5 flex flex-wrap items-center gap-1.5 cursor-pointer focus-within:ring-1 focus-within:ring-[#e85d04] shadow-2xs"
      >
        {value.length === 0 ? (
          <span className="text-text-muted text-xs px-2 py-1">{placeholder}</span>
        ) : (
          value.map((item, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-surface-subtle hover:bg-gray-100 border border-border/90 rounded-md text-[11px] text-text-primary font-mono shadow-2xs transition-colors"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={e => removeOption(e, item)}
                className="text-text-muted hover:text-red-600 rounded p-0.5"
              >
                <X size={11} />
              </button>
            </span>
          ))
        )}

        <div className="ml-auto pr-1">
          <ChevronDown size={14} className={`text-text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-gray-300 rounded-xl shadow-xl z-50 overflow-hidden max-h-60 flex flex-col">
          <div className="p-2 border-b border-border bg-surface-subtle/50">
            <div className="relative">
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search equipment..."
                className="w-full border border-gray-300 rounded-lg pl-8 pr-3 py-1.5 text-xs text-text-primary bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04] shadow-2xs"
                onClick={e => e.stopPropagation()}
              />
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            </div>
          </div>

          <ul className="overflow-y-auto divide-y divide-border/40 py-1 text-xs">
            {filteredOptions.length === 0 ? (
              <li className="px-4 py-3 text-center text-text-muted">
                {options.length > 0 && options.every(o => value.includes(o))
                  ? "All available equipments selected"
                  : "No matching equipments found"}
              </li>
            ) : (
              filteredOptions.map((opt, i) => (
                <li
                  key={i}
                  onClick={() => selectOption(opt)}
                  className="px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-surface-subtle text-text-primary transition-colors group"
                >
                  <span className="font-mono text-[11px] truncate">{opt}</span>
                  <Plus
                    size={14}
                    className="text-text-muted group-hover:text-[#e85d04] shrink-0 ml-2 transition-colors"
                  />
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function ScopeRegistrationPage() {
  const [scopes, setScopes] = useState<ScopeRecord[]>([]);
  const [equipmentOptions, setEquipmentOptions] = useState<string[]>([]);
  const [gaugeTypeOptions, setGaugeTypeOptions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Form Mode: null (initial) | "new" (Image 2) | "edit" (Image 5)
  const [formMode, setFormMode] = useState<"new" | "edit" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPrintReport, setShowPrintReport] = useState(false);

  // Form State
  const [gaugeType, setGaugeType] = useState("");
  const [leastCount, setLeastCount] = useState("");
  const [rangeFrom, setRangeFrom] = useState("");
  const [rangeTo, setRangeTo] = useState("");
  const [validDate, setValidDate] = useState("01-10-2029");
  const [uncertaintyMeasurement, setUncertaintyMeasurement] = useState("");
  const [confidanceLevel, setConfidanceLevel] = useState("(At 95.45% Confidence Level (K=2))");
  const [calibLocation, setCalibLocation] = useState("Site Facility");
  const [remark, setRemark] = useState("-");
  const [selectedEquipments, setSelectedEquipments] = useState<string[]>([]);
  const [selectedMasterEquipList, setSelectedMasterEquipList] = useState<string[]>([]);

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

  // ── Fetch Master Data & Scope Records ─────────────────────────────────────────
  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Fetch equipments to build formatted options
      const { data: eqData } = await supabase
        .from("equipments")
        .select("id, equipment_name, code_no, size_range")
        .order("equipment_name", { ascending: true });

      const builtEquipOptions: string[] = (eqData || []).map((eq: any, idx: number) => {
        const sysId = KNOWN_EQUIPMENT_SYS_IDS[eq.code_no] ?? 100 + idx;
        const name = (eq.equipment_name || "").replace(/,\s*-?$/, "").trim();
        const code = eq.code_no || "-";
        const range = eq.size_range || "";
        return range ? `${sysId}. ${name} || ${code} || ${range}` : `${sysId}. ${name} || ${code}`;
      });
      setEquipmentOptions(builtEquipOptions);

      const eqLabelById: Record<string, string> = {};
      (eqData || []).forEach((eq: any, idx: number) => {
        eqLabelById[eq.id] = builtEquipOptions[idx];
      });

      // 2. Fetch scopes + scope_equipments junction
      const [{ data: scData, error: scErr }, { data: scEqData }] = await Promise.all([
        supabase.from("scopes").select("*").order("created_at", { ascending: true }),
        supabase.from("scope_equipments").select("*"),
      ]);

      if (scErr) throw scErr;

      const eqByScopeId: Record<string, string[]> = {};
      (scEqData || []).forEach((se: any) => {
        if (!se.scope_id) return;
        const lbl = eqLabelById[se.equipment_id] || se.equipment_name || "";
        if (!lbl) return;
        if (!eqByScopeId[se.scope_id]) eqByScopeId[se.scope_id] = [];
        eqByScopeId[se.scope_id].push(lbl);
      });

      const typesSet = new Set<string>();

      const mapped: ScopeRecord[] = (scData || []).map((r: any, idx: number) => {
        if (r.gauge_type) typesSet.add(r.gauge_type);

        const rFrom = r.range_from ?? "";
        const rTo = r.range_to ?? "";
        const rangeDisplay = rFrom && rTo ? `${rFrom} to ${rTo}` : rFrom || rTo || "-";
        const validityFormatted = fromIsoDate(r.valid_date || "2029-10-01");
        const sysId = getScopeSysId(r.gauge_type || "", rFrom, rTo, r.least_count || "", r.uncertainty_measurement || "", idx);

        let parsedEquips: string[] = [];
        if (Array.isArray(r.equipment_use_for_cali)) {
          parsedEquips = r.equipment_use_for_cali;
        } else if (typeof r.equipment_use_for_cali === "string" && r.equipment_use_for_cali) {
          try {
            parsedEquips = JSON.parse(r.equipment_use_for_cali);
          } catch {
            parsedEquips = [r.equipment_use_for_cali];
          }
        }

        let parsedMasterList: string[] = [];
        if (Array.isArray(r.master_equipment_list)) {
          parsedMasterList = r.master_equipment_list;
        } else if (typeof r.master_equipment_list === "string" && r.master_equipment_list) {
          try {
            parsedMasterList = JSON.parse(r.master_equipment_list);
          } catch {
            parsedMasterList = [r.master_equipment_list];
          }
        }

        return {
          id: r.id,
          sysId,
          gaugeType: r.gauge_type || "",
          leastCount: r.least_count ?? "-",
          rangeFrom: rFrom,
          rangeTo: rTo,
          rangeDisplay,
          validDate: validityFormatted || "01-10-2029",
          uncertaintyMeasurement: r.uncertainty_measurement || "-",
          confidanceLevel: r.confidance_level || "(At 95.45% Confidence Level (K=2))",
          calibLocation: r.calib_location || "Site Facility",
          remark: r.remark || "-",
          equipmentUseForCali: eqByScopeId[r.id]?.length ? eqByScopeId[r.id] : parsedEquips,
          masterEquipmentList: parsedMasterList,
        };
      });

      setScopes(mapped);
      setGaugeTypeOptions(Array.from(typesSet).sort());
    } catch (err: any) {
      console.error("Error loading scope records:", err);
      showNotification("error", err.message || "Failed to load scope records.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── Form Helpers ─────────────────────────────────────────────────────────────
  const resetForm = () => {
    setGaugeType("");
    setLeastCount("");
    setRangeFrom("");
    setRangeTo("");
    setValidDate("01-10-2029");
    setUncertaintyMeasurement("");
    setConfidanceLevel("(At 95.45% Confidence Level (K=2))");
    setCalibLocation("Site Facility");
    setRemark("-");
    setSelectedEquipments([]);
    setSelectedMasterEquipList([]);
    setEditingId(null);
  };

  const handleOpenNew = () => {
    resetForm();
    // Default sample pills as shown in Image 2
    const samplePills = equipmentOptions.filter(
      opt => opt.includes("VMC-APG-02") || opt.includes("VMC-ABG-01&02") || opt.includes("VMC-CTFS-01")
    );
    setSelectedEquipments(samplePills.length > 0 ? samplePills : equipmentOptions.slice(1, 4));
    setFormMode("new");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const handleModifyClick = (rec: ScopeRecord) => {
    setEditingId(rec.id);
    setGaugeType(rec.gaugeType);
    setLeastCount(rec.leastCount === "-" ? "" : rec.leastCount);
    setRangeFrom(rec.rangeFrom);
    setRangeTo(rec.rangeTo);
    setValidDate(rec.validDate);
    setUncertaintyMeasurement(rec.uncertaintyMeasurement === "-" ? "" : rec.uncertaintyMeasurement);
    setConfidanceLevel(rec.confidanceLevel);
    setCalibLocation(rec.calibLocation);
    setRemark(rec.remark);

    // If record has pills, use them; otherwise populate matching Image 5 for 2 D Height Guage
    if (rec.equipmentUseForCali.length > 0) {
      setSelectedEquipments(rec.equipmentUseForCali);
    } else if (rec.gaugeType.includes("2 D Height")) {
      const img5Pills = equipmentOptions.filter(
        opt =>
          opt.includes("VMC-SQM-01") ||
          opt.includes("VMC-SGB-02") ||
          opt.includes("VMC-SGB-04") ||
          opt.includes("VMC-SPG-01")
      );
      setSelectedEquipments(img5Pills.length > 0 ? img5Pills : equipmentOptions.slice(8, 12));
    } else {
      setSelectedEquipments([]);
    }

    setSelectedMasterEquipList(rec.masterEquipmentList);
    setFormMode("edit");
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // ── Save New ─────────────────────────────────────────────────────────────────
  const handleSave = async () => {
    if (!gaugeType.trim()) {
      showNotification("error", "Please select or enter Gauge Type.");
      return;
    }

    try {
      const payload = {
        gauge_type: gaugeType.trim(),
        least_count: leastCount.trim() || "-",
        range_from: rangeFrom.trim(),
        range_to: rangeTo.trim(),
        valid_date: toIsoDate(validDate) || "2029-10-01",
        uncertainty_measurement: uncertaintyMeasurement.trim() || "-",
        confidance_level: confidanceLevel.trim(),
        calib_location: calibLocation,
        remark: remark.trim() || "-",
        equipment_use_for_cali: selectedEquipments,
        master_equipment_list: selectedMasterEquipList,
        is_active: true,
      };

      const { data: insScope, error } = await supabase.from("scopes").insert([payload]).select("id").single();
      if (error) throw error;

      if (insScope?.id && selectedEquipments.length > 0) {
        const { data: eqRows } = await supabase.from("equipments").select("id, equipment_name, code_no");
        const jRows = selectedEquipments.map(lbl => {
          const matchedEq = (eqRows ?? []).find((e: any) =>
            (e.code_no && lbl.includes(e.code_no)) || (e.equipment_name && lbl.includes(e.equipment_name.trim()))
          );
          return { scope_id: insScope.id, equipment_id: matchedEq?.id ?? null };
        }).filter(x => x.equipment_id);
        if (jRows.length > 0) {
          await supabase.from("scope_equipments").insert(jRows);
        }
      }

      showNotification("success", "Scope record saved successfully!");
      resetForm();
      setFormMode(null);
      fetchData();
    } catch (err: any) {
      console.error("Error saving scope:", err);
      showNotification("error", err.message || "Failed to save scope record.");
    }
  };

  // ── Update Existing ──────────────────────────────────────────────────────────
  const handleUpdate = async () => {
    if (!editingId) return;
    if (!gaugeType.trim()) {
      showNotification("error", "Please select or enter Gauge Type.");
      return;
    }

    try {
      const payload = {
        gauge_type: gaugeType.trim(),
        least_count: leastCount.trim() || "-",
        range_from: rangeFrom.trim(),
        range_to: rangeTo.trim(),
        valid_date: toIsoDate(validDate) || "2029-10-01",
        uncertainty_measurement: uncertaintyMeasurement.trim() || "-",
        confidance_level: confidanceLevel.trim(),
        calib_location: calibLocation,
        remark: remark.trim() || "-",
        equipment_use_for_cali: selectedEquipments,
        master_equipment_list: selectedMasterEquipList,
      };

      const { error } = await supabase
        .from("scopes")
        .update(payload)
        .eq("id", editingId);

      if (error) throw error;

      await supabase.from("scope_equipments").delete().eq("scope_id", editingId);
      if (selectedEquipments.length > 0) {
        const { data: eqRows } = await supabase.from("equipments").select("id, equipment_name, code_no");
        const jRows = selectedEquipments.map(lbl => {
          const matchedEq = (eqRows ?? []).find((e: any) =>
            (e.code_no && lbl.includes(e.code_no)) || (e.equipment_name && lbl.includes(e.equipment_name.trim()))
          );
          return { scope_id: editingId, equipment_id: matchedEq?.id ?? null };
        }).filter(x => x.equipment_id);
        if (jRows.length > 0) {
          await supabase.from("scope_equipments").insert(jRows);
        }
      }

      showNotification("success", "Scope record updated successfully!");
      resetForm();
      setFormMode(null);
      fetchData();
    } catch (err: any) {
      console.error("Error updating scope:", err);
      showNotification("error", err.message || "Failed to update scope record.");
    }
  };

  // ── Filter & Pagination ──────────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    if (!searchQuery.trim()) return scopes;
    const q = searchQuery.toLowerCase();
    return scopes.filter(
      r =>
        r.gaugeType.toLowerCase().includes(q) ||
        r.rangeDisplay.toLowerCase().includes(q) ||
        r.leastCount.toLowerCase().includes(q) ||
        r.uncertaintyMeasurement.toLowerCase().includes(q) ||
        r.calibLocation.toLowerCase().includes(q) ||
        String(r.sysId).includes(q)
    );
  }, [scopes, searchQuery]);

  const totalPages = Math.ceil(filteredRecords.length / pageSize) || 1;
  const paginatedRecords = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredRecords.slice(start, start + pageSize);
  }, [filteredRecords, currentPage, pageSize]);

  // ─── Printable Directory View (Exact match to media_1793529821166_8725070c.jpg) ──
  if (showPrintReport) {
    return (
      <div className="min-h-screen bg-white text-black p-4 md:p-6 font-sans">
        {/* On-screen Action Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-200 print:hidden mb-4">
          <button
            onClick={() => setShowPrintReport(false)}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg border border-gray-300 transition-colors cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to Scope Master
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#e85d04] hover:bg-[#c74e03] rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>

        {/* Printable Document Content */}
        <div className="w-full mx-auto">
          {/* Header matching screenshot */}
          <div className="flex items-start justify-between pb-3 mb-2">
            <div>
              <h1 className="text-sm font-bold tracking-tight text-black uppercase">
                VIKRAMADITYA METROLOGY CENTRE LLP.
              </h1>
              <div className="text-[10px] text-black leading-tight mt-0.5 space-y-0.5">
                <p>Plot No. B-33, Near UltraTech, MIDC Shiroli (P),</p>
                <p>Tal - Hatkanangle, Dist- Kolhapur- 416122. Maharashtra</p>
                <p>Contact: 9823021818/7262831818, Email: vikramadityametrologycenter@gmail.com</p>
              </div>
            </div>
            <div className="text-right pt-1">
              <h2 className="text-sm font-bold text-black tracking-tight">
                Ref. Std./Master Equipment List
              </h2>
            </div>
          </div>

          {/* Full Table */}
          <div className="w-full">
            <table className="w-full text-left border-collapse border border-black text-[9.5px] leading-tight">
              <thead>
                <tr className="bg-white border-b border-black text-black font-bold">
                  <th className="border border-black px-1.5 py-1 text-center w-8">Id</th>
                  <th className="border border-black px-2 py-1">Equipment Type</th>
                  <th className="border border-black px-2 py-1 text-center">Range</th>
                  <th className="border border-black px-2 py-1 text-center">Least Count</th>
                  <th className="border border-black px-2 py-1">Uncertainty</th>
                  <th className="border border-black px-2 py-1 text-center">Cal. Location</th>
                  <th className="border border-black px-2 py-1 text-center">Validity</th>
                  <th className="border border-black px-1.5 py-1 text-center w-12">Remark</th>
                </tr>
              </thead>
              <tbody>
                {scopes.map((r, i) => (
                  <tr key={r.id || i} className="border-b border-black">
                    <td className="border border-black px-1.5 py-1 text-center font-mono">{r.sysId}</td>
                    <td className="border border-black px-2 py-1 font-medium">{r.gaugeType}</td>
                    <td className="border border-black px-2 py-1 text-center font-mono">{r.rangeDisplay}</td>
                    <td className="border border-black px-2 py-1 text-center font-mono">{r.leastCount}</td>
                    <td className="border border-black px-2 py-1">{r.uncertaintyMeasurement}</td>
                    <td className="border border-black px-2 py-1 text-center">{r.calibLocation}</td>
                    <td className="border border-black px-2 py-1 text-center font-mono">{r.validDate}</td>
                    <td className="border border-black px-1.5 py-1 text-center">{r.remark || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ─── Standard View ──────────────────────────────────────────────────────────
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
            <h1 className="text-xl font-bold text-text-primary tracking-tight">Scop Master</h1>
          </div>
        </div>

        {/* Top Buttons: [ New ] & [ Print List ] */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Plus size={15} />
            New
          </button>
          <button
            type="button"
            onClick={() => setShowPrintReport(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Printer size={15} />
            Print List
          </button>
        </div>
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
            <span>{formMode === "edit" ? "Edit Party form" : "New Scoop Form"}</span>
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

          {/* Form Body (Matching Inward grid layout) */}
          <div className="p-6 space-y-4.5 bg-white text-xs">
            {/* Row 1: Guage Type & Least Count */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Gauge Type:</label>
                <CustomSelect
                  value={gaugeType}
                  onChange={setGaugeType}
                  options={gaugeTypeOptions.length > 0 ? gaugeTypeOptions : ["2 D Height Guage", "Air Gauge Unit", "Bench Centre", "BEVEL PROTRACTOR", "Bore Gauge"]}
                  placeholder="Select an Option"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                  searchable
                />
              </div>
              <div>
                <label className={labelCls}>Least Count(mm):</label>
                <input
                  type="text"
                  value={leastCount}
                  onChange={e => setLeastCount(e.target.value)}
                  placeholder="e.g. 0.0001"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Row 2: Range from & Range to */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Range from (mm):</label>
                <input
                  type="text"
                  value={rangeFrom}
                  onChange={e => setRangeFrom(e.target.value)}
                  placeholder="e.g. 0"
                  className={inputCls(formMode === "edit")}
                />
              </div>
              <div>
                <label className={labelCls}>Range to (mm):</label>
                <input
                  type="text"
                  value={rangeTo}
                  onChange={e => setRangeTo(e.target.value)}
                  placeholder="e.g. 600"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Row 3: Valid Date & Uncertainty Measurment */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Valid Date:</label>
                <input
                  type="date"
                  value={toIsoDate(validDate)}
                  onChange={e => setValidDate(fromIsoDate(e.target.value))}
                  className={inputCls(formMode === "edit")}
                />
              </div>
              <div>
                <label className={labelCls}>Uncertainty Measurement :</label>
                <input
                  type="text"
                  value={uncertaintyMeasurement}
                  onChange={e => setUncertaintyMeasurement(e.target.value)}
                  placeholder="e.g. Linear ±10 µm, Squareness ± 13.91 µm"
                  className={inputCls(formMode === "edit")}
                />
              </div>
            </div>

            {/* Row 4: Confidence level & Calibration Location */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className={labelCls}>Confidence level & coverage factor:</label>
                <input
                  type="text"
                  value={confidanceLevel}
                  onChange={e => setConfidanceLevel(e.target.value)}
                  placeholder="(At 95.45% Confidence Level (K=2))"
                  className={inputCls(formMode === "edit")}
                />
              </div>
              <div>
                <label className={labelCls}>Calibration Location:</label>
                <CustomSelect
                  value={calibLocation}
                  onChange={setCalibLocation}
                  options={CALIBRATION_LOCATIONS}
                  placeholder="Select Location"
                  accentColor={formMode === "edit" ? "red" : "orange"}
                />
              </div>
            </div>

            {/* Row 5: Remark */}
            <div>
              <label className={labelCls}>Remark:</label>
              <input
                type="text"
                value={remark}
                onChange={e => setRemark(e.target.value)}
                placeholder="-"
                className={inputCls(formMode === "edit")}
              />
            </div>

            {/* Row 6: Equipment Use for Cali. (Multi-select pill tag picker) */}
            <div>
              <label className={labelCls}>Equipment Use for Cali.:</label>
              <MultiSelectPicker
                value={selectedEquipments}
                onChange={setSelectedEquipments}
                options={equipmentOptions}
                placeholder="Select equipments used for calibration"
                accentColor={formMode === "edit" ? "red" : "orange"}
              />
            </div>

            {/* Row 7: Master Equipment List 1 */}
            <div>
              <label className={labelCls}>Master Equipment List 1:</label>
              <MultiSelectPicker
                value={selectedMasterEquipList}
                onChange={setSelectedMasterEquipList}
                options={equipmentOptions}
                placeholder="Select Some Options"
                accentColor={formMode === "edit" ? "red" : "orange"}
              />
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
              filename="scope-master"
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
                  placeholder="Search scope..."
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
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("sysId") && (
                  <th className="px-3 py-2.5 border-r border-border text-center w-14 uppercase tracking-wider">
                    ID
                  </th>
                )}
                {visibleCols.includes("gaugeType") && (
                  <th className="px-3.5 py-2.5 border-r border-border uppercase tracking-wider">
                    EQUIPMENT TYPE
                  </th>
                )}
                {visibleCols.includes("rangeDisplay") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    RANGE
                  </th>
                )}
                {visibleCols.includes("leastCount") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    LEAST COUNT
                  </th>
                )}
                {visibleCols.includes("uncertaintyMeasurement") && (
                  <th className="px-3.5 py-2.5 border-r border-border uppercase tracking-wider">
                    UNCERTAINTY
                  </th>
                )}
                {visibleCols.includes("calibLocation") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    CAL. LOCATION
                  </th>
                )}
                {visibleCols.includes("validDate") && (
                  <th className="px-3 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    VALIDITY
                  </th>
                )}
                {visibleCols.includes("remark") && (
                  <th className="px-2.5 py-2.5 border-r border-border text-center uppercase tracking-wider">
                    REMARK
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
                    Loading scope records...
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">
                    No matching scope records found.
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
                    {visibleCols.includes("gaugeType") && (
                      <td className="px-3.5 py-2.5 font-semibold text-text-primary border-r border-border">
                        {r.gaugeType}
                      </td>
                    )}
                    {visibleCols.includes("rangeDisplay") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.rangeDisplay}
                      </td>
                    )}
                    {visibleCols.includes("leastCount") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.leastCount}
                      </td>
                    )}
                    {visibleCols.includes("uncertaintyMeasurement") && (
                      <td className="px-3.5 py-2.5 text-text-primary border-r border-border font-medium">
                        {r.uncertaintyMeasurement}
                      </td>
                    )}
                    {visibleCols.includes("calibLocation") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center">
                        {r.calibLocation}
                      </td>
                    )}
                    {visibleCols.includes("validDate") && (
                      <td className="px-3 py-2.5 text-text-secondary border-r border-border text-center font-mono">
                        {r.validDate}
                      </td>
                    )}
                    {visibleCols.includes("remark") && (
                      <td className="px-2.5 py-2.5 text-text-secondary border-r border-border text-center">
                        {r.remark}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleModifyClick(r)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold py-1 px-3 rounded shadow-sm transition-colors cursor-pointer"
                      >
                        Modify
                      </button>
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
