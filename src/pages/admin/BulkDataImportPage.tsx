import { motion, AnimatePresence } from "motion/react";
import { useState, useRef, DragEvent, ChangeEvent } from "react";
import { 
  Upload, FileSpreadsheet, CheckCircle2, AlertCircle, 
  ArrowRight, RefreshCw, Trash2, Database, ShieldCheck, 
  ExternalLink, Layers, Eye
} from "lucide-react";
import * as XLSX from "xlsx";
import { supabase } from "../../lib/supabase";
import { Link } from "react-router-dom";

type MasterType = "parties" | "equipments" | "equipment_history" | "gauges" | "scopes";

interface MasterConfig {
  id: MasterType;
  title: string;
  tableName: string;
  viewUrl: string;
  description: string;
  detectKeys: string[];
}

const MASTERS: MasterConfig[] = [
  {
    id: "parties",
    title: "Party / Client Master",
    tableName: "parties",
    viewUrl: "/admin/basic-registration/party",
    description: "Imports client companies, addresses, GST numbers, contact numbers, and emails.",
    detectKeys: ["party name", "gstno", "address", "contactno"],
  },
  {
    id: "equipments",
    title: "Equipment Master",
    tableName: "equipments",
    viewUrl: "/admin/basic-registration/new-equipment",
    description: "Imports master equipment name, code, serial number, agency, range, periodicity.",
    detectKeys: ["eq name", "code", "periodicity", "cal agency"],
  },
  {
    id: "equipment_history",
    title: "Equipment History",
    tableName: "equipment_history",
    viewUrl: "/admin/basic-registration/equipment-hist",
    description: "Imports calibration certificate info, calibration dates, due dates, and remarks.",
    detectKeys: ["stdequip", "code no", "cal certiinfo", "cal due date"],
  },
  {
    id: "gauges",
    title: "Gauge Master (Gauge Info)",
    tableName: "gauges",
    viewUrl: "/admin/basic-registration/gauge-info",
    description: "Imports gauge name, IS standard, gauge code, calibration method, NABL format numbers.",
    detectKeys: ["gnme", "is std", "gauge code", "cali method", "dsfno"],
  },
  {
    id: "scopes",
    title: "Scope Master",
    tableName: "scopes",
    viewUrl: "/admin/basic-registration/scope",
    description: "Imports equipment types, ranges, least count, uncertainty, and calibration locations.",
    detectKeys: ["eq type", "last count", "uncertanty", "cal location"],
  },
];

function parseExcelDate(val: any): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number") {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(d.getTime()) ? null : d.toISOString().split("T")[0];
  }
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed || trimmed === "-" || trimmed === "--") return null;
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? null : d.toISOString().split("T")[0];
  }
  return null;
}

export default function BulkDataImportPage() {
  const [selectedMaster, setSelectedMaster] = useState<MasterType>("parties");
  const [fileName, setFileName] = useState<string>("");
  const [rawRows, setRawRows] = useState<any[]>([]);
  const [previewRows, setPreviewRows] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const detectMasterFromHeaders = (headers: string[], name: string): MasterType | null => {
    const lowerName = name.toLowerCase();
    if (lowerName.includes("party")) return "parties";
    if (lowerName.includes("guage") || lowerName.includes("gauge")) return "gauges";
    if (lowerName.includes("equipmenthistory") || lowerName.includes("history")) return "equipment_history";
    if (lowerName.includes("equipmentmaster") || lowerName.includes("equipment")) return "equipments";
    if (lowerName.includes("scope")) return "scopes";

    const lowerHeaders = headers.map(h => h.toLowerCase());
    for (const m of MASTERS) {
      const matchCount = m.detectKeys.filter(k => lowerHeaders.some(h => h.includes(k))).length;
      if (matchCount >= 2) return m.id;
    }
    return null;
  };

  const handleFileProcess = (file: File) => {
    setStatusMessage(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const rows: any[] = XLSX.utils.sheet_to_json(worksheet);

        if (rows.length === 0) {
          setStatusMessage({ type: "error", text: "The selected file is empty." });
          return;
        }

        const keys = Object.keys(rows[0]);
        setColumns(keys);
        setRawRows(rows);
        setPreviewRows(rows.slice(0, 10));

        const detected = detectMasterFromHeaders(keys, file.name);
        if (detected) {
          setSelectedMaster(detected);
        }
      } catch (err: any) {
        setStatusMessage({ type: "error", text: `Error reading spreadsheet: ${err.message}` });
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFileProcess(e.target.files[0]);
    }
  };

  const clearFile = () => {
    setFileName("");
    setRawRows([]);
    setPreviewRows([]);
    setColumns([]);
    setStatusMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUploadToDatabase = async () => {
    if (rawRows.length === 0) return;
    setUploading(true);
    setProgress(0);
    setStatusMessage(null);

    try {
      if (selectedMaster === "parties") {
        const { data: existing } = await supabase.from("parties").select("name, address");
        const set = new Set((existing || []).map(p => `${p.name.trim().toLowerCase()}|${(p.address || "").trim().toLowerCase()}`));

        const payload: any[] = [];
        for (const r of rawRows) {
          const name = String(r["Party Name"] || r["name"] || r["Name"] || "").trim();
          if (!name) continue;
          const address = String(r["Address"] === "-" ? "" : (r["Address"] || r["address"] || "")).trim();
          const key = `${name.toLowerCase()}|${address.toLowerCase()}`;
          if (set.has(key)) continue;
          set.add(key);

          const contact = String(r["ContactNo"] === "-" || r["ContactNo"] === "--" ? "" : (r["ContactNo"] || r["contact"] || "")).trim();
          const gstNo = String(r["GSTNO"] === "-" || r["GSTNO"] === "--" ? "" : (r["GSTNO"] || r["gst_no"] || "")).trim();
          const email = String(r["EmailID"] === "-" || r["EmailID"] === "--" ? "" : (r["EmailID"] || r["email"] || "")).trim();

          payload.push({
            name,
            address,
            contact,
            gst_no: gstNo,
            email,
            gst_type: "CGST/SGST",
            other_access: "No",
            billing_rate_type: "Fixed Discount %",
            discount_rate: 0,
            collab_method: "Lab Method",
            reporting_method: "Lab Format",
            collation_method: "By Hand",
            dispatch_method: "By Hand",
            compliance: "Required",
            decision_rule: "Yes",
          });
        }

        let insertedCount = 0;
        const chunkSize = 100;
        for (let i = 0; i < payload.length; i += chunkSize) {
          const chunk = payload.slice(i, i + chunkSize);
          const { error } = await supabase.from("parties").insert(chunk);
          if (error) throw error;
          insertedCount += chunk.length;
          setProgress(Math.round((insertedCount / payload.length) * 100));
        }

        setStatusMessage({
          type: "success",
          text: `Successfully imported ${insertedCount} party records into the database! (${rawRows.length - insertedCount} duplicates skipped)`,
        });

      } else if (selectedMaster === "equipments") {
        const { data: existing } = await supabase.from("equipments").select("code_no, equipment_name");
        const set = new Set((existing || []).map(e => (e.code_no || "").trim().toLowerCase()));

        const payload: any[] = [];
        for (const r of rawRows) {
          const name = String(r["Eq Name"] || r["equipment_name"] || r["Name"] || "").trim();
          const code = String(r["Code"] || r["code_no"] || "").trim();
          if (!name) continue;
          if (code && set.has(code.toLowerCase())) continue;
          if (code) set.add(code.toLowerCase());

          payload.push({
            equipment_name: name,
            code_no: code,
            serial_no: String(r["Sr.No."] || r["serial_no"] || "").trim(),
            cal_agency: String(r["Cal Agency"] || r["cal_agency"] || "").trim(),
            size_range: String(r["Range"] || r["size_range"] || "").trim(),
            periodicity_no: String(r["Periodicity"] || r["periodicity_no"] || "").trim(),
            reference_std: "",
            least_count: "",
            make: "",
            equipment_location: "-",
            mgf_date: null,
            date_of_installation: null,
          });
        }

        if (payload.length > 0) {
          const { error } = await supabase.from("equipments").insert(payload);
          if (error) throw error;
        }

        setStatusMessage({
          type: "success",
          text: `Successfully imported ${payload.length} equipment records into the database!`,
        });

      } else if (selectedMaster === "equipment_history") {
        const { data: existingEq } = await supabase.from("equipments").select("id, code_no");
        const eqCodeMap = new Map();
        (existingEq || []).forEach(e => {
          if (e.code_no) eqCodeMap.set(e.code_no.trim().toLowerCase(), e.id);
        });

        const payload: any[] = [];
        for (const r of rawRows) {
          const stdEquip = String(r["StdEquip"] || r["master_equipment_name"] || "").trim();
          const code = String(r["Code No"] || r["traceability"] || "").trim();
          if (!stdEquip && !code) continue;

          const info = String(r["Cal Certiinfo"] || "");
          const parts = info.split(",").map(s => s.trim()).filter(Boolean);
          const calCertiNo = parts[0] || String(r["cal_certi_no"] || "");
          const calDate = parts[1] ? parseExcelDate(parts[1]) || parts[1] : parseExcelDate(r["calibration_date"]);
          const dueDate = parseExcelDate(r["Cal Due Date"] || r["calibration_due_dt"]);
          const matchedEqId = code ? eqCodeMap.get(code.toLowerCase()) : null;

          payload.push({
            equipment_id: matchedEqId || null,
            master_equipment_name: stdEquip,
            cal_certi_no: calCertiNo,
            calibration_date: calDate,
            calibration_due_dt: dueDate,
            remark: String(r["Remark"] || r["remark"] || "OK").trim(),
            cal_by: "Mikronix Calibration Center",
            traceability: code,
            format_no: "VMC/F/01",
          });
        }

        if (payload.length > 0) {
          const { error } = await supabase.from("equipment_history").insert(payload);
          if (error) throw error;
        }

        setStatusMessage({
          type: "success",
          text: `Successfully imported ${payload.length} equipment history records into the database!`,
        });

      } else if (selectedMaster === "gauges") {
        const { data: existing } = await supabase.from("gauges").select("gauge_name, cert_code");
        const set = new Set((existing || []).map(g => `${(g.gauge_name || "").trim().toLowerCase()}|${(g.cert_code || "").trim().toLowerCase()}`));

        const payload: any[] = [];
        for (const r of rawRows) {
          const name = String(r["GNME"] || r["gauge_name"] || "").trim();
          if (!name) continue;
          const certCode = String(r["GAUGE CODE"] || r["cert_code"] || "").trim();
          const key = `${name.toLowerCase()}|${certCode.toLowerCase()}`;
          if (set.has(key)) continue;
          set.add(key);

          const isNo = String(r["IS STD"] === "-" ? "" : (r["IS STD"] || r["is_no"] || "")).trim();
          const calMethod = String(r["CALI METHOD"] || r["calibration_method"] || "").trim();
          const nablNo = String(r["NABLE F NO"] || r["nabl_no"] || "").trim();
          const nonNablNo = String(r["NON NABLE F NO"] || r["non_nabl_no"] || "").trim();
          const dsfNo = String(r["DSFNO"] || r["raw_datasheet_frmt"] || "").trim();
          const encCond = String(r["ENC.COND."] || r["env_conditions"] || "20°C ± 2°C & Humidity 40 to 60 % Rh.").trim();

          payload.push({
            gauge_name: name,
            is_no: isNo,
            cert_code: certCode,
            calibration_method: calMethod,
            nabl_no: nablNo,
            non_nabl_no: nonNablNo,
            raw_datasheet_frmt: dsfNo,
            datasheet: dsfNo,
            env_conditions: encCond,
            gauge_type: "Plain Plug Gauge",
            certificate: certCode,
            calibration: calMethod,
          });
        }

        if (payload.length > 0) {
          const { error } = await supabase.from("gauges").insert(payload);
          if (error) throw error;
        }

        setStatusMessage({
          type: "success",
          text: `Successfully imported ${payload.length} gauge records into the database!`,
        });

      } else if (selectedMaster === "scopes") {
        const { data: existing } = await supabase.from("scopes").select("gauge_type, range_from, range_to");
        const set = new Set((existing || []).map(s => `${(s.gauge_type || "").trim().toLowerCase()}|${(s.range_from || "").trim()}|${(s.range_to || "").trim()}`));

        // Look up gauges to auto-link foreign key gauge_id
        const { data: allGauges } = await supabase.from("gauges").select("id, gauge_name");
        const gaugeMap = new Map<string, string>();
        (allGauges || []).forEach(g => {
          if (g.gauge_name) gaugeMap.set(g.gauge_name.trim().toLowerCase(), g.id);
        });

        const payload: any[] = [];
        for (const r of rawRows) {
          const eqType = String(r["Eq Type"] || r["gauge_type"] || "").trim();
          if (!eqType) continue;

          const rawRange = String(r["Range"] || "").trim();
          let rangeFrom = String(r["range_from"] || "");
          let rangeTo = String(r["range_to"] || "");

          if (!rangeFrom && !rangeTo && rawRange) {
            if (rawRange.includes(" to ")) {
              const [f, t] = rawRange.split(" to ");
              rangeFrom = f.trim();
              rangeTo = t.trim();
            } else if (rawRange.includes("-")) {
              const [f, t] = rawRange.split("-");
              rangeFrom = f.trim();
              rangeTo = t.trim();
            } else {
              rangeFrom = "0";
              rangeTo = rawRange;
            }
          }

          const key = `${eqType.toLowerCase()}|${rangeFrom}|${rangeTo}`;
          if (set.has(key)) continue;
          set.add(key);

          const validDate = parseExcelDate(r["Validity"] || r["valid_date"]);
          const leastCount = String(r["Last Count"] !== undefined ? r["Last Count"] : (r["least_count"] || "")).trim();
          const uncertainty = String(r["Uncertanty"] || r["uncertainty_measurement"] || "").trim();
          const location = String(r["Cal Location"] || r["calib_location"] || "Site Facility").trim();
          const remark = String(r["Remark"] === "-" ? "" : (r["Remark"] || r["remark"] || "")).trim();
          const matchedGaugeId = gaugeMap.get(eqType.toLowerCase()) || null;

          payload.push({
            gauge_id: matchedGaugeId,
            gauge_type: eqType,
            range_from: rangeFrom,
            range_to: rangeTo,
            least_count: leastCount,
            uncertainty_measurement: uncertainty,
            calib_location: location,
            valid_date: validDate,
            remark: remark,
            confidance_level: "95.45%",
            is_active: true,
            effective_from: new Date().toISOString().split("T")[0],
            equipment_use_for_cali: [],
            master_equipment_list: "",
          });
        }

        if (payload.length > 0) {
          const { error } = await supabase.from("scopes").insert(payload);
          if (error) throw error;
        }

        setStatusMessage({
          type: "success",
          text: `Successfully imported ${payload.length} scope records into the database!`,
        });
      }

      setProgress(100);
    } catch (err: any) {
      setStatusMessage({ type: "error", text: `Import failed: ${err.message}` });
    } finally {
      setUploading(false);
    }
  };

  const activeMaster = MASTERS.find(m => m.id === selectedMaster)!;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6 max-w-6xl mx-auto pb-12"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Database className="text-brand-orange w-5 h-5" />
            <h1 className="text-xl font-bold text-text-primary tracking-tight">Direct Excel & CSV Master Data Uploader</h1>
          </div>
          <p className="text-xs text-text-secondary mt-1">
            Bulk upload spreadsheets directly into database tables with automatic column mapping, validation, and deduplication.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={activeMaster.viewUrl}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-xs text-brand-orange bg-orange-50 hover:bg-orange-100 font-medium px-3 py-1.5 rounded-lg border border-orange-200 transition-colors"
          >
            <span>View {activeMaster.title}</span>
            <ExternalLink size={12} />
          </Link>
        </div>
      </div>

      {/* Target Table Selector Tabs */}
      <div>
        <label className="block text-xs font-semibold text-text-secondary mb-2 uppercase tracking-wider">
          1. Select Target Master Table
        </label>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {MASTERS.map(m => {
            const isSelected = selectedMaster === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMaster(m.id)}
                className={`p-3 rounded-xl border text-left transition-all relative ${
                  isSelected
                    ? "bg-white border-brand-orange shadow-md ring-2 ring-brand-orange/20"
                    : "bg-white/60 border-border hover:bg-white hover:border-gray-300"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <Layers size={14} className={isSelected ? "text-brand-orange" : "text-text-muted"} />
                  {isSelected && <span className="w-2 h-2 rounded-full bg-brand-orange" />}
                </div>
                <div className={`text-xs font-semibold ${isSelected ? "text-brand-orange" : "text-text-primary"}`}>
                  {m.title}
                </div>
                <div className="text-[10px] text-text-muted mt-0.5 font-mono">
                  {m.tableName}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Master Info Banner */}
      <div className="bg-white border border-gray-300 rounded-xl p-4 flex items-center justify-between shadow-sm">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-orange-50 text-brand-orange mt-0.5">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="text-sm font-semibold text-text-primary flex items-center gap-2">
              <span>Selected Destination:</span>
              <span className="text-brand-orange bg-orange-50 px-2 py-0.5 rounded font-mono text-xs border border-orange-200">
                {activeMaster.tableName}
              </span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              {activeMaster.description}
            </p>
          </div>
        </div>
      </div>

      {/* Dropzone Upload Card */}
      <div className="bg-white rounded-2xl border border-border shadow-sm p-6">
        <label className="block text-xs font-semibold text-text-secondary mb-3 uppercase tracking-wider">
          2. Drop or Select Spreadsheet File (.xlsx, .xls, .csv)
        </label>

        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all ${
            isDragging
              ? "border-brand-orange bg-orange-50/50 scale-[0.99]"
              : "border-border hover:border-brand-orange/60 hover:bg-orange-50/20"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={onFileChange}
            className="hidden"
          />

          <div className="flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-full bg-brand-orange/10 flex items-center justify-center text-brand-orange">
              <Upload size={24} />
            </div>
            <div>
              <p className="text-sm font-semibold text-text-primary">
                Drag and drop your spreadsheet here, or <span className="text-brand-orange underline">browse file</span>
              </p>
              <p className="text-xs text-text-muted mt-1">
                Supports Excel (.xlsx, .xls) and CSV (.csv) files. Headers are automatically detected.
              </p>
            </div>
          </div>
        </div>

        {/* Selected File Details */}
        {fileName && (
          <div className="mt-4 p-4 rounded-xl bg-surface-subtle border border-border flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="text-brand-orange w-6 h-6" />
              <div>
                <div className="text-sm font-medium text-text-primary flex items-center gap-2">
                  <span>{fileName}</span>
                  <span className="text-[11px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">
                    {rawRows.length} rows detected
                  </span>
                </div>
                <div className="text-xs text-text-muted mt-0.5">
                  Detected columns: {columns.slice(0, 6).join(", ")}{columns.length > 6 ? ` + ${columns.length - 6} more` : ""}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={clearFile}
                className="p-2 text-text-muted hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                title="Remove file"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        )}

        {/* Status Message */}
        <AnimatePresence>
          {statusMessage && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className={`mt-4 p-3.5 rounded-xl border flex items-center gap-3 text-xs font-medium ${
                statusMessage.type === "success"
                  ? "bg-green-50 text-green-800 border-green-200"
                  : "bg-red-50 text-red-800 border-red-200"
              }`}
            >
              {statusMessage.type === "success" ? (
                <CheckCircle2 size={16} className="text-green-600 flex-shrink-0" />
              ) : (
                <AlertCircle size={16} className="text-red-600 flex-shrink-0" />
              )}
              <div className="flex-1">{statusMessage.text}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress Bar */}
        {uploading && (
          <div className="mt-4">
            <div className="flex justify-between text-xs text-text-secondary mb-1">
              <span>Uploading to database...</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-brand-orange transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Action Button */}
        {rawRows.length > 0 && (
          <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={clearFile}
              disabled={uploading}
              className="px-4 py-2 border border-border text-text-secondary rounded-lg text-xs font-medium hover:bg-surface-muted transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleUploadToDatabase}
              disabled={uploading}
              className="inline-flex items-center gap-2 bg-brand-orange text-white px-5 py-2 rounded-lg text-xs font-semibold hover:bg-orange-600 shadow-md shadow-orange-500/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              {uploading ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Importing {rawRows.length} Records...</span>
                </>
              ) : (
                <>
                  <Database size={14} />
                  <span>Upload {rawRows.length} Rows to {activeMaster.tableName}</span>
                  <ArrowRight size={14} />
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Data Preview Table */}
      {previewRows.length > 0 && (
        <div className="bg-white rounded-2xl border border-border shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-surface-subtle">
            <div className="flex items-center gap-2">
              <Eye size={16} className="text-text-secondary" />
              <h2 className="text-sm font-semibold text-text-primary">Previewing first 10 rows of {rawRows.length} total</h2>
            </div>
            <span className="text-xs text-text-muted">Target: <code className="text-brand-orange">{activeMaster.tableName}</code></span>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-surface-muted sticky top-0 border-b border-border z-10">
                <tr>
                  <th className="px-4 py-2.5 text-text-muted font-medium w-12 text-center">#</th>
                  {columns.map((c) => (
                    <th key={c} className="px-4 py-2.5 font-semibold text-text-primary whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {previewRows.map((r, i) => (
                  <tr key={i} className="hover:bg-orange-50/20 transition-colors">
                    <td className="px-4 py-2 text-text-muted text-center font-mono text-[11px]">{i + 1}</td>
                    {columns.map((c) => (
                      <td key={c} className="px-4 py-2 text-text-primary max-w-xs truncate font-mono text-[11px]">
                        {r[c] !== undefined && r[c] !== null ? String(r[c]) : "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </motion.div>
  );
}
