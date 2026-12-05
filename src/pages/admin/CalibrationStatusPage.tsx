import { motion } from "motion/react";
import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Table as TableIcon, Printer, ArrowLeft, Plus, Trash2, Mail, ExternalLink, Check, ChevronDown, Tag, AlertCircle } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useAuth, can } from "../../context/AuthContext";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import { supabase, isMissingSchemaError, type DbScope } from "../../lib/supabase";
import { dedupeGaugeNames, normalizeGaugeKey } from "../../lib/gaugeUtils";
import {
  calcReadingAverage,
  calcObservedErrorUm,
  calcTypeAStats,
  evaluateGoNoGoConformity,
  computeNextCalibDate,
  parseUncertaintyToMm,
  buildCertNumber,
  type ErrorSignMode,
} from "../../lib/calibCalculations";
import SendEmailModal from "../../components/SendEmailModal";
import { sendEmail, certificateEmailHtml, fetchPartyEmail } from "../../lib/emailService";
import { robotoFont } from "../../lib/RobotoFont";
import ComboSelect from "../../components/ComboSelect";
import CustomSelect from "../../components/CustomSelect";
import CalibDatasheet from "./calib/CalibDatasheet";
import CalibCertificate from "./calib/CalibCertificate";
import CalibSpecialTables from "./calib/CalibSpecialTables";
import {
  buildSpecialReadingRows,
  CalibSpecialData,
  createInitialSpecialData,
  getPresetRowsForCode,
  type ObsRow as SharedObsRow,
  parseStoredReadings,
} from "./calib/calibTypes";
import { resolveGaugeTemplateCode, TEMPLATE_META } from "../../lib/gaugeTypeConfig";
import { calcPlugGauge, calcSnapGauge, fmt4 } from "../inward/toleranceCalc";
import { swalError, swalInfo, swalSuccess, swalWarning } from "../../lib/sweetAlert";
import { isDateRangeValid } from "../../lib/validators";

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface CalibParameter {
  parameter: string;
  basicSize: number;
  specLimitMax: number;
  specLimitMin: number;
  wearLimit: number | null;
}

export interface CalibResult {
  parameter: string;
  row: "A" | "B";
  x1: number; x2: number; x3: number; avg: number;
}

export interface CalibJob {
  labId: string;
  name: string;
  identificationNo: string;
  specification: string;
  manuSr: string;
  process: string;
  dcNo: string;
  dcDate: string;
  calibDate: string;
  nextCalibDate: string;
  certNo: string;
  certIssueDate: string;
  ulrNo: string;
  srNo: string;
  make: string;
  lc: string;
  refIsStd: string;
  calibMethodUse: string;
  toleranceMethod: string;
  standardEquipment: string[];
  clientName: string;
  clientAddress: string;
  conditionOfGauge: string;
  dateReceived: string;
  traceability: string;
  referenceStd: string;
  calibTemp: string;
  uncertainty: string;
  calibLocation: string;
  observation: string;
  conformityStatement: string;
  remark: string;
  calibratedBy: string;
  approvedBy: string;
  parameters: CalibParameter[];
  results: CalibResult[];
  obsRows?: ObsRow[];
  gTypeCode?: number;
  specialData?: CalibSpecialData;
  typeAReadings: { x1: number; x2: number; x3: number; avg: number; stdDev: number };
  stdDevNote: string;
  status: "pending" | "generated";
  partyId?: string;
  unit?: string;
  scopeId?: string;
  overallResult?: "pass" | "wear" | "fail";
  _dbId?: string;
}

export interface InwardGaugeRow {
  id: string; // inward_item id
  sysId: string;
  iwn: string; // inward challan no
  billId: string;
  coName: string;
  partyId?: string;
  clientAddress?: string;
  clientDcNo?: string;
  clientDcDate?: string;
  inwardDate?: string;
  labId: string;
  name: string;
  gaugeName: string;
  gaugeType?: string;
  make?: string;
  specification: string;
  srNo: string;
  identificationNo: string;
  process: string;
  calibFrequency: string;
  unit: string;
  calibLocation: string;
  calibUnder: string;
  gaugeCondition: string;
  method: string;
  size: string;
  upperTolerance: string;
  lowerTolerance: string;
  parameters: any[];
  status: "pending" | "generated";
  certNo?: string;
  certType?: "nabl" | "non_nabl";
  createdAt: string;
  calibJob?: CalibJob;
}

type ObsRow = SharedObsRow;

function deriveGoNoGoResults(obsRows: ObsRow[]): CalibResult[] {
  const res: CalibResult[] = [];
  obsRows.forEach(rw => {
    const lower = (rw.dim || "").toLowerCase();
    const isNoGo = lower.includes("no go") || lower.includes("nogo");
    const isGo = !isNoGo && lower.includes("go");
    if (!isGo && !isNoGo) return;
    const rowAB: "A" | "B" = lower.includes("pos b") || lower.endsWith(" b") ? "B" : "A";
    res.push({
      parameter: isNoGo ? "No Go" : "Go",
      row: rowAB,
      x1: parseFloat(rw.r1) || 0,
      x2: parseFloat(rw.r2) || 0,
      x3: parseFloat(rw.r3) || 0,
      avg: parseFloat(rw.actual) || 0,
    });
  });
  return res;
}

// ─── Columns for ExportToolbar ────────────────────────────────────────────────

const TABLE_COLS: ColumnDef[] = [
  { key: "sn", label: "SN" },
  { key: "sysId", label: "SYS.ID" },
  { key: "iwn", label: "IWN" },
  { key: "coName", label: "CO. NAME" },
  { key: "labId", label: "LAB ID" },
  { key: "name", label: "NAME" },
  { key: "specification", label: "SPECIFICATION" },
  { key: "srNo", label: "SR NO" },
  { key: "identificationNo", label: "IDENTIFICATION NO" },
  { key: "process", label: "PROCESS" },
];

function sanitizePdfText(str: string): string {
  if (!str) return "";
  return str;
}

export function buildCalibCertPdfDoc(job: CalibJob) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" }) as any;
  const pageW = 210;
  const marginL = 10;
  const marginR = 10;
  const contentW = pageW - marginL - marginR;

  let activeFont = "helvetica";
  try {
    if (robotoFont && robotoFont.length > 1000) {
      doc.addFileToVFS("DejaVuSans.ttf", robotoFont);
      doc.addFont("DejaVuSans.ttf", "DejaVuSans", "normal");
      doc.setFont("DejaVuSans");
      activeFont = "DejaVuSans";
    } else {
      doc.setFont("helvetica");
    }
  } catch (e) {
    console.warn("Could not load DejaVuSans font:", e);
  }

  // Header Title
  doc.setFont(activeFont, "bold");
  doc.setFontSize(11);
  doc.text("VIKRAMADITYA METROLOGY CENTRE LLP", pageW / 2, 12, { align: "center" });
  doc.setFont(activeFont, "normal");
  doc.setFontSize(8);
  doc.text("Plot No. A-15/1, Near Ultratech M.I.D.C. Shiroli (P), Kolhapur 416 122", pageW / 2, 16, { align: "center" });
  doc.text("CALIBRATION CERTIFICATE", pageW / 2, 22, { align: "center" });

  const topInfo = [
    [
      `Name & Address of Client:\n${job.clientName}\n${job.clientAddress}`,
      `Client DC No & Date: ${job.dcNo || "-"} / ${job.dcDate || "-"}`,
      `Date of Receipt: ${job.dateReceived || "-"}`,
    ],
    [
      `Date of Calibration: ${job.calibDate || "-"}`,
      `Next Calibration Date: ${job.nextCalibDate || "-"}`,
      `Certificate No: ${job.certNo || job.labId}`,
    ],
  ].map(r => r.map(cell => sanitizePdfText(cell)));

  autoTable(doc, {
    startY: 28,
    body: topInfo,
    theme: "grid",
    styles: { font: activeFont, fontSize: 7, cellPadding: 1.5 },
    margin: { left: marginL, right: marginR },
  });

  const numFields = [
    ["Description of Instrument", `: ${job.name}`],
    ["Identification No / Make", `: ${job.identificationNo || "-"} / ${job.make || "-"}`],
    ["Manufacturer Sr. No", `: ${job.srNo || "-"}`],
    ["Specification", `: ${job.specification || "-"}`],
    ["Equipment Used", `: ${Array.isArray(job.standardEquipment) ? job.standardEquipment.join(", ") : "-"}`],
    ["Calibration Method", `: ${job.calibMethodUse || "Tolerance Method"}`],
    ["Environmental Conditions", `: ${job.calibTemp || "20°C ± 2°C & Humidity 40 to 60 % Rh."}`],
    ["Uncertainty of Measurement", `: ${job.uncertainty || "± 1 μm."}`],
    ["Location of Calibration", `: ${job.calibLocation || "Permanent Facility"}`],
    ["Remarks / Observations", `: ${job.observation || "Visually Ok"}`],
  ];

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 2,
    body: numFields,
    theme: "grid",
    styles: { font: activeFont, fontSize: 7, cellPadding: 1.5 },
    margin: { left: marginL, right: marginR },
    columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" } },
  });

  // Observation / Calibration Results Table
  const validObs = (job.obsRows || []).filter(r => r.dim || r.actual || r.r1);
  if (validObs.length > 0) {
    const unitLabel = (job.unit || "mm").toUpperCase();
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 3,
      head: [[
        `Measured Dim (${unitLabel})`,
        `Reading 1 (${unitLabel})`,
        `Reading 2 (${unitLabel})`,
        `Reading 3 (${unitLabel})`,
        `Actual (${unitLabel})`,
        "Observed Error (um)",
      ]],
      body: validObs.map(r => [r.dim || "-", r.r1 || "-", r.r2 || "-", r.r3 || "-", r.actual || "-", r.error || "-"]),
      theme: "grid",
      headStyles: { fillColor: [232, 93, 4], textColor: 255, fontSize: 7 },
      styles: { font: activeFont, fontSize: 7, cellPadding: 1.5, halign: "center" },
      margin: { left: marginL, right: marginR },
    });
  } else if (job.parameters && job.parameters.length > 0) {
    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 3,
      head: [["Parameter", "Basic Size", "Spec Max", "Spec Min", "Wear Limit"]],
      body: job.parameters.map(p => [
        p.parameter,
        String(p.basicSize ?? "-"),
        p.specLimitMax?.toFixed(4) ?? "-",
        p.specLimitMin?.toFixed(4) ?? "-",
        p.wearLimit !== null ? p.wearLimit.toFixed(4) : "-",
      ]),
      theme: "grid",
      headStyles: { fillColor: [232, 93, 4], textColor: 255, fontSize: 7 },
      styles: { font: activeFont, fontSize: 7, cellPadding: 1.5, halign: "center" },
      margin: { left: marginL, right: marginR },
    });
  }

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 3,
    body: [
      ["Conformity Statement", sanitizePdfText(`: ${job.conformityStatement || "-"}`)],
      ["Remark", sanitizePdfText(`: ${job.remark || "-"}`)],
      ["Calibrated By / Approved By", sanitizePdfText(`: ${job.calibratedBy || "-"}  /  ${job.approvedBy || "Authorized Signatory"}`)],
    ],
    theme: "grid",
    styles: { font: activeFont, fontSize: 7, cellPadding: 1.5 },
    margin: { left: marginL, right: marginR },
    columnStyles: { 0: { cellWidth: 50, fontStyle: "bold" } },
  });

  return doc;
}

// ─── Main Component: Certificate Master ─────────────────────────────────────────

export default function CalibrationStatusPage() {
  const { user } = useAuth();
  const today = new Date().toLocaleDateString("en-CA");

  // Search parameters for browser history navigation synchronization
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSubview = searchParams.get("subview") as ("table" | "form" | "datasheet" | "certificate" | null);

  // Active View mode: "table" (Certificate Master), "form" (NABL/NON NABL Form), "datasheet", "certificate"
  const [view, setViewState] = useState<"table" | "form" | "datasheet" | "certificate">(urlSubview || "table");

  // Keep view in sync when browser Back / Forward is clicked
  useEffect(() => {
    if (urlSubview && ["table", "form", "datasheet", "certificate"].includes(urlSubview)) {
      setViewState(urlSubview);
    } else {
      setViewState("table");
    }
  }, [urlSubview]);

  const changeView = (nextView: "table" | "form" | "datasheet" | "certificate") => {
    setViewState(nextView);
    if (nextView === "table") {
      setSearchParams({}, { replace: false });
    } else {
      setSearchParams({ subview: nextView }, { replace: false });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [formType, setFormType] = useState<"nabl" | "non_nabl">("nabl");

  // Filter mode in table view: "new" (Pending) or "view" (Generated Certificates)
  const [filterMode, setFilterMode] = useState<"new" | "view">("new");

  // Master Lists & Maps
  const [parties, setParties] = useState<{ id: string; name: string; address?: string; email?: string }[]>([]);
  const [partyNames, setPartyNames] = useState<string[]>([]);
  const [partyMap, setPartyMap] = useState<Record<string, { name: string; email: string; address: string }>>({});
  const [gaugeNames, setGaugeNames] = useState<string[]>([]);
  const [gaugeMetaMap, setGaugeMetaMap] = useState<Record<string, any>>({});
  const [scopesList, setScopesList] = useState<DbScope[]>([]);
  const [scopeEquipmentsMap, setScopeEquipmentsMap] = useState<Record<string, string[]>>({});
  const [equipmentsList, setEquipmentsList] = useState<{ id: string; name: string; code?: string }[]>([]);
  const [employeesList, setEmployeesList] = useState<{ id: string; name: string }[]>([]);

  // Raw data from database
  const [allInwardRows, setAllInwardRows] = useState<InwardGaugeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New Certificate Filter form
  const [newCompany, setNewCompany] = useState("ALL");
  const [newGauge, setNewGauge] = useState("ALL");
  const [newFrom, setNewFrom] = useState(today);
  const [newTo, setNewTo] = useState(today);
  const [newLabId, setNewLabId] = useState("");

  // View Certificate Filter form
  const [viewCompany, setViewCompany] = useState("ALL");
  const [viewGauge, setViewGauge] = useState("ALL");
  const [viewFrom, setViewFrom] = useState(today);
  const [viewTo, setViewTo] = useState(today);
  const [viewLabId, setViewLabId] = useState("");

  // Active filter state applied to table
  const [activeFilter, setActiveFilter] = useState<{
    mode: "new" | "view";
    company: string;
    gauge: string;
    from?: string;
    to?: string;
    labId?: string;
  }>({
    mode: "new",
    company: "ALL",
    gauge: "ALL",
  });

  // Table controls
  const [search, setSearch] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(TABLE_COLS.map(c => c.key));

  // Selected item for Form / Datasheet / Print
  const [selectedRow, setSelectedRow] = useState<InwardGaugeRow | null>(null);
  const [printLetterhead, setPrintLetterhead] = useState(true);
  const [activeCertJob, setActiveCertJob] = useState<CalibJob | null>(null);
  const [prevView, setPrevView] = useState<"table" | "form">("table");

  // Email modal
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailJob, setEmailJob] = useState<CalibJob | null>(null);

  // ── Form State for NABL / NON NABL Form (Images 3 & 4) ──
  const [fIssueDate, setFIssueDate] = useState(today);
  const [fCalibDate, setFCalibDate] = useState(today);
  const [fNextCalibDate, setFNextCalibDate] = useState("");
  const [fUlrNo, setFUlrNo] = useState("");
  const [fNomenclature, setFNomenclature] = useState("");
  const [fIdentNo, setFIdentNo] = useState("");
  const [fSerialNo, setFSerialNo] = useState("");
  const [fFreq, setFFreq] = useState("");
  const [gaugeMasterDims, setGaugeMasterDims] = useState<string[]>([]);
  const [freqWarning, setFreqWarning] = useState<string | null>(null);
  const [scopeWarning, setScopeWarning] = useState<string | null>(null);
  const [fLabId, setFLabId] = useState("");
  const [fSpec, setFSpec] = useState("");
  const [fTemp, setFTemp] = useState("20°C ± 2°C & Humidity 40 to 60 % Rh.");
  const [fScopeId, setFScopeId] = useState("");
  const [fUncertainty, setFUncertainty] = useState("± 1.12 µm.");
  const [fScopeId2, setFScopeId2] = useState("");
  const [fUncertainty2, setFUncertainty2] = useState("");
  const [fLocation, setFLocation] = useState("Permanent Facility");
  const [fCalibType, setFCalibType] = useState("Fully");
  const [fCondition, setFCondition] = useState("ok");
  const [fConformity, setFConformity] = useState("-");
  const [fOverallResult, setFOverallResult] = useState<"pass" | "wear" | "fail">("pass");
  const [fRemark, setFRemark] = useState("");
  const [fEquipmentUsed, setFEquipmentUsed] = useState<string[]>([]);
  const [fSelectedEquipToAdd, setFSelectedEquipToAdd] = useState("");
  const [errorSignMode, setErrorSignMode] = useState<ErrorSignMode>("actual_minus_measured");
  const [serialStatus, setSerialStatus] = useState<string>("");

  // Observations
  const [obsRows, setObsRows] = useState<ObsRow[]>([]);
  const [specialData, setSpecialData] = useState<CalibSpecialData>({ gTypeCode: 1 });
  const [fParallelism, setFParallelism] = useState("");
  const [fFlatness, setFFlatness] = useState("");
  const [typeAReadings, setTypeAReadings] = useState(["", "", "", "", ""]);
  const [fCalibratedBy, setFCalibratedBy] = useState(user?.name || "");
  const [fApprovedBy, setFApprovedBy] = useState("Authorized Signatory");
  const [savingCert, setSavingCert] = useState(false);

  // ── Fetch Master Data & Inward Records ──
  const fetchAllData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        partiesRes, gaugesRes, equipRes, empRes, itemsRes, jobsRes,
        scopesRes, scopeEqRes, jobParamsRes, jobReadingsRes, jobEquipRes, jobTypeARes, itemParamsRes,
      ] = await Promise.all([
        supabase.from("parties").select("id, name, address, email").order("name"),
        supabase.from("gauges").select("*").order("gauge_name"),
        supabase.from("equipments").select("id, equipment_name, code_no").order("equipment_name"),
        supabase.from("employees").select("id, name").order("name"),
        supabase.from("inward_items").select(`
          id, gauge_name, class, gauge_type, identification_no, calib_frequency,
          make, manu_sr_no, process, unit, calib_location, calib_under,
          gauge_condition, method, size, upper_tolerance, lower_tolerance,
          specification, lab_id, created_at,
          inward_bills(id, inward_no, party_id, inward_date, client_dc_no, client_dc_date)
        `).order("created_at", { ascending: false }),
        supabase.from("calib_jobs").select("*").eq("status", "generated"),
        supabase.from("scopes").select("*").order("created_at", { ascending: true }),
        supabase.from("scope_equipments").select("*"),
        supabase.from("calib_job_parameters").select("*"),
        supabase.from("calib_job_readings").select("*"),
        supabase.from("calib_job_equipments").select("*"),
        supabase.from("calib_type_a_readings").select("*"),
        supabase.from("inward_item_parameters").select("*").order("sort_order", { ascending: true }),
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (partiesRes.error) throw partiesRes.error;

      const pData = partiesRes.data ?? [];
      setParties(pData);
      setPartyNames(pData.map((p: any) => p.name));
      const pM: Record<string, { name: string; email: string; address: string }> = {};
      pData.forEach((p: any) => {
        pM[p.id] = { name: p.name, email: p.email ?? "", address: p.address ?? "" };
      });
      setPartyMap(pM);

      const gRows = gaugesRes.data ?? [];
      const { list: dedupedGauges } = dedupeGaugeNames(gRows.map((g: any) => g.gauge_name));
      setGaugeNames(dedupedGauges);
      const gMeta: Record<string, any> = {};
      gRows.forEach((g: any) => {
        if (g.gauge_name) {
          gMeta[normalizeGaugeKey(g.gauge_name)] = g;
        }
      });
      setGaugeMetaMap(gMeta);

      const eqRows = (equipRes.data ?? []).map((e: any) => ({
        id: e.id,
        name: `${e.equipment_name}${e.code_no ? ` | ${e.code_no}` : ""}`,
      }));
      setEquipmentsList(eqRows);
      const eqById: Record<string, string> = {};
      eqRows.forEach(e => { eqById[e.id] = e.name; });

      const empRows = (empRes.data ?? []).map((e: any) => ({ id: e.id, name: e.name }));
      setEmployeesList(empRows);
      const empNameById: Record<string, string> = {};
      empRows.forEach(e => { empNameById[e.id] = e.name; });

      const sData = (scopesRes.data ?? []) as DbScope[];
      setScopesList(sData);
      const sEqMap: Record<string, string[]> = {};
      (scopeEqRes.data ?? []).forEach((se: any) => {
        if (!se.scope_id) return;
        const label = eqById[se.equipment_id] || se.equipment_name || "";
        if (!label) return;
        if (!sEqMap[se.scope_id]) sEqMap[se.scope_id] = [];
        sEqMap[se.scope_id].push(label);
      });
      setScopeEquipmentsMap(sEqMap);

      // Inward item derived Go/No-Go parameters (when inward_item_parameters table exists)
      const inwardParamsByItem: Record<string, CalibParameter[]> = {};
      if (!itemParamsRes.error && itemParamsRes.data) {
        (itemParamsRes.data as any[]).forEach(ip => {
          if (!ip.inward_item_id) return;
          if (!inwardParamsByItem[ip.inward_item_id]) inwardParamsByItem[ip.inward_item_id] = [];
          inwardParamsByItem[ip.inward_item_id].push({
            parameter: ip.parameter || "",
            basicSize: Number(ip.basic_size) || 0,
            specLimitMax: Number(ip.spec_limit_max) || 0,
            specLimitMin: Number(ip.spec_limit_min) || 0,
            wearLimit: ip.wear_limit != null && ip.wear_limit !== "" ? Number(ip.wear_limit) : null,
          });
        });
      }

      // Index child tables by live schema columns (job_id, parameter_id) AND fallback columns
      const paramsByJob: Record<string, CalibParameter[]> = {};
      const paramIdToJobId: Record<string, string> = {};
      const paramMetaById: Record<string, any> = {};
      (jobParamsRes.data ?? []).forEach((pr: any) => {
        const jId = pr.job_id || pr.calib_job_id;
        if (!jId) return;
        if (pr.id) {
          paramIdToJobId[pr.id] = jId;
          paramMetaById[pr.id] = pr;
        }
        const pName = pr.parameter_name || pr.parameter || "";
        if (pName === "Observations") return; // synthetic container for variable checkpoints
        if (!paramsByJob[jId]) paramsByJob[jId] = [];
        paramsByJob[jId].push({
          parameter: pName,
          basicSize: Number(pr.nominal_value ?? pr.basic_size) || 0,
          specLimitMax: Number(pr.spec_limit_max) || 0,
          specLimitMin: Number(pr.spec_limit_min) || 0,
          wearLimit: pr.wear_limit != null && pr.wear_limit !== "" ? Number(pr.wear_limit) : null,
        });
      });

      const rawReadingsByJob: Record<string, any[]> = {};
      (jobReadingsRes.data ?? []).forEach((rd: any) => {
        const jId = rd.calib_job_id || paramIdToJobId[rd.parameter_id];
        if (!jId) return;
        const pMeta = paramMetaById[rd.parameter_id];
        if (!rawReadingsByJob[jId]) rawReadingsByJob[jId] = [];
        rawReadingsByJob[jId].push({
          ...rd,
          location_name: rd.parameter || rd.location_name || pMeta?.nominal_value || pMeta?.parameter_name || rd.row_label || "",
        });
      });

      const equipByJob: Record<string, string[]> = {};
      (jobEquipRes.data ?? []).forEach((je: any) => {
        const jId = je.job_id || je.calib_job_id;
        if (!jId) return;
        const label = je.equipment_name || eqById[je.equipment_id] || "";
        if (!label) return;
        if (!equipByJob[jId]) equipByJob[jId] = [];
        equipByJob[jId].push(label);
      });

      const typeAByJob: Record<string, number[]> = {};
      if (!jobTypeARes.error && jobTypeARes.data) {
        (jobTypeARes.data as any[]).forEach(ta => {
          if (!ta.calib_job_id) return;
          const nums = [ta.r1, ta.r2, ta.r3, ta.r4, ta.r5, ta.r6, ta.r7, ta.r8, ta.r9, ta.r10]
            .filter(v => v !== null && v !== undefined && !isNaN(Number(v)))
            .map(Number);
          typeAByJob[ta.calib_job_id] = nums;
        });
      } else if (jobTypeARes.error && !isMissingSchemaError(jobTypeARes.error)) {
        console.warn("calib_type_a_readings warning:", jobTypeARes.error.message);
      }

      // Map certified jobs by inward_item_id and lab_id
      const jobMapByItemId: Record<string, any> = {};
      const jobMapByLabId: Record<string, any> = {};
      (jobsRes.data ?? []).forEach((j: any) => {
        if (j.inward_item_id) jobMapByItemId[j.inward_item_id] = j;
        if (j.lab_id) {
          jobMapByLabId[String(j.lab_id).trim().toLowerCase()] = j;
        }
      });

      // Map inward items
      const rows: InwardGaugeRow[] = (itemsRes.data ?? []).map((r: any, idx: number) => {
        const bill = r.inward_bills;
        const pId = bill?.party_id;
        const coName = pM[pId]?.name ?? pId ?? "—";
        const cleanLab = String(r.lab_id ?? "").trim().toLowerCase();
        const existingJob = jobMapByItemId[r.id] || (cleanLab ? jobMapByLabId[cleanLab] : null);
        const typeANums = existingJob ? (typeAByJob[existingJob.id] ?? []) : [];
        const typeAStats = calcTypeAStats(typeANums);

        const gCodeResolved = resolveGaugeTemplateCode(r.gauge_type, r.gauge_name);
        const parsedStored = existingJob ? parseStoredReadings(rawReadingsByJob[existingJob.id] ?? [], gCodeResolved) : null;
        const restoredObs = parsedStored?.obsRows ?? [];
        const restoredSpecial = parsedStored?.specialData;

        const calibJobObj: CalibJob | undefined = existingJob ? {
          labId: existingJob.lab_id || r.lab_id,
          name: existingJob.name || r.gauge_name,
          identificationNo: existingJob.identification_no || r.identification_no || "",
          specification: existingJob.specification || r.specification || "",
          manuSr: existingJob.manu_sr || r.manu_sr_no || "",
          process: existingJob.process || r.process || "",
          dcNo: existingJob.dc_no || bill?.client_dc_no || "",
          dcDate: existingJob.dc_date || bill?.client_dc_date || "",
          calibDate: existingJob.calib_date || "",
          nextCalibDate: existingJob.next_calib_date || computeNextCalibDate(existingJob.calib_date || "", r.calib_frequency || ""),
          certNo: existingJob.cert_no || "",
          certIssueDate: existingJob.cert_issue_date || "",
          ulrNo: existingJob.ulr_no || "",
          srNo: existingJob.sr_no || r.manu_sr_no || "",
          make: existingJob.make || r.make || "",
          lc: existingJob.lc || "",
          refIsStd: existingJob.ref_is_std || "",
          calibMethodUse: existingJob.calib_method_use || r.method || "",
          toleranceMethod: existingJob.calib_method_use || r.method || "",
          standardEquipment: equipByJob[existingJob.id]?.length
            ? equipByJob[existingJob.id]
            : (Array.isArray(existingJob.standard_equipment) ? existingJob.standard_equipment : []),
          clientName: coName,
          clientAddress: pM[pId]?.address ?? "",
          conditionOfGauge: existingJob.condition_of_gauge || r.gauge_condition || "ok",
          dateReceived: existingJob.date_received || bill?.inward_date || "",
          traceability: existingJob.traceability || "",
          referenceStd: existingJob.ref_is_std || "",
          calibTemp: existingJob.calib_temp || "20°C ± 2°C & Humidity 40 to 60 % Rh.",
          uncertainty: existingJob.uncertainty || "",
          calibLocation: existingJob.calib_location || r.calib_location || "Permanent Facility",
          observation: existingJob.observation || "Visually Ok",
          conformityStatement: existingJob.conformity_statement || "-",
          remark: existingJob.remark || "",
          calibratedBy: existingJob.calibrated_by || empNameById[existingJob.calibrated_by_id] || "",
          approvedBy: existingJob.approved_by || empNameById[existingJob.approved_by_id] || "Authorized Signatory",
          parameters: paramsByJob[existingJob.id] ?? inwardParamsByItem[r.id] ?? [],
          results: deriveGoNoGoResults(restoredObs),
          obsRows: restoredObs,
          gTypeCode: restoredSpecial?.gTypeCode ?? gCodeResolved,
          specialData: restoredSpecial,
          typeAReadings: {
            x1: typeANums[0] ?? 0,
            x2: typeANums[1] ?? 0,
            x3: typeANums[2] ?? 0,
            avg: typeAStats.mean,
            stdDev: typeAStats.stdDevUm,
          },
          stdDevNote: existingJob.std_dev_note || "",
          status: "generated",
          partyId: pId,
          unit: r.unit || "mm",
          overallResult: existingJob.overall_result || "pass",
          _dbId: existingJob.id,
        } : undefined;

        return {
          id: r.id,
          sysId: `${String(idx + 193700).slice(0, 6)} #${idx + 1}`,
          iwn: bill?.inward_no ? String(bill.inward_no) : (bill?.id ? String(bill.id).slice(0, 8) : "—"),
          billId: bill?.id ?? "",
          coName: coName,
          partyId: pId,
          clientAddress: pM[pId]?.address ?? "",
          clientDcNo: bill?.client_dc_no ?? "",
          clientDcDate: bill?.client_dc_date ?? "",
          inwardDate: bill?.inward_date ?? "",
          labId: r.lab_id || "—",
          name: `${r.gauge_name || ""}${r.make ? `, ${r.make}` : ""}`,
          gaugeName: r.gauge_name || "",
          specification: r.specification || (r.size ? `${r.size} ${r.unit || "mm"}` : "—"),
          srNo: r.manu_sr_no || "—",
          make: r.make || "",
          gaugeType: r.gauge_type || "",
          identificationNo: r.identification_no || "—",
          process: r.process ? (r.process.includes("NABL") ? r.process : `NABL ${r.process}`) : "NABL Calibration",
          calibFrequency: r.calib_frequency ? String(r.calib_frequency).trim() : "",
          unit: r.unit || "mm",
          calibLocation: r.calib_location || "Permanent Facility",
          calibUnder: r.calib_under || "NABL",
          gaugeCondition: r.gauge_condition || "ok",
          method: r.method || "Tolerance Method",
          size: r.size || "",
          upperTolerance: r.upper_tolerance || "",
          lowerTolerance: r.lower_tolerance || "",
          parameters: inwardParamsByItem[r.id]?.length
            ? inwardParamsByItem[r.id]
            : (() => {
                const D = parseFloat(r.size || "");
                const UT = parseFloat(r.upper_tolerance || "");
                const LT = parseFloat(r.lower_tolerance || "");
                if (isNaN(D) || isNaN(UT) || isNaN(LT)) return [];
                const u = String(r.unit || "").toLowerCase() === "inch" ? "inch" : "mm";
                const isSnap = ["ID Limit Gauge", "Fixed Snap Gauge", "Snap Gauge", "Go,No-go Ring gauge", "Plain Ring Gauge", "RING GAUGE (GO/NOGO)", "Width Gauge (Snap Type)", "FLUSH PIN GAUGE (SNAP TYPE)"].includes(r.gauge_type || "");
                const res = isSnap ? calcSnapGauge(D, UT, LT, u) : calcPlugGauge(D, UT, LT, u);
                return [
                  { parameter: "Go", basicSize: Number(fmt4(res.go.basicSize)), specLimitMax: Number(fmt4(res.go.specLimitMax)), specLimitMin: Number(fmt4(res.go.specLimitMin)), wearLimit: Number(fmt4(res.go.wearLimit)) },
                  { parameter: "No Go", basicSize: Number(fmt4(res.noGo.basicSize)), specLimitMax: Number(fmt4(res.noGo.specLimitMax)), specLimitMin: Number(fmt4(res.noGo.specLimitMin)), wearLimit: null },
                ];
              })(),
          status: existingJob ? "generated" : "pending",
          certNo: existingJob?.cert_no,
          createdAt: r.created_at ?? "",
          calibJob: calibJobObj,
        };
      });

      setAllInwardRows(rows);
    } catch (err: any) {
      setError(err.message || "Failed to load certificate data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // ── Filtered Rows based on Active Filter (New Certificate vs View Certificate) ──
  const displayedRows = allInwardRows.filter(row => {
    // 1. Status Filter (Pending for "new", Generated for "view")
    if (activeFilter.mode === "new" && row.status !== "pending") return false;
    if (activeFilter.mode === "view" && row.status !== "generated") return false;

    // 2. Company Filter
    if (activeFilter.company && activeFilter.company !== "ALL" && row.coName !== activeFilter.company) {
      return false;
    }

    // 3. Gauge Name Filter
    if (activeFilter.gauge && activeFilter.gauge !== "ALL" && !row.name.toLowerCase().includes(activeFilter.gauge.toLowerCase())) {
      return false;
    }

    // 4. Lab ID Filter (exact/partial Lab ID lookup should not be hidden by default today date range)
    const hasLabFilter = Boolean(activeFilter.labId && activeFilter.labId.trim());
    if (hasLabFilter) {
      if (!row.labId.toLowerCase().includes(activeFilter.labId!.trim().toLowerCase())) {
        return false;
      }
    } else {
      // 5. Date Filter (only applied when not doing a targeted Lab ID lookup)
      const rowDate = row.inwardDate || row.createdAt.slice(0, 10);
      if (activeFilter.from && rowDate && rowDate < activeFilter.from) {
        return false;
      }
      if (activeFilter.to && rowDate && rowDate > activeFilter.to) {
        return false;
      }
    }

    // 6. Free text search
    if (search.trim()) {
      const q = search.toLowerCase();
      const match = [row.iwn, row.coName, row.labId, row.name, row.specification, row.srNo, row.identificationNo].some(
        val => (val ?? "").toLowerCase().includes(q)
      );
      if (!match) return false;
    }

    return true;
  });

  const totalPages = Math.ceil(displayedRows.length / rowsPerPage);
  const paginatedRows = displayedRows.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const exportData = displayedRows.map((r, idx) => ({
    sn: idx + 1,
    sysId: r.sysId,
    iwn: r.iwn,
    coName: r.coName,
    labId: r.labId,
    name: r.name,
    specification: r.specification,
    srNo: r.srNo,
    identificationNo: r.identificationNo,
    process: r.process,
  }));

  // ── Helper: Parse count from calibFrequency (e.g. "5", "5 nos" -> 5) ──
  const parseFreqCount = (val?: string): number => {
    if (!val) return 0;
    const match = String(val).trim().match(/\d+/);
    if (!match) return 0;
    const n = parseInt(match[0], 10);
    return isNaN(n) ? 0 : n;
  };

  // ── Helper: Fetch master readings for gauge from reading_masters ──
  const fetchMasterReadingsForGauge = async (gaugeName: string, altName?: string): Promise<string[]> => {
    try {
      const { data, error } = await supabase
        .from("reading_masters")
        .select("*");

      if (error || !data || data.length === 0) return [];

      const t1 = normalizeGaugeKey(gaugeName);
      const t2 = normalizeGaugeKey(altName || "");

      // 1. Exact normalized match
      let matched = data.filter((item: any) => {
        const mg = normalizeGaugeKey(item.gauge_type);
        return mg && (mg === t1 || (t2 && mg === t2));
      });

      // 2. Substring match if no exact match found
      if (matched.length === 0) {
        matched = data.filter((item: any) => {
          const mg = normalizeGaugeKey(item.gauge_type);
          if (!mg) return false;
          return (t1 && (t1.includes(mg) || mg.includes(t1))) || (t2 && (t2.includes(mg) || mg.includes(t2)));
        });
      }

      if (matched.length === 0) return [];

      const parseNumeric = (val: string): number => {
        if (!val) return 0;
        const num = parseFloat(String(val).replace(/,/g, "").trim());
        return isNaN(num) ? 0 : num;
      };

      // Sort ascending by numeric value
      matched.sort((a: any, b: any) => {
        const valA = a.parameter_name || a.nominal_value || "";
        const valB = b.parameter_name || b.nominal_value || "";
        return parseNumeric(valA) - parseNumeric(valB);
      });

      // Format dimension values cleanly (e.g. "0.0000" -> "0", "20.0000" -> "20", "0.025" -> "0.025")
      return matched.map((item: any) => {
        const raw = (item.parameter_name || item.nominal_value || "").trim();
        const num = parseNumeric(raw);
        if (raw !== "" && !isNaN(num)) {
          return num % 1 === 0 ? String(num) : String(parseFloat(num.toFixed(4)));
        }
        return raw;
      });
    } catch (err) {
      console.error("Failed to fetch reading masters for gauge:", err);
      return [];
    }
  };

  // ── Open NABL / NON NABL Form (Images 3 & 4) ──
  const handleOpenCertificateForm = async (row: InwardGaugeRow, type: "nabl" | "non_nabl") => {
    setSelectedRow(row);
    setFormType(type);

    const gKey = normalizeGaugeKey(row.gaugeName || row.name);
    const gMeta = gaugeMetaMap[gKey];
    const matchedScope = scopesList.find(s => {
      const sg = normalizeGaugeKey(s.gauge_name || "");
      const st = normalizeGaugeKey((s as any).gauge_type || "");
      return (sg && (sg === gKey || gKey.includes(sg) || sg.includes(gKey))) ||
             (st && (st === gKey || gKey.includes(st)));
    });

    if (type === "nabl" && scopesList.length > 0 && !matchedScope) {
      setScopeWarning(`Warning: "${row.gaugeName || row.name}" was not matched in active NABL Scope Register. Verify scope coverage or switch to NON-NABL.`);
    } else {
      setScopeWarning(null);
    }

    // Determine error sign mode per original VMC logic:
    // Determine template code & error sign mode per original VMC g_type architecture
    const gCode = resolveGaugeTemplateCode(row.gaugeType, row.gaugeName || row.name);
    const tplMeta = TEMPLATE_META[gCode];
    setErrorSignMode(tplMeta.errorSign);

    const existing = row.calibJob;
    if (existing?.specialData) {
      setSpecialData(existing.specialData);
    } else {
      setSpecialData(createInitialSpecialData(gCode, row.specification, row.parameters));
    }
    const initCalibDate = existing?.calibDate || today;
    setFIssueDate(existing?.certIssueDate || today);
    setFCalibDate(initCalibDate);
    setFNextCalibDate(existing?.nextCalibDate || computeNextCalibDate(initCalibDate, row.calibFrequency || "12"));
    setFUlrNo(type === "nabl" ? (existing?.ulrNo || "TC00002600000000F") : "");
    setFNomenclature(existing?.name || row.name);
    setFIdentNo(existing?.identificationNo || (row.identificationNo !== "—" ? row.identificationNo : ""));
    setFSerialNo(existing?.srNo || (row.srNo !== "—" ? row.srNo : ""));
    setFFreq(row.calibFrequency || "");
    setFLabId(existing?.labId || (row.labId !== "—" ? row.labId : ""));
    setFSpec(existing?.specification || (row.specification !== "—" ? row.specification : ""));
    setFTemp(existing?.calibTemp || "20°C ± 2°C & Humidity 40 to 60 % Rh.");

    const scopeSr = matchedScope ? String(matchedScope.sr_no ?? matchedScope.id) : "";
    setFScopeId(existing?.scopeId || scopeSr);
    setFUncertainty(existing?.uncertainty || (matchedScope?.cmc ? `± ${matchedScope.cmc}` : "± 1.12 µm."));
    setFScopeId2("");
    setFUncertainty2("");
    setFLocation(existing?.calibLocation || row.calibLocation || "Permanent Facility");
    setFCalibType("Fully");
    setFCondition(existing?.conditionOfGauge || row.gaugeCondition || "ok");
    setFConformity(existing?.conformityStatement || "-");
    setFOverallResult(existing?.overallResult || "pass");
    setFRemark(existing?.remark || "");
    setFCalibratedBy(existing?.calibratedBy || user?.name || employeesList[0]?.name || "");
    setFApprovedBy(existing?.approvedBy || "Authorized Signatory");

    // Preload Standard Equipment from existing job or scope_equipments
    if (existing?.standardEquipment?.length) {
      setFEquipmentUsed(existing.standardEquipment);
    } else if (matchedScope && scopeEquipmentsMap[matchedScope.id]?.length) {
      setFEquipmentUsed(scopeEquipmentsMap[matchedScope.id]);
    } else {
      setFEquipmentUsed([]);
    }

    // Dynamic checkpoint population from existing obsRows, Go/No-Go parameters, or reading_masters
    const masterDims = await fetchMasterReadingsForGauge(row.gaugeName, row.name);
    setGaugeMasterDims(masterDims);

    const rawFreq = (row.calibFrequency || "").trim();
    const freqCount = parseFreqCount(rawFreq);

    if (!rawFreq || freqCount <= 0) {
      setFreqWarning("Invalid frequency limit: Calibration frequency is not set for this gauge. Please specify a frequency limit (e.g. 5).");
    } else if (masterDims.length > 0 && freqCount > masterDims.length) {
      setFreqWarning(`Frequency limit exceeded: The entered frequency (${freqCount}) exceeds the ${masterDims.length} readings registered in Reading Master for ${row.name}. Sliced to maximum available (${masterDims.length}) checkpoints.`);
    } else {
      setFreqWarning(null);
    }

    if (existing?.obsRows && existing.obsRows.length > 0) {
      setObsRows(existing.obsRows);
    } else if ([8, 9, 13, 16, 31, 44, 51].includes(gCode)) {
      if (gCode === 44 && masterDims.length > 0) {
        setObsRows(masterDims.map(d => ({ dim: d, r1: "", r2: "", r3: "", actual: "", error: "" })));
      } else {
        const preset = getPresetRowsForCode(gCode, row.size);
        setObsRows(preset.length > 0 ? preset : [{ dim: row.size || "0", r1: "", r2: "", r3: "", actual: "", error: "" }]);
      }
    } else if (gCode === 5 && Array.isArray(row.parameters) && row.parameters.length > 0) {
      setObsRows(row.parameters.map((p: any) => ({
        dim: String(p.basicSize || p.parameter || ""),
        r1: "", r2: "", r3: "", actual: "", error: "",
      })));
    } else if (Array.isArray(row.parameters) && row.parameters.length > 0 && masterDims.length === 0) {
      // Attribute Go/No-Go gauge rows (Pos A & Pos B for each parameter)
      const attrRows: ObsRow[] = [];
      row.parameters
        .filter((p: any) => !["Taper Angle", "Gauge Length 1", "Gauge Length 2"].includes(p.parameter || ""))
        .forEach((p: any) => {
          const label = p.parameter || "Go";
          const nominal = p.basicSize ?? row.size ?? "";
          attrRows.push({ dim: `${label} Pos A (${nominal})`, r1: "", r2: "", r3: "", actual: "", error: "" });
          attrRows.push({ dim: `${label} Pos B (${nominal})`, r1: "", r2: "", r3: "", actual: "", error: "" });
        });
      setObsRows(attrRows);
    } else {
      let initialDims: string[] = [];
      if (masterDims.length > 0) {
        initialDims = freqCount > 0 ? masterDims.slice(0, freqCount) : masterDims;
      } else {
        const fallbackDims = gMeta?.is_std ? ["0", "25", "50", "75", "100"] : ["0", "20", "50", "100", "150", "200", "300"];
        initialDims = freqCount > 0 ? fallbackDims.slice(0, freqCount) : fallbackDims;
      }
      setObsRows(initialDims.map(d => ({ dim: d, r1: "", r2: "", r3: "", actual: "", error: "" })));
    }

    setFParallelism("");
    setFFlatness("");
    if (existing?.typeAReadings && (existing.typeAReadings.x1 || existing.typeAReadings.x2)) {
      setTypeAReadings([
        existing.typeAReadings.x1 ? String(existing.typeAReadings.x1) : "",
        existing.typeAReadings.x2 ? String(existing.typeAReadings.x2) : "",
        existing.typeAReadings.x3 ? String(existing.typeAReadings.x3) : "",
        "",
        "",
      ]);
    } else {
      setTypeAReadings(["", "", "", "", ""]);
    }

    changeView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ── Handle Frequency Change inside Form (Dynamically re-slices observations) ──
  const handleFreqChange = (newFreqVal: string) => {
    setFFreq(newFreqVal);
    const trimmed = newFreqVal.trim();
    const n = parseFreqCount(trimmed);

    if (!trimmed || n <= 0) {
      setFreqWarning("Invalid frequency limit: Calibration frequency is not set or cannot be 0. Please specify a valid frequency limit (e.g. 5).");
    } else if (gaugeMasterDims.length > 0 && n > gaugeMasterDims.length) {
      setFreqWarning(`Frequency limit exceeded: The entered frequency (${n}) exceeds the ${gaugeMasterDims.length} readings available in Reading Master for this gauge.`);
    } else {
      setFreqWarning(null);
    }

    if (n > 0) {
      const baseList = gaugeMasterDims.length > 0
        ? gaugeMasterDims
        : ["0", "20", "50", "100", "150", "200", "300"];
      const targetDims = baseList.slice(0, n);
      setObsRows(prev => {
        return targetDims.map((dim, idx) => {
          if (prev[idx]) {
            return { ...prev[idx], dim: prev[idx].dim || dim };
          }
          return { dim, r1: "", r2: "", r3: "", actual: "", error: "" };
        });
      });
    }
  };

  // ── Live Calculation in Observation Rows ──
  const calcObservedError = (dimStr: string, actualStr: string): string => {
    // Parse numeric nominal even if dimStr is "Go Pos A (20.0000)"
    const cleaned = String(dimStr).includes("(")
      ? String(dimStr).match(/\(([^)]+)\)/)?.[1] || dimStr
      : dimStr;
    return calcObservedErrorUm(cleaned, actualStr, errorSignMode);
  };

  const recomputeAutoConformity = (rows: ObsRow[]) => {
    if (!selectedRow?.parameters || selectedRow.parameters.length === 0) return;
    const goParam = selectedRow.parameters.find((p: any) => String(p.parameter || "").toLowerCase() === "go");
    const noGoParam = selectedRow.parameters.find((p: any) => String(p.parameter || "").toLowerCase().includes("no"));
    if (!goParam && !noGoParam) return;

    const goReadings: number[] = [];
    const noGoReadings: number[] = [];
    rows.forEach((rw, idx) => {
      const act = parseFloat(rw.actual);
      if (isNaN(act)) return;
      const dLow = rw.dim.toLowerCase();
      if (dLow.includes("no go") || dLow.includes("nogo") || idx >= 2) noGoReadings.push(act);
      else goReadings.push(act);
    });
    if (goReadings.length === 0 && noGoReadings.length === 0) return;

    const lowerG = (selectedRow.gaugeName || "").toLowerCase();
    const isIdShaft = lowerG.includes("snap") || lowerG.includes("ring");
    const conf = evaluateGoNoGoConformity({
      goSpecMin: parseFloat(goParam?.specLimitMin) || 0,
      goSpecMax: parseFloat(goParam?.specLimitMax) || 0,
      goWearLimit: goParam?.wearLimit ? parseFloat(goParam.wearLimit) : null,
      noGoSpecMin: parseFloat(noGoParam?.specLimitMin) || 0,
      noGoSpecMax: parseFloat(noGoParam?.specLimitMax) || 0,
      goReadings,
      noGoReadings,
      uncertaintyMm: parseUncertaintyToMm(fUncertainty),
      direction: isIdShaft ? "id_shaft" : "od_hole",
    });
    setFConformity(conf.conformityStatement);
    setFOverallResult(conf.overallResult);
  };

  const handleObsChange = (
    idx: number,
    field: "dim" | "r1" | "r2" | "r3" | "actual" | "error",
    val: string
  ) => {
    setObsRows(prev => {
      const next = [...prev];
      const item = { ...next[idx], [field]: val };
      const avgDecimals: 3 | 4 = selectedRow?.parameters?.length ? 3 : 4;

      if (field === "dim") {
        if (item.actual.trim() !== "") {
          const err = calcObservedError(val, item.actual);
          if (err !== "") item.error = err;
        }
      } else if (field === "r1" || field === "r2" || field === "r3") {
        const avgStr = calcReadingAverage([item.r1, item.r2, item.r3], avgDecimals);
        if (avgStr !== "") {
          item.actual = avgStr;
          if (item.dim.trim() !== "") {
            const err = calcObservedError(item.dim, item.actual);
            if (err !== "") item.error = err;
          }
        }
      } else if (field === "actual") {
        if (val.trim() !== "" && item.dim.trim() !== "") {
          const err = calcObservedError(item.dim, val);
          if (err !== "") item.error = err;
        } else if (val.trim() === "") {
          item.error = "";
        }
      }

      next[idx] = item;
      recomputeAutoConformity(next);
      return next;
    });
  };

  // ── Web Serial Sylvac Instrument Integration (4800 baud, 7E2) ──
  const handleConnectSerial = async () => {
    const navSerial = (navigator as any).serial;
    if (!navSerial) {
      swalInfo("Web Serial Not Supported", "Use Chromium-based Chrome/Edge over HTTPS or localhost to read Sylvac gauges via RS-232/USB.");
      return;
    }
    try {
      const port = await navSerial.requestPort();
      await port.open({ baudRate: 4800, dataBits: 7, stopBits: 2, parity: "even" });
      setSerialStatus("Connected (4800 7E2) — listening...");
      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      let buf = "";
      (async () => {
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) {
              buf += value;
              const lines = buf.split(/[\r\n]+/);
              buf = lines.pop() || "";
              for (const ln of lines) {
                const match = ln.match(/[-+]?\d*\.?\d+/);
                if (match) {
                  setSerialStatus(`Last reading: ${match[0]}`);
                  const active = document.activeElement as HTMLInputElement | null;
                  if (active && active.id.startsWith("obs-actual-")) {
                    const rowIdx = parseInt(active.id.replace("obs-actual-", ""), 10);
                    if (!isNaN(rowIdx)) handleObsChange(rowIdx, "actual", match[0]);
                  }
                }
              }
            }
          }
        } catch {
          setSerialStatus("Serial disconnected");
        }
      })();
    } catch (e: any) {
      if (e?.name !== "NotFoundError") {
        swalError("Serial Connection Failed", e?.message || "Unknown error");
      }
    }
  };

  const handleAddObsRow = () => {
    setObsRows(prev => [...prev, { dim: "", r1: "", r2: "", r3: "", actual: "", error: "" }]);
  };

  const handleRemoveObsRow = (idx: number) => {
    setObsRows(prev => prev.filter((_, i) => i !== idx));
  };

  // ── Open Calibration Data Sheet (Image 2) ──
  const handleOpenDatasheet = (row: InwardGaugeRow) => {
    setSelectedRow(row);
    changeView("datasheet");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ── Helper to build complete CalibJob using row info, master data, and live form inputs ──
  const buildJobFromRow = (row?: InwardGaugeRow | null): CalibJob => {
    const r = row || selectedRow;
    const clientP = r?.partyId ? partyMap[r.partyId] : null;
    const coName = r?.coName && r.coName !== "—" ? r.coName : (clientP?.name || "VIKRAMADITYA METROLOGY CENTRE LLP");
    const coAddr = r?.clientAddress || clientP?.address || "Plot No. A-15/1, Near Ultratech M.I.D.C. Shiroli (P), Kolhapur 416 122";

    const eqList = fEquipmentUsed.length > 0
      ? fEquipmentUsed
      : (r?.calibJob?.standardEquipment && r.calibJob.standardEquipment.length > 0
        ? r.calibJob.standardEquipment
        : []);

    const gKey = normalizeGaugeKey(r?.gaugeName || r?.name || fNomenclature || "");
    const gMeta = gaugeMetaMap[gKey];
    const typeANums = typeAReadings.map(v => parseFloat(v)).filter(v => !isNaN(v));
    const typeAStats = calcTypeAStats(typeANums);

    return {
      labId: fLabId || r?.labId || "",
      name: fNomenclature || r?.name || "",
      identificationNo: fIdentNo || r?.identificationNo || "—",
      specification: fSpec || r?.specification || "—",
      manuSr: fSerialNo || r?.srNo || "—",
      process: r?.process || (formType === "nabl" ? "NABL Calibration" : "NON NABL Calibration"),
      dcNo: r?.clientDcNo || "—",
      dcDate: r?.clientDcDate || "—",
      calibDate: fCalibDate || today,
      nextCalibDate: fNextCalibDate || r?.calibJob?.nextCalibDate || computeNextCalibDate(fCalibDate || today, fFreq || r?.calibFrequency || "12"),
      certNo: r?.certNo || r?.calibJob?.certNo || buildCertNumber(gMeta?.cert_code, 1),
      certIssueDate: fIssueDate || today,
      ulrNo: formType === "nabl" ? (fUlrNo || r?.calibJob?.ulrNo || "—") : "",
      srNo: fSerialNo || r?.srNo || "—",
      make: (r as any)?.make || "—",
      lc: r?.unit || "mm",
      refIsStd: gMeta?.is_std || r?.calibJob?.refIsStd || "IS / ISO Standard",
      calibMethodUse: gMeta?.method || r?.method || "Tolerance Method",
      toleranceMethod: gMeta?.method || r?.method || "Tolerance Method",
      standardEquipment: eqList,
      clientName: coName,
      clientAddress: coAddr,
      conditionOfGauge: fCondition || r?.gaugeCondition || "ok",
      dateReceived: r?.inwardDate || today,
      traceability: gMeta?.traceability || "National / International Standards",
      referenceStd: gMeta?.is_std || "IS / ISO Standard",
      calibTemp: fTemp || "20°C ± 2°C & Humidity 40 to 60 % Rh.",
      uncertainty: fUncertainty || "± 1.12 µm.",
      calibLocation: fLocation || "Permanent Facility",
      observation: fRemark || "Visually Ok",
      conformityStatement: fConformity || "-",
      remark: fRemark || (fCalibratedBy ? `Calibrated by ${fCalibratedBy}` : "-"),
      calibratedBy: fCalibratedBy || user?.name || "",
      approvedBy: fApprovedBy || "Authorized Signatory",
      parameters: r?.parameters || [],
      results: deriveGoNoGoResults(obsRows),
      obsRows: obsRows,
      gTypeCode: specialData.gTypeCode,
      specialData: specialData,
      typeAReadings: {
        x1: typeANums[0] ?? 0,
        x2: typeANums[1] ?? 0,
        x3: typeANums[2] ?? 0,
        avg: typeAStats.mean,
        stdDev: typeAStats.stdDevUm,
      },
      stdDevNote: typeAStats.n >= 2 ? `Type A Std Dev: ${typeAStats.stdDevUm} µm (uA = ${typeAStats.typeAUncUm} µm, n=${typeAStats.n})` : "",
      status: "generated",
      partyId: r?.partyId,
      unit: r?.unit || "mm",
      scopeId: fScopeId,
      overallResult: fOverallResult,
      _dbId: r?.calibJob?._dbId,
    };
  };

  const handleOpenCertificate = (row: InwardGaugeRow, from: "table" | "form" = "table") => {
    setSelectedRow(row);
    setPrevView(from);
    const job = row.calibJob && from === "table"
      ? row.calibJob
      : (row.calibJob ? { ...row.calibJob, obsRows, specialData, results: deriveGoNoGoResults(obsRows) } : buildJobFromRow(row));
    setActiveCertJob(job);
    changeView("certificate");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ── Save Certificate & Generate ──
  const handleSaveCertificate = async () => {
    if (!selectedRow) return;

    const n = parseFreqCount(fFreq);
    if (!fFreq.trim() || n <= 0) {
      swalWarning("Invalid Frequency Limit", "Calibration frequency is not set. Please set a valid calibration frequency limit (e.g. 5).");
      return;
    }
    if (!fCalibDate) {
      swalWarning("Calibration Date Required", "Please select the Date of Calibration.");
      return;
    }
    if (fNextCalibDate && !isDateRangeValid(fCalibDate, fNextCalibDate)) {
      swalWarning("Invalid Next Calibration Date", "Next Calibration Date cannot be earlier than Date of Calibration.");
      return;
    }
    const nonEmptyObsCount = obsRows.filter(r => r.actual.trim() || r.r1.trim()).length;
    const hasSpecialDataFilled =
      Boolean(specialData.ringXY && (specialData.ringXY.axAvg || specialData.ringXY.ayAvg)) ||
      Boolean(specialData.idMasterAB && (specialData.idMasterAB.avgA || specialData.idMasterAB.avgB)) ||
      Boolean(specialData.dialRows?.some(d => d.upActual.trim() || d.dnActual.trim())) ||
      Boolean(specialData.slipBoxRows?.some(s => s.a1.trim() || s.b1.trim())) ||
      Boolean(specialData.roughnessRows?.some(r => r.ra1.trim())) ||
      Boolean(specialData.surfacePlate?.result);
    if (nonEmptyObsCount === 0 && !hasSpecialDataFilled && !selectedRow.parameters?.length) {
      swalWarning("Observations Required", "Please record at least one observed calibration reading before generating a certificate.");
      return;
    }

    setSavingCert(true);
    try {
      const gKey = normalizeGaugeKey(selectedRow.gaugeName || selectedRow.name);
      const gMeta = gaugeMetaMap[gKey];
      const certCode = gMeta?.cert_code || "DC";
      const monthPrefix = buildCertNumber(certCode, 0).replace(/0$/, "");

      // Compute deterministic sequential certificate number from existing calib_jobs
      let generatedCertNo = selectedRow.certNo || selectedRow.calibJob?.certNo || "";
      if (!generatedCertNo) {
        const { data: existingCerts } = await supabase.from("calib_jobs").select("cert_no");
        let maxSeq = 0;
        for (const r of existingCerts ?? []) {
          const c = String(r.cert_no || "");
          if (c.startsWith(monthPrefix)) {
            const tail = parseInt(c.slice(monthPrefix.length), 10);
            if (!isNaN(tail) && tail > maxSeq) maxSeq = tail;
          }
        }
        generatedCertNo = buildCertNumber(certCode, maxSeq + 1);
      }

      const computedNextDate = fNextCalibDate || computeNextCalibDate(fCalibDate || today, fFreq || selectedRow.calibFrequency || "12");
      const typeANums = typeAReadings.map(v => parseFloat(v)).filter(v => !isNaN(v));
      const typeAStats = calcTypeAStats(typeANums);

      const calibJobPayload: Record<string, any> = {
        inward_item_id: selectedRow.id,
        lab_id: fLabId || selectedRow.labId,
        name: fNomenclature || selectedRow.name,
        identification_no: fIdentNo,
        specification: fSpec,
        manu_sr: fSerialNo,
        sr_no: fSerialNo,
        process: formType === "nabl" ? "NABL Calibration" : "NON NABL Calibration",
        dc_no: selectedRow.clientDcNo || "",
        dc_date: selectedRow.clientDcDate || null,
        calib_date: fCalibDate || today,
        next_calib_date: computedNextDate || null,
        cert_issue_date: fIssueDate || today,
        cert_no: generatedCertNo,
        ulr_no: formType === "nabl" ? fUlrNo : null,
        make: (selectedRow as any).make || "",
        ref_is_std: gMeta?.is_no || gMeta?.is_std || fEquipmentUsed.join(", "),
        calib_method_use: gMeta?.calibration_method || gMeta?.method || selectedRow.method || "Tolerance Method",
        party_id: selectedRow.partyId || null,
        condition_of_gauge: fCondition,
        date_received: selectedRow.inwardDate || today,
        calib_temp: fTemp,
        uncertainty: fUncertainty,
        calib_location: fLocation,
        observation: fRemark || "Visually Ok",
        remark: fRemark || (fCalibratedBy ? `Calibrated by ${fCalibratedBy}` : ""),
        conformity_statement: fConformity || "-",
        status: "generated",
      };

      const matchedEmp = employeesList.find(e => e.name === fCalibratedBy);
      if (matchedEmp?.id) {
        calibJobPayload.calibrated_by_id = matchedEmp.id;
      }
      const matchedApprover = employeesList.find(e => e.name === fApprovedBy);
      if (matchedApprover?.id) {
        calibJobPayload.approved_by_id = matchedApprover.id;
      }

      const { data: existingJob } = await supabase
        .from("calib_jobs")
        .select("id")
        .eq("inward_item_id", selectedRow.id)
        .maybeSingle();

      let savedJobId: string | null = existingJob?.id ?? null;
      if (savedJobId) {
        const { error } = await supabase
          .from("calib_jobs")
          .update(calibJobPayload)
          .eq("id", savedJobId);
        if (error) throw error;
      } else {
        const { data: insJob, error } = await supabase
          .from("calib_jobs")
          .insert(calibJobPayload)
          .select("id")
          .single();
        if (error) throw error;
        savedJobId = insJob?.id ?? null;
      }

      // Persist child metrology tables matching live Supabase schema (job_id / parameter_id / equipment_id)
      if (savedJobId) {
        const { data: oldParams } = await supabase
          .from("calib_job_parameters")
          .select("id")
          .eq("job_id", savedJobId);
        const oldParamIds = (oldParams ?? []).map((p: any) => p.id).filter(Boolean);
        if (oldParamIds.length > 0) {
          await supabase.from("calib_job_readings").delete().in("parameter_id", oldParamIds);
        }
        await Promise.all([
          supabase.from("calib_job_parameters").delete().eq("job_id", savedJobId),
          supabase.from("calib_job_equipments").delete().eq("job_id", savedJobId),
        ]);

        let insertedParamIds: string[] = [];
        if (Array.isArray(selectedRow.parameters) && selectedRow.parameters.length > 0) {
          const { data: pIns, error: pErr } = await supabase
            .from("calib_job_parameters")
            .insert(
              selectedRow.parameters.map((p: any, idx: number) => ({
                job_id: savedJobId,
                parameter_name: p.parameter || "Go",
                nominal_value: String(p.basicSize ?? ""),
                spec_limit_max: String(p.specLimitMax ?? ""),
                spec_limit_min: String(p.specLimitMin ?? ""),
                wear_limit: p.wearLimit != null ? String(p.wearLimit) : null,
                unit: selectedRow.unit || "mm",
                display_order: idx + 1,
              }))
            )
            .select("id");
          if (pErr) console.warn("calib_job_parameters insert:", pErr.message);
          insertedParamIds = (pIns ?? []).map((x: any) => x.id);
        }

        const nonEmptyObs = obsRows.filter(r => r.dim || r.actual || r.r1 || r.r2 || r.r3);
        const probeRowsCount = nonEmptyObs.length + (specialData ? 1 : 0);
        if (probeRowsCount > 0) {
          let fallbackParamId = insertedParamIds[0] || null;
          if (!fallbackParamId) {
            const { data: containerParam } = await supabase
              .from("calib_job_parameters")
              .insert({
                job_id: savedJobId,
                parameter_name: "Observations",
                nominal_value: selectedRow.size || "",
                unit: selectedRow.unit || "mm",
                display_order: 1,
              })
              .select("id")
              .single();
            fallbackParamId = containerParam?.id ?? null;
          }
          if (fallbackParamId) {
            const obsPayload = nonEmptyObs.map((r, idx) => ({
              parameter_id: (r.dim.toLowerCase().includes("no go") && insertedParamIds[1])
                ? insertedParamIds[1]
                : fallbackParamId,
              location_name: r.section ? `[${r.section}] ${r.dim}` : (r.dim || `Row ${idx + 1}`),
              observed_x1: r.r1 || "",
              observed_x2: r.r2 || "",
              observed_x3: r.r3 || "",
              average_val: r.actual || "",
              error_val: r.error || "",
              status: fOverallResult === "fail" ? "OUT OF SPEC" : "OK",
            }));
            const spPayload = buildSpecialReadingRows(specialData, fallbackParamId);
            const combinedPayload = [...obsPayload, ...spPayload];
            if (combinedPayload.length > 0) {
              const { error: rErr } = await supabase.from("calib_job_readings").insert(combinedPayload);
              if (rErr) console.warn("calib_job_readings insert:", rErr.message);
            }
          }
        }

        if (fEquipmentUsed.length > 0) {
          const eqPairs = fEquipmentUsed
            .map(eqLabel => {
              const matchedEq = equipmentsList.find(e => e.name === eqLabel);
              return matchedEq?.id ? { job_id: savedJobId, equipment_id: matchedEq.id } : null;
            })
            .filter(Boolean);
          if (eqPairs.length > 0) {
            const { error: jeErr } = await supabase.from("calib_job_equipments").insert(eqPairs);
            if (jeErr) console.warn("calib_job_equipments insert:", jeErr.message);
          }
        }

        if (typeANums.length > 0) {
          const { error: taErr } = await supabase
            .from("calib_type_a_readings")
            .upsert({
              calib_job_id: savedJobId,
              r1: typeANums[0] ?? null,
              r2: typeANums[1] ?? null,
              r3: typeANums[2] ?? null,
              r4: typeANums[3] ?? null,
              r5: typeANums[4] ?? null,
              mean: typeAStats.mean,
              std_dev_um: typeAStats.stdDevUm,
              type_a_unc_um: typeAStats.typeAUncUm,
            }, { onConflict: "calib_job_id" });
          if (taErr && !isMissingSchemaError(taErr)) {
            console.warn("calib_type_a_readings upsert:", taErr.message);
          }
        }
      }

      await fetchAllData();
      swalSuccess("Certificate Generated", `Certificate ${generatedCertNo} saved and ready for printing.`);

      const fullJob: CalibJob = {
        ...buildJobFromRow(selectedRow),
        certNo: generatedCertNo,
        nextCalibDate: computedNextDate,
        overallResult: fOverallResult,
        status: "generated",
      };
      setActiveCertJob(fullJob);
      setPrevView("table");
      changeView("certificate");
      setFilterMode("view");
      setActiveFilter({
        mode: "view",
        company: "ALL",
        gauge: "ALL",
      });
    } catch (err: any) {
      swalError("Certificate Generation Failed", err.message);
    } finally {
      setSavingCert(false);
    }
  };

  // ── Render: Certificate View with Old Format & PH / Print options ──
  if (view === "certificate") {
    const currentJob: CalibJob = activeCertJob || buildJobFromRow(selectedRow);
    return (
      <div className="bg-white min-h-screen">
        <div className="print:hidden p-4 border-b border-border flex items-center justify-between bg-surface-subtle sticky top-0 z-20 shadow-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => changeView(prevView)}
              className="border border-gray-300 bg-white text-gray-800 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5 shadow-2xs"
            >
              <ArrowLeft size={14} /> Back to {prevView === "form" ? "Certificate Form" : "Certificate Master"}
            </button>
            {prevView === "form" && (
              <button
                onClick={() => changeView("table")}
                className="border border-gray-300 bg-white text-gray-800 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5 shadow-2xs"
              >
                Back to Certificate Master
              </button>
            )}
          </div>
          <div className="flex items-center gap-5">
            <label className="flex items-center gap-2 text-xs font-semibold text-text-secondary cursor-pointer select-none bg-white px-3 py-1.5 rounded-lg border border-border">
              <input
                type="checkbox"
                checked={printLetterhead}
                onChange={e => setPrintLetterhead(e.target.checked)}
                className="rounded text-brand-orange focus:ring-brand-orange w-4 h-4 cursor-pointer"
              />
              <span>Print Letterhead (PH)</span>
            </label>
            <button
              onClick={() => window.print()}
              className="bg-brand-orange hover:bg-orange-600 text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print Certificate
            </button>
          </div>
        </div>
        <div className="p-6 print:p-0">
          <CalibCertificate job={currentJob} withLetterhead={printLetterhead} />
        </div>
      </div>
    );
  }

  // ── Render: Datasheet View (Image 2) ──
  if (view === "datasheet" && selectedRow) {
    const dummyJob: CalibJob = selectedRow.calibJob || {
      labId: selectedRow.labId,
      name: selectedRow.name,
      identificationNo: selectedRow.identificationNo,
      specification: selectedRow.specification,
      manuSr: selectedRow.srNo,
      process: selectedRow.process,
      dcNo: selectedRow.clientDcNo || "—",
      dcDate: selectedRow.clientDcDate || "—",
      calibDate: selectedRow.inwardDate || today,
      nextCalibDate: computeNextCalibDate(selectedRow.inwardDate || today, selectedRow.calibFrequency || "12") || "—",
      certNo: selectedRow.certNo || "DRAFT",
      certIssueDate: today,
      ulrNo: "—",
      srNo: selectedRow.srNo,
      make: (selectedRow as any).make || "",
      lc: selectedRow.unit || "mm",
      refIsStd: "IS / ISO Standard",
      calibMethodUse: selectedRow.method || "Tolerance Method",
      toleranceMethod: selectedRow.method || "Tolerance Method",
      standardEquipment: [],
      clientName: selectedRow.coName,
      clientAddress: selectedRow.clientAddress || "",
      conditionOfGauge: selectedRow.gaugeCondition || "Visually Ok",
      dateReceived: selectedRow.inwardDate || today,
      traceability: "National Standards",
      referenceStd: "IS / ISO Standard",
      calibTemp: "20°C ± 2°C & Humidity 40 to 60 % Rh.",
      uncertainty: "± 1.12 µm.",
      calibLocation: selectedRow.calibLocation || "Permanent Facility",
      observation: "Visually Ok",
      conformityStatement: "-",
      remark: "",
      calibratedBy: user?.name || employeesList[0]?.name || "",
      approvedBy: "Authorized Signatory",
      parameters: Array.isArray(selectedRow.parameters) ? selectedRow.parameters : [],
      results: [],
      obsRows: [],
      gTypeCode: resolveGaugeTemplateCode(selectedRow.gaugeType, selectedRow.gaugeName || selectedRow.name),
      specialData: createInitialSpecialData(
        resolveGaugeTemplateCode(selectedRow.gaugeType, selectedRow.gaugeName || selectedRow.name),
        selectedRow.specification,
        selectedRow.parameters
      ),
      typeAReadings: { x1: 0, x2: 0, x3: 0, avg: 0, stdDev: 0 },
      stdDevNote: "",
      unit: selectedRow.unit || "mm",
      status: "pending",
    };

    return (
      <div className="bg-white min-h-screen">
        <div className="print:hidden p-4 border-b border-border flex items-center justify-between bg-surface-subtle">
          <button
            onClick={() => changeView("table")}
            className="border border-gray-300 bg-white text-gray-800 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5 shadow-2xs"
          >
            <ArrowLeft size={14} /> Back to Certificate Master
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print Datasheet
            </button>
          </div>
        </div>
        <div className="p-6">
          <CalibDatasheet job={dummyJob} />
        </div>
      </div>
    );
  }

  // ── Render: NABL / NON NABL Form View (Images 3 & 4) ──
  if (view === "form" && selectedRow) {
    const isNabl = formType === "nabl";
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="w-full flex flex-col gap-6">

        {/* Top Header */}
        <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-orange-50 text-[#e85d04] flex items-center justify-center border border-orange-200">
              <TableIcon size={20} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary tracking-tight">
                {isNabl ? "NABL CERTIFICATE FORM" : "NON NABL CERTIFICATE FORM"}
              </h1>
              <p className="text-xs text-text-muted mt-0.5 font-medium">
                {selectedRow.iwn} | {selectedRow.coName}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const job = buildJobFromRow(selectedRow);
                setActiveCertJob(job);
                setPrevView("form");
                changeView("certificate");
              }}
              className="bg-brand-orange hover:bg-orange-600 text-white text-xs font-semibold px-4 py-2 rounded transition-colors shadow-sm flex items-center gap-1.5"
            >
              <Printer size={13} /> View Certificate (PH)
            </button>
            <button
              onClick={() => changeView("table")}
              className="border border-gray-300 bg-white hover:bg-surface-muted text-gray-800 text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5"
            >
              <ArrowLeft size={14} /> Back to Certificate Master
            </button>
          </div>
        </div>

        {/* Two-Column Top Grid: INWARD DETAILS & CALIBRATION CERTIFICATE DETAILS */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Box 1: INWARD DETAILS */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase">
              <span>INWARD DETAILS</span>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-text-primary">
              <div className="flex">
                <span className="w-36 text-text-muted font-medium">Company Name:</span>
                <span className="font-semibold">{selectedRow.coName}</span>
              </div>
              <div className="flex">
                <span className="w-36 text-text-muted font-medium">Client DC No &amp; Date:</span>
                <span>{selectedRow.clientDcNo || "—"}, {selectedRow.clientDcDate || "—"}</span>
              </div>
              <div className="flex">
                <span className="w-36 text-text-muted font-medium">Inward Date:</span>
                <span>{selectedRow.inwardDate || "—"}</span>
              </div>
            </div>
          </div>

          {/* Box 2: CALIBRATION CERTIFICATE DETAILS */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase">
              <span>CALIBRATION CERTIFICATE DETAILS</span>
            </div>
            <div className="p-4 space-y-3 text-xs">
              {scopeWarning && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2 rounded text-[11px] font-medium">
                  {scopeWarning}
                </div>
              )}
              <div className="flex items-center">
                <span className="w-40 text-text-muted font-medium">Certificate Issue Date:</span>
                <input
                  type="date"
                  value={fIssueDate}
                  onChange={e => setFIssueDate(e.target.value)}
                  className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div className="flex items-center">
                <span className="w-40 text-text-muted font-medium">Date of Calibration:</span>
                <input
                  type="date"
                  value={fCalibDate}
                  onChange={e => {
                    const d = e.target.value;
                    setFCalibDate(d);
                    setFNextCalibDate(computeNextCalibDate(d, fFreq || selectedRow?.calibFrequency || "12"));
                  }}
                  className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div className="flex items-center">
                <span className="w-40 text-text-muted font-medium">Next Calibration Date:</span>
                <input
                  type="date"
                  value={fNextCalibDate}
                  onChange={e => setFNextCalibDate(e.target.value)}
                  className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              {isNabl && (
                <div className="flex items-center">
                  <span className="w-40 text-text-muted font-medium">ULR No:</span>
                  <input
                    value={fUlrNo}
                    onChange={e => setFUlrNo(e.target.value)}
                    className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary font-mono focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                    placeholder="TC00002600000000F"
                  />
                </div>
              )}
              <div className="flex items-center">
                <span className="w-40 text-text-muted font-medium">Conformity Statement:</span>
                <input
                  value={fConformity}
                  onChange={e => setFConformity(e.target.value)}
                  className="flex-1 border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Two-Column Middle Grid: Description & Equipment Used */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Box 3: Description & Identification on Instruments */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
            <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase">
              <span>Description &amp; Identification on Instruments</span>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="flex items-center">
                <span className="w-44 text-text-muted font-medium">System Inward ID:</span>
                <span className="font-mono font-semibold">{selectedRow.sysId}</span>
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Nomenclature:</label>
                <input
                  value={fNomenclature}
                  onChange={e => setFNomenclature(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Identification No.:</label>
                <input
                  value={fIdentNo}
                  onChange={e => setFIdentNo(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Serial No.:</label>
                <input
                  value={fSerialNo}
                  onChange={e => setFSerialNo(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-text-muted font-medium">Calibration Freq.:</label>
                  {freqWarning && (
                    <span className="text-[10px] font-semibold text-amber-700 flex items-center gap-0.5">
                      ⚠️ Limit Notice
                    </span>
                  )}
                </div>
                <input
                  value={fFreq}
                  onChange={e => handleFreqChange(e.target.value)}
                  className={`w-full border rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 ${
                    freqWarning
                      ? "border-amber-400 focus:border-amber-500 focus:ring-amber-500"
                      : "border-gray-300 focus:ring-[#e85d04] focus:border-[#e85d04]"
                  }`}
                  placeholder="e.g. 5"
                />
                {freqWarning && (
                  <p className="text-[11px] text-amber-700 font-medium mt-1">
                    {freqWarning}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">LAB ID:</label>
                <input
                  value={fLabId}
                  onChange={e => setFLabId(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white font-mono font-bold text-[#e85d04] focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Specification/Least Count:</label>
                <input
                  value={fSpec}
                  onChange={e => setFSpec(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Calibr'n Carried Out Temp.:</label>
                <input
                  value={fTemp}
                  onChange={e => setFTemp(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Scope ID:</label>
                  <input
                    value={fScopeId}
                    onChange={e => setFScopeId(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Uncertainty Measurement:</label>
                  <input
                    value={fUncertainty}
                    onChange={e => setFUncertainty(e.target.value)}
                    className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Calibration Location:</label>
                <CustomSelect
                  value={fLocation}
                  onChange={setFLocation}
                  options={["Permanent Facility", "On-Site", "Customer Premises"]}
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Calibration Type:</label>
                <CustomSelect
                  value={fCalibType}
                  onChange={setFCalibType}
                  options={["Fully", "Partially"]}
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Guage Condition:</label>
                <input
                  value={fCondition}
                  onChange={e => setFCondition(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Remark:</label>
                <textarea
                  value={fRemark}
                  onChange={e => setFRemark(e.target.value)}
                  rows={2}
                  className="w-full border border-gray-300 rounded px-3 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                  placeholder="Additional remarks..."
                />
              </div>
            </div>
          </div>

          {/* Box 4: Equipment Used */}
          <div className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20 flex flex-col">
            <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase rounded-t-xl">
              <span>Equipment Used</span>
            </div>
            <div className="p-4 space-y-4 text-xs flex-1">
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <CustomSelect
                    value={fSelectedEquipToAdd}
                    onChange={setFSelectedEquipToAdd}
                    options={["", ...equipmentsList.map(eq => eq.name)]}
                    placeholder="Select Equipment..."
                    searchable
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (fSelectedEquipToAdd && !fEquipmentUsed.includes(fSelectedEquipToAdd)) {
                      setFEquipmentUsed([...fEquipmentUsed, fSelectedEquipToAdd]);
                      setFSelectedEquipToAdd("");
                    }
                  }}
                  className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold px-4 py-1.5 rounded transition-colors"
                >
                  Add
                </button>
              </div>

              <div className="space-y-2 mt-3">
                {fEquipmentUsed.map((eq, i) => (
                  <div key={i} className="flex items-center justify-between p-2 rounded bg-surface-subtle border border-border">
                    <span className="font-mono text-xs">{eq}</span>
                    <button
                      type="button"
                      onClick={() => setFEquipmentUsed(fEquipmentUsed.filter((_, idx) => idx !== i))}
                      className="text-red-500 hover:text-red-700 p-1"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Box 5: Observations Table */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase flex items-center justify-between">
            <span className="text-sm">Observations</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextMode: ErrorSignMode = errorSignMode === "actual_minus_measured" ? "measured_minus_actual" : "actual_minus_measured";
                  setErrorSignMode(nextMode);
                }}
                className="bg-white hover:bg-gray-100 text-gray-800 text-[11px] font-medium px-2.5 py-1 rounded border border-gray-300 transition-colors shadow-sm"
                title="Toggle sign convention (Actual-Nominal vs Nominal-Actual)"
              >
                {errorSignMode === "measured_minus_actual" ? "Err: Nom − Act" : "Err: Act − Nom"}
              </button>
              {serialStatus && (
                <span className="text-[11px] bg-yellow-200 text-gray-900 px-2 py-0.5 rounded font-mono">{serialStatus}</span>
              )}
              <button
                type="button"
                onClick={handleConnectSerial}
                className="bg-white hover:bg-gray-100 text-gray-800 text-xs font-medium px-3 py-1 rounded border border-gray-300 transition-colors shadow-sm"
              >
                Connect Serial Port (Sylvac)
              </button>
            </div>
          </div>

          {/* Frequency Warning Alert Banner */}
          {freqWarning && (
            <div className="mx-4 mt-3 bg-amber-50 border border-amber-300 rounded-lg p-3 flex items-start gap-2.5 shadow-xs">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-xs font-bold text-amber-900">Calibration Frequency Notice</p>
                <p className="text-xs text-amber-800 mt-0.5">{freqWarning}</p>
              </div>
            </div>
          )}

          <div className="p-4 overflow-x-auto">
            {(() => {
              const activeCode = specialData.gTypeCode || resolveGaugeTemplateCode(selectedRow.gaugeType, selectedRow.gaugeName || selectedRow.name);
              const activeTpl = TEMPLATE_META[activeCode];
              const useSpecialGrid = ![
                "attr_plug", "attr_snap", "thread_ring", "variable_std", "taper_ring_plain", "od_multi",
              ].includes(activeTpl.calibMode);
              if (useSpecialGrid) {
                return (
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold text-orange-800 bg-orange-50 border border-orange-200 rounded px-3 py-1.5 inline-block">
                      Template Mode: {activeTpl.label}
                    </div>
                    <CalibSpecialTables
                      calibMode={activeTpl.calibMode}
                      unit={selectedRow.unit || "mm"}
                      errorSignMode={errorSignMode}
                      obsRows={obsRows}
                      onObsRowsChange={next => {
                        setObsRows(next);
                        recomputeAutoConformity(next);
                      }}
                      specialData={specialData}
                      onSpecialChange={setSpecialData}
                      decimals={activeTpl.decimals}
                    />
                  </div>
                );
              }
              return (
                <>
                  <table className="w-full text-center text-xs min-w-[850px] border border-gray-300">
                    <thead className="bg-[#222222] text-white font-semibold text-[11px]">
                      <tr>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          MEASURED DIMENSION<br />({(selectedRow.unit || "mm").toUpperCase()})
                        </th>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          READING 1 ({(selectedRow.unit || "mm").toUpperCase()})
                        </th>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          READING 2 ({(selectedRow.unit || "mm").toUpperCase()})
                        </th>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          READING 3 ({(selectedRow.unit || "mm").toUpperCase()})
                        </th>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          MEASURED DIMENSION ACTUAL<br />READING ({(selectedRow.unit || "mm").toUpperCase()})
                        </th>
                        <th className="px-3 py-2.5 border-r border-gray-700">
                          OBSERVED ERROR<br />(μm)
                        </th>
                        <th className="px-3 py-2.5 w-24">
                          ACTION
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {obsRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50">
                          <td className="p-2 border-r border-gray-200 bg-white">
                            <input
                              value={row.dim}
                              onChange={e => handleObsChange(idx, "dim", e.target.value)}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 font-medium focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                              placeholder="0"
                            />
                          </td>
                          <td className="p-2 border-r border-gray-200 bg-[#fff9c4]">
                            <input
                              value={row.r1}
                              onChange={e => handleObsChange(idx, "r1", e.target.value)}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                            />
                          </td>
                          <td className="p-2 border-r border-gray-200 bg-[#fff9c4]">
                            <input
                              value={row.r2}
                              onChange={e => handleObsChange(idx, "r2", e.target.value)}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                            />
                          </td>
                          <td className="p-2 border-r border-gray-200 bg-[#fff9c4]">
                            <input
                              value={row.r3}
                              onChange={e => handleObsChange(idx, "r3", e.target.value)}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                            />
                          </td>
                          <td className="p-2 border-r border-gray-200 bg-[#fff9c4]">
                            <input
                              id={`obs-actual-${idx}`}
                              value={row.actual}
                              onChange={e => handleObsChange(idx, "actual", e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Tab" && !e.shiftKey) {
                                  const nextInput = document.getElementById(`obs-actual-${idx + 1}`) as HTMLInputElement | null;
                                  if (nextInput) {
                                    e.preventDefault();
                                    nextInput.focus();
                                    nextInput.select();
                                  }
                                } else if (e.key === "Tab" && e.shiftKey) {
                                  if (idx > 0) {
                                    const prevInput = document.getElementById(`obs-actual-${idx - 1}`) as HTMLInputElement | null;
                                    if (prevInput) {
                                      e.preventDefault();
                                      prevInput.focus();
                                      prevInput.select();
                                    }
                                  }
                                } else if (e.key === "Enter") {
                                  const nextInput = document.getElementById(`obs-actual-${idx + 1}`) as HTMLInputElement | null;
                                  if (nextInput) {
                                    e.preventDefault();
                                    nextInput.focus();
                                    nextInput.select();
                                  }
                                }
                              }}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#e85d04] focus:border-[#e85d04]"
                              placeholder="0"
                            />
                          </td>
                          <td className="p-2 border-r border-gray-200 bg-white">
                            <input
                              value={row.error}
                              onChange={e => handleObsChange(idx, "error", e.target.value)}
                              className="w-full text-center border border-gray-300 rounded px-2 py-1 text-xs bg-white text-gray-900 font-medium focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                              placeholder="0.0"
                            />
                          </td>
                          <td className="p-2 text-center bg-white">
                            <div className="flex flex-col items-center gap-1.5">
                              <select className="w-14 border border-gray-300 rounded px-1 py-0.5 text-xs bg-white text-gray-700">
                                <option value=""></option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleRemoveObsRow(idx)}
                                className="bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] px-2.5 py-1 rounded shadow-sm transition-colors"
                              >
                                REMOVE
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="mt-2 flex justify-start">
                    <button
                      type="button"
                      onClick={handleAddObsRow}
                      className="text-xs text-[#e85d04] hover:underline font-semibold flex items-center gap-1"
                    >
                      + Add Dimension Row
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 pt-3 border-t border-border text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-text-muted">Parallism of measuring Faces:</span>
                      <input
                        value={fParallelism}
                        onChange={e => setFParallelism(e.target.value)}
                        className="w-24 border border-gray-300 rounded px-2 py-1 text-xs bg-white"
                        placeholder="μm"
                      />
                      <span>μm.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-text-muted">Flatness of Anvils:</span>
                      <input
                        value={fFlatness}
                        onChange={e => setFFlatness(e.target.value)}
                        className="w-24 border border-gray-300 rounded px-2 py-1 text-xs bg-white"
                        placeholder="μm"
                      />
                      <span>μm.</span>
                    </div>
                  </div>
                </>
              );
            })()}

            {/* TYPE A READING Box (Centered) */}
            <div className="mt-5 flex justify-center w-full">
              <div className="w-full max-w-xl border border-gray-300 rounded overflow-hidden shadow-sm">
                <div className="bg-[#5bb2ea] text-white px-3 py-1.5 font-bold text-xs uppercase tracking-wide">
                  TYPE A READING
                </div>
                <div className="bg-white">
                  <div className="grid grid-cols-5 border-b border-gray-300 divide-x divide-gray-300">
                    {typeAReadings.map((val, idx) => (
                      <div key={idx} className="p-2.5 bg-[#fbfbfb] flex items-center justify-center">
                        <input
                          type="text"
                          value={val}
                          onChange={e => {
                            const next = [...typeAReadings];
                            next[idx] = e.target.value;
                            setTypeAReadings(next);
                          }}
                          className="w-full text-center border border-gray-300 rounded px-1.5 py-1 text-xs bg-white text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#e85d04] focus:border-[#e85d04]"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="grid grid-cols-5 divide-x divide-gray-300 bg-gray-50 px-3 py-1.5 text-[11px] font-mono text-gray-700">
                    {(() => {
                      const st = calcTypeAStats(typeAReadings.map(v => parseFloat(v)).filter(v => !isNaN(v)));
                      return (
                        <>
                          <div className="text-center">n: {st.n}</div>
                          <div className="text-center col-span-2">Mean: {st.n > 0 ? st.mean : "—"}</div>
                          <div className="text-center">s: {st.n >= 2 ? `${st.stdDevUm} μm` : "—"}</div>
                          <div className="text-center font-bold text-[#e85d04]">uA: {st.n >= 2 ? `${st.typeAUncUm} μm` : "—"}</div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Form Actions */}
            <div className="mt-6 pt-4 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs w-64">
                <span className="text-text-muted font-medium shrink-0">Calibration By:</span>
                <div className="flex-1">
                  <CustomSelect
                    value={fCalibratedBy}
                    onChange={setFCalibratedBy}
                    options={[...(user?.name ? [user.name] : []), ...employeesList.map(emp => emp.name)].filter((v, i, a) => v && a.indexOf(v) === i)}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const job = buildJobFromRow(selectedRow);
                    setActiveCertJob(job);
                    setPrevView("form");
                    changeView("certificate");
                  }}
                  className="bg-brand-orange hover:bg-orange-600 text-white font-semibold text-xs px-4 py-2 rounded transition-colors shadow-sm flex items-center gap-1.5"
                >
                  <Printer size={13} /> Preview / Print Certificate (PH)
                </button>
                <button
                  type="button"
                  onClick={handleSaveCertificate}
                  disabled={savingCert}
                  className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-xs px-6 py-2 rounded transition-colors shadow-sm disabled:opacity-50"
                >
                  {savingCert ? "Generating..." : "Create Certificate"}
                </button>
                <button
                  type="button"
                  onClick={() => changeView("table")}
                  className="border border-gray-300 bg-white hover:bg-surface-muted text-gray-800 font-semibold text-xs px-5 py-2 rounded-lg transition-colors shadow-2xs flex items-center gap-1.5"
                >
                  <ArrowLeft size={14} /> Back to Certificate Master
                </button>
              </div>
            </div>

          </div>
        </div>

      </motion.div>
    );
  }

  // ── Render: Default Certificate Master Table View (Image 1) ──
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="w-full flex flex-col gap-6">

      {/* Email Modal */}
      {emailModalOpen && emailJob && (
        <SendEmailModal
          defaultEmail={emailJob.clientName ? (partyMap[emailJob.partyId || ""]?.email ?? "") : ""}
          subject={`Calibration Certificate: ${emailJob.certNo} (${emailJob.name})`}
          previewName={`Certificate ${emailJob.certNo}`}
          onClose={() => setEmailModalOpen(false)}
          onSend={async (targetEmail: string) => {
            const doc = buildCalibCertPdfDoc(emailJob);
            const base64Pdf = doc.output("datauristring").split(",")[1];
            await sendEmail({
              to: targetEmail,
              subject: `Calibration Certificate: ${emailJob.certNo} (${emailJob.name})`,
              html: certificateEmailHtml({
                clientName: emailJob.clientName,
                gaugeName: emailJob.name,
                labId: emailJob.labId,
                certNo: emailJob.certNo,
                calibDate: emailJob.calibDate,
                nextCalibDate: emailJob.nextCalibDate,
                labName: "VIKRAMADITYA METROLOGY CENTRE LLP",
              }),
              pdfBase64: base64Pdf,
              pdfName: `Certificate-${emailJob.certNo.replace(/[/\\?%*:|"<>]/g, "-")}.pdf`,
            });
          }}
        />
      )}

      {/* Page Header matching Image 1: TABLES / Certificate Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Certificate Master</h1>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">{error}</div>}

      {/* Top Section: TWO Filter Cards Side-by-Side (Image 1) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* 1. Left Card: New Certificate (Blue Header) */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#e85d04] text-white px-4 py-2.5 font-bold text-xs uppercase">
            <span>New Certificate</span>
          </div>
          <div className="p-4 space-y-3 text-xs bg-surface-subtle/40">
            <div>
              <label className="block text-gray-800 font-semibold mb-1">Company Name*:</label>
              <ComboSelect
                value={newCompany}
                onChange={setNewCompany}
                options={["ALL", ...partyNames]}
                placeholder="ALL"
              />
            </div>
            <div>
              <label className="block text-gray-800 font-semibold mb-1">Guage Name*:</label>
              <ComboSelect
                value={newGauge}
                onChange={setNewGauge}
                options={["ALL", ...gaugeNames]}
                placeholder="ALL"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-gray-800 font-semibold mb-1">From*:</label>
                <input
                  type="date"
                  value={newFrom}
                  onChange={e => setNewFrom(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-gray-800 font-semibold mb-1">To*:</label>
                <input
                  type="date"
                  value={newTo}
                  onChange={e => setNewTo(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
              <div>
                <label className="block text-gray-800 font-semibold mb-1">LAB ID:</label>
                <input
                  value={newLabId}
                  onChange={e => setNewLabId(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      setFilterMode("new");
                      setActiveFilter({ mode: "new", company: newCompany, gauge: newGauge, from: newFrom, to: newTo, labId: newLabId });
                      setPage(1);
                    }
                  }}
                  placeholder="Enter LAB ID"
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
                />
              </div>
            </div>
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFilterMode("new");
                  setActiveFilter({
                    mode: "new",
                    company: newCompany,
                    gauge: newGauge,
                    from: newFrom,
                    to: newTo,
                    labId: newLabId,
                  });
                  setPage(1);
                }}
                className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-xs px-6 py-2 rounded transition-colors shadow-sm"
              >
                View
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewCompany("ALL"); setNewGauge("ALL"); setNewLabId("");
                  setFilterMode("new");
                  setActiveFilter({ mode: "new", company: "ALL", gauge: "ALL" });
                  setPage(1);
                }}
                className="border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-medium text-xs px-4 py-2 rounded transition-colors"
              >
                Show All Pending
              </button>
            </div>
          </div>
        </div>

        {/* 2. Right Card: View Certificate (Yellow Header) */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#f39c12] text-white px-4 py-2.5 font-bold text-xs uppercase">
            <span>View Certificate</span>
          </div>
          <div className="p-4 space-y-3 text-xs bg-surface-subtle/40">
            <div>
              <label className="block text-gray-800 font-semibold mb-1">Company Name*:</label>
              <ComboSelect
                value={viewCompany}
                onChange={setViewCompany}
                options={["ALL", ...partyNames]}
                placeholder="ALL"
              />
            </div>
            <div>
              <label className="block text-gray-800 font-semibold mb-1">Guage Name*:</label>
              <ComboSelect
                value={viewGauge}
                onChange={setViewGauge}
                options={["ALL", ...gaugeNames]}
                placeholder="ALL"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-gray-800 font-semibold mb-1">From*:</label>
                <input
                  type="date"
                  value={viewFrom}
                  onChange={e => setViewFrom(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-gray-800 font-semibold mb-1">To*:</label>
                <input
                  type="date"
                  value={viewTo}
                  onChange={e => setViewTo(e.target.value)}
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-gray-800 font-semibold mb-1">LAB ID:</label>
                <input
                  value={viewLabId}
                  onChange={e => setViewLabId(e.target.value)}
                  placeholder="Enter LAB ID"
                  className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setFilterMode("view");
                  setActiveFilter({
                    mode: "view",
                    company: viewCompany,
                    gauge: viewGauge,
                    from: viewFrom,
                    to: viewTo,
                    labId: viewLabId,
                  });
                  setPage(1);
                }}
                className="bg-[#f39c12] hover:bg-amber-600 text-white font-semibold text-xs px-6 py-2 rounded transition-colors shadow-sm"
              >
                View
              </button>
            </div>
          </div>
        </div>

      </div>

      {/* Bottom Section: Inward Guages Data Table (Image 1) */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] text-white px-4 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
          <span>
            {activeFilter.mode === "new" ? "Pending Calibration Certificates" : "Generated Calibration Certificates"}
          </span>
          <span className="bg-white/20 px-2 py-0.5 rounded text-[10px] font-semibold">
            {displayedRows.length} gauges
          </span>
        </div>

        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Show</span>
            <select
              value={rowsPerPage}
              onChange={e => { setRowsPerPage(Number(e.target.value)); setPage(1); }}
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
              columns={TABLE_COLS}
              filename="inward-gauges-certificates"
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
                placeholder="Search gauge, party..."
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1000px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {visibleCols.includes("sn") && <th className="px-3 py-2.5 border-r border-border text-center w-10">SN</th>}
                {visibleCols.includes("sysId") && <th className="px-3 py-2.5 border-r border-border">SYS.ID</th>}
                {visibleCols.includes("iwn") && <th className="px-3 py-2.5 border-r border-border">IWN</th>}
                {visibleCols.includes("coName") && <th className="px-3 py-2.5 border-r border-border">CO. NAME</th>}
                {visibleCols.includes("labId") && <th className="px-3 py-2.5 border-r border-border">LAB ID</th>}
                {visibleCols.includes("name") && <th className="px-3 py-2.5 border-r border-border">NAME</th>}
                {visibleCols.includes("specification") && <th className="px-3 py-2.5 border-r border-border">SPECIFICATION</th>}
                {visibleCols.includes("srNo") && <th className="px-3 py-2.5 border-r border-border">SR NO</th>}
                {visibleCols.includes("identificationNo") && <th className="px-3 py-2.5 border-r border-border">IDENTIFICATION NO</th>}
                {visibleCols.includes("process") && <th className="px-3 py-2.5 border-r border-border">PROCESS</th>}
                <th className="px-3 py-2.5 text-center w-56">
                  {activeFilter.mode === "new" ? "CREATE CERTIFICATE" : "ACTIONS"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-12 text-center">
                    <div className="w-6 h-6 border-2 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto" />
                    <p className="text-text-muted mt-2">Loading inward gauges...</p>
                  </td>
                </tr>
              ) : paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={visibleCols.length + 1} className="px-4 py-12 text-center text-text-muted">
                    {activeFilter.mode === "new"
                      ? "No pending gauges awaiting calibration certificate."
                      : "No generated certificates matching the filter."}
                  </td>
                </tr>
              ) : (
                paginatedRows.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-surface-subtle transition-colors">
                    {visibleCols.includes("sn") && (
                      <td className="px-3 py-3 text-center border-r border-border font-medium">
                        {(page - 1) * rowsPerPage + idx + 1}
                      </td>
                    )}
                    {visibleCols.includes("sysId") && (
                      <td className="px-3 py-3 font-mono text-text-secondary border-r border-border">
                        {r.sysId}
                      </td>
                    )}
                    {visibleCols.includes("iwn") && (
                      <td className="px-3 py-3 font-mono font-bold text-[#e85d04] border-r border-border">
                        {r.iwn}
                      </td>
                    )}
                    {visibleCols.includes("coName") && (
                      <td className="px-3 py-3 font-semibold text-text-primary border-r border-border max-w-[180px]">
                        {r.coName}
                      </td>
                    )}
                    {visibleCols.includes("labId") && (
                      <td className="px-3 py-3 font-mono font-bold text-gray-900 border-r border-border">
                        {r.labId}
                      </td>
                    )}
                    {visibleCols.includes("name") && (
                      <td className="px-3 py-3 font-medium text-text-primary border-r border-border max-w-[180px]">
                        {r.name}
                      </td>
                    )}
                    {visibleCols.includes("specification") && (
                      <td className="px-3 py-3 text-text-secondary border-r border-border max-w-[180px]">
                        {r.specification}
                      </td>
                    )}
                    {visibleCols.includes("srNo") && (
                      <td className="px-3 py-3 font-mono text-text-secondary border-r border-border">
                        {r.srNo}
                      </td>
                    )}
                    {visibleCols.includes("identificationNo") && (
                      <td className="px-3 py-3 font-mono text-text-secondary border-r border-border">
                        {r.identificationNo}
                      </td>
                    )}
                    {visibleCols.includes("process") && (
                      <td className="px-3 py-3 text-text-secondary border-r border-border">
                        <span className="bg-orange-50 text-[#e85d04] px-2 py-0.5 rounded text-[10px] font-semibold border border-orange-200">
                          {r.process}
                        </span>
                      </td>
                    )}
                    <td className="px-3 py-3 text-center">
                      {activeFilter.mode === "new" ? (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {/* [DS] Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenDatasheet(r)}
                            title="Calibration Data Sheet"
                            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-bold text-[10px] px-2.5 py-1 rounded shadow-sm transition-colors"
                          >
                            DS
                          </button>
                          {/* [NABL] Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenCertificateForm(r, "nabl")}
                            title="NABL Certificate Form"
                            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-bold text-[10px] px-2.5 py-1 rounded shadow-sm transition-colors"
                          >
                            NABL
                          </button>
                          {/* [NON-NABL] Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenCertificateForm(r, "non_nabl")}
                            title="NON-NABL Certificate Form"
                            className="bg-[#f39c12] hover:bg-amber-600 text-white font-bold text-[10px] px-2 py-1 rounded shadow-sm transition-colors"
                          >
                            NON-NABL
                          </button>
                          {/* [Cert] Preview Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenCertificate(r, "table")}
                            title="Preview Certificate Format with PH option"
                            className="bg-gray-700 hover:bg-gray-800 text-white font-bold text-[10px] px-2 py-1 rounded shadow-sm transition-colors flex items-center gap-1"
                          >
                            <Printer size={10} /> Cert (PH)
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {/* Primary: View / Print Old Format Certificate with PH */}
                          <button
                            type="button"
                            onClick={() => handleOpenCertificate(r, "table")}
                            title="View / Print Certificate with Letterhead (PH) toggle"
                            className="bg-brand-orange hover:bg-orange-600 text-white font-semibold text-[10px] px-2.5 py-1 rounded shadow-sm flex items-center gap-1 transition-colors"
                          >
                            <Printer size={11} /> Print Cert (PH)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (r.calibJob) {
                                const doc = buildCalibCertPdfDoc(r.calibJob);
                                doc.save(`Certificate-${r.certNo || r.labId}.pdf`);
                              }
                            }}
                            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold text-[10px] px-2 py-1 rounded shadow-sm"
                          >
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDatasheet(r)}
                            className="bg-gray-700 hover:bg-gray-800 text-white font-semibold text-[10px] px-2 py-1 rounded shadow-sm"
                          >
                            DS
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (r.calibJob) {
                                setEmailJob(r.calibJob);
                                setEmailModalOpen(true);
                              }
                            }}
                            className="bg-green-600 hover:bg-[#c74e03] text-white font-semibold text-[10px] px-2 py-1 rounded shadow-sm"
                          >
                            Email
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
          <span>Showing {displayedRows.length === 0 ? 0 : (page - 1) * rowsPerPage + 1} to {Math.min(page * rowsPerPage, displayedRows.length)} of {displayedRows.length} entries</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Previous</button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(pg => (
              <button key={pg} onClick={() => setPage(pg)} className={`px-3 py-1 border rounded transition-colors ${page === pg ? "bg-[#e85d04] text-white border-[#e85d04]" : "border-border hover:bg-surface-muted"}`}>{pg}</button>
            ))}
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages || totalPages === 0} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Next</button>
          </div>
        </div>

      </div>

    </motion.div>
  );
}
