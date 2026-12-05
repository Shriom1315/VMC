import { motion } from "motion/react";
import { useState, useEffect } from "react";
import { Plus, Search, ChevronRight, Printer, Tag, FileText, ArrowRight, Trash2, Edit2, ExternalLink, Table as TableIcon } from "lucide-react";
import { supabase, isMissingSchemaError, type DbFirm, type DbParty, type DbThreadSpec, type DbTaperReading, type DbDialTable } from "../lib/supabase";
import { computeNextCalibDate } from "../lib/calibCalculations";
import { swalConfirmDelete, swalError, swalToast, swalWarning } from "../lib/sweetAlert";
import { dedupeGaugeNames, normalizeGaugeKey } from "../lib/gaugeUtils";
import ExportToolbar, { ColumnDef } from "../components/ExportToolbar";
import InwardBillForm from "./inward/InwardBillForm";
import InwardItemForm from "./inward/InwardItemForm";
import InwardChallan from "./inward/InwardChallan";
import GaugeTagModal from "./inward/GaugeTagModal";
import InwardDatasheetModal from "./inward/InwardDatasheetModal";
import InwardOAModal from "./inward/InwardOAModal";
import { InwardBill, InwardItem, EMPTY_BILL, EMPTY_ITEM } from "./inward/types";
import { calcPlugGauge, calcSnapGauge, fmt4 } from "./inward/toleranceCalc";

const SNAP_GAUGE_SET = new Set([
  "ID Limit Gauge",
  "Fixed Snap Gauge",
  "Snap Gauge",
  "Go,No-go Ring gauge",
  "Plain Ring Gauge",
  "RING GAUGE (GO/NOGO)",
  "Width Gauge (Snap Type)",
  "FLUSH PIN GAUGE (SNAP TYPE)",
]);

function deriveParameters(gaugeType: string, sizeStr: string, utStr: string, ltStr: string, unit: string = "mm", specification: string = "") {
  if (specification && specification.includes("Sizes:")) {
    const after = specification.split("Sizes:")[1] || "";
    const list = after.split(",").map(s => s.trim()).filter(Boolean);
    if (list.length > 0) {
      return list.map((sz, i) => ({
        parameter: `Nominal ${i + 1}`,
        basicSize: sz,
        specLimitMax: "",
        specLimitMin: "",
        wearLimit: "",
      }));
    }
  }
  const D = parseFloat(sizeStr);
  const UT = parseFloat(utStr);
  const LT = parseFloat(ltStr);
  if (!isNaN(D) && !isNaN(UT) && !isNaN(LT)) {
    const u = unit?.toLowerCase() === "inch" ? "inch" : "mm";
    const res = SNAP_GAUGE_SET.has(gaugeType) ? calcSnapGauge(D, UT, LT, u) : calcPlugGauge(D, UT, LT, u);
    return [
      {
        parameter: "Go",
        basicSize: fmt4(res.go.basicSize),
        specLimitMax: fmt4(res.go.specLimitMax),
        specLimitMin: fmt4(res.go.specLimitMin),
        wearLimit: fmt4(res.go.wearLimit),
      },
      {
        parameter: "No Go",
        basicSize: fmt4(res.noGo.basicSize),
        specLimitMax: fmt4(res.noGo.specLimitMax),
        specLimitMin: fmt4(res.noGo.specLimitMin),
        wearLimit: "",
      },
    ];
  }
  return [
    { parameter: "Go", basicSize: "", specLimitMax: "", specLimitMin: "", wearLimit: "" },
    { parameter: "No Go", basicSize: "", specLimitMax: "", specLimitMin: "", wearLimit: "" },
  ];
}

// ─── View modes ───────────────────────────────────────────────
type View = "list" | "items" | "edit_item" | "challan";

// ─── Column defs for export and customization ─────────────────
const BILL_COLS: ColumnDef[] = [
  { key: "inwardNo",        label: "IW ID" },
  { key: "clientName",      label: "NAME" },
  { key: "inwardDate",      label: "IW DT" },
  { key: "dcInfo",          label: "DC INFO" },
  { key: "receiveDate",     label: "RECIVE DT" },
  { key: "billingTo",       label: "BILLING TO" },
  { key: "deliveryTo",      label: "DELIVERY TO" },
  { key: "calibMethod",     label: "CALIB METHOD" },
];

const ITEM_COLS: ColumnDef[] = [
  { key: "labId",           label: "Lab ID" },
  { key: "gaugeName",       label: "Gauge Name" },
  { key: "identificationNo",label: "Identification No" },
  { key: "specification",   label: "Specification" },
  { key: "manuSrNo",        label: "Manu.Sr." },
  { key: "calibFrequency",  label: "Frequency" },
  { key: "process",         label: "Process" },
];

export default function MaterialInwardPage() {
  // ── View state ──
  const [view,           setView]           = useState<View>("list");
  const [showForm,       setShowForm]       = useState(true); // Always open by default to match Image 1
  const [activeBillId,   setActiveBillId]   = useState<string | null>(null);
  const [expandedRow,    setExpandedRow]    = useState<string | null>(null);

  // ── Bills state ──
  const [bills,          setBills]          = useState<InwardBill[]>([]);
  const [editingBillId,  setEditingBillId]  = useState<string | null>(null);
  const [billSearch,     setBillSearch]     = useState("");
  const [billPage,       setBillPage]       = useState(1);
  const [rowsPerPage,    setRowsPerPage]    = useState(10);
  const [billVisibleCols,setBillVisibleCols]= useState<string[]>([
    "inwardNo", "clientName", "inwardDate", "dcInfo", "receiveDate"
  ]);
  const [billLoading,    setBillLoading]    = useState(true);
  const [billError,      setBillError]      = useState<string | null>(null);

  // ── Date range filter state for "View List" ──
  const [dateFrom,       setDateFrom]       = useState("");
  const [dateTo,         setDateTo]         = useState("");
  const [filterRange,    setFilterRange]    = useState<{ from: string; to: string } | null>(null);

  // ── Items state ──
  const [items,          setItems]          = useState<InwardItem[]>([]);
  const [itemForm,       setItemForm]       = useState<Omit<InwardItem,"id"|"inwardBillId">>(EMPTY_ITEM);
  const [editingItemId,  setEditingItemId]  = useState<string | null>(null);
  const [itemSearch,     setItemSearch]     = useState("");
  const [itemPage,       setItemPage]       = useState(1);
  const [itemRowsPerPage,setItemRowsPerPage]= useState(10);
  const [itemVisibleCols,setItemVisibleCols]= useState(ITEM_COLS.map(c => c.key));
  const [itemLoading,    setItemLoading]    = useState(false);
  const [itemError,      setItemError]      = useState<string | null>(null);

  // ── Modals state ──
  const [tagModalOpen,         setTagModalOpen]         = useState(false);
  const [tagModalSelectedItem, setTagModalSelectedItem] = useState<InwardItem | null>(null);
  const [datasheetModalItem,   setDatasheetModalItem]   = useState<InwardItem | null>(null);
  const [oaModalBill,          setOaModalBill]          = useState<InwardBill | null>(null);
  const [oaModalItems,         setOaModalItems]         = useState<InwardItem[]>([]);

  // ── Party Past Gauges History state ──
  const [pastGauges,        setPastGauges]        = useState<any[]>([]);
  const [pastGaugesLoading, setPastGaugesLoading] = useState(false);
  const [pastGaugesSearch,  setPastGaugesSearch]  = useState("");

  // ── Saved Data List ──
  const [savedDataList,     setSavedDataList]     = useState<any[]>([]);

  // ── Master data ──
  const [partyNames,        setPartyNames]        = useState<string[]>([]);
  const [gaugeNames,        setGaugeNames]        = useState<string[]>([]);
  const [readingMastersMap, setReadingMastersMap] = useState<Record<string, number>>({});
  const [partyAddressMap,   setPartyAddressMap]   = useState<Record<string, string>>({});
  const [partyMap,          setPartyMap]          = useState<Record<string, { id: string; name: string }>>({});
  const [partyDetailsMap,   setPartyDetailsMap]   = useState<Record<string, DbParty>>({});
  const [firmMap,           setFirmMap]           = useState<Record<string, string>>({});
  const [firmByNameMap,     setFirmByNameMap]     = useState<Record<string, DbFirm>>({});
  const [firmList,          setFirmList]          = useState<{ id: string; name: string }[]>([]);
  const [partyList,         setPartyList]         = useState<{ id: string; name: string }[]>([]);
  const [employeeList,      setEmployeeList]      = useState<{ id: string; name: string }[]>([]);
  const [gaugeTypeByName,   setGaugeTypeByName]   = useState<Record<string, string>>({});
  const [threadSpecs,       setThreadSpecs]       = useState<DbThreadSpec[]>([]);
  const [taperReadings,     setTaperReadings]     = useState<DbTaperReading[]>([]);
  const [dialTables,        setDialTables]        = useState<DbDialTable[]>([]);
  const [ratesByGauge,      setRatesByGauge]      = useState<Record<string, number>>({});

  // ── Fetch master data ──
  useEffect(() => {
    supabase.from("parties").select("*").order("name").then(({ data }) => {
      const pData = (data ?? []) as DbParty[];
      setPartyNames(pData.map(r => r.name));
      setPartyList(pData.map(r => ({ id: r.id, name: r.name })));
      const addrMap: Record<string, string> = {};
      const pMap: Record<string, { id: string; name: string }> = {};
      const detMap: Record<string, DbParty> = {};
      pData.forEach(r => {
        addrMap[r.name] = r.address ?? "";
        pMap[r.id] = { id: r.id, name: r.name };
        detMap[r.name] = r;
      });
      setPartyAddressMap(addrMap);
      setPartyMap(pMap);
      setPartyDetailsMap(detMap);
    });
    supabase.from("firms").select("*").order("firm_name").then(({ data }) => {
      const fData = (data ?? []) as DbFirm[];
      setFirmList(fData.map(r => ({ id: r.id, name: r.firm_name })));
      const fMap: Record<string, string> = {};
      const fNameMap: Record<string, DbFirm> = {};
      fData.forEach(r => { fMap[r.id] = r.firm_name; fNameMap[r.firm_name] = r; });
      setFirmMap(fMap);
      setFirmByNameMap(fNameMap);
    });
    supabase.from("employees").select("id, name").order("name").then(({ data }) => {
      setEmployeeList((data ?? []).map((r: any) => ({ id: r.id, name: r.name })));
    });
    supabase.from("gauges").select("gauge_name, gauge_type").order("gauge_name").then(({ data }) => {
      const rows = data ?? [];
      const { list } = dedupeGaugeNames(rows.map((r: any) => r.gauge_name));
      setGaugeNames(list);
      const gtMap: Record<string, string> = {};
      rows.forEach((r: any) => {
        if (r.gauge_name && r.gauge_type) {
          gtMap[r.gauge_name] = r.gauge_type;
          gtMap[r.gauge_name.toLowerCase()] = r.gauge_type;
        }
      });
      setGaugeTypeByName(gtMap);
    });
    supabase.from("reading_masters").select("gauge_type").then(({ data }) => {
      const counts: Record<string, number> = {};
      (data || []).forEach((r: any) => {
        const k = normalizeGaugeKey(r.gauge_type || "");
        if (k) counts[k] = (counts[k] || 0) + 1;
      });
      setReadingMastersMap(counts);
    });
    supabase.from("thread_specs").select("*").then(({ data }) => setThreadSpecs((data ?? []) as DbThreadSpec[]));
    supabase.from("taper_readings").select("*").then(({ data }) => setTaperReadings((data ?? []) as DbTaperReading[]));
    supabase.from("dial_table").select("*").then(({ data }) => setDialTables((data ?? []) as DbDialTable[]));
    supabase.from("rates").select("gauge_type, calib_rate, repair_rate").then(({ data }) => {
      const rMap: Record<string, number> = {};
      (data ?? []).forEach((r: any) => {
        if (r.gauge_type) {
          const amt = Number(r.calib_rate || 0) + Number(r.repair_rate || 0);
          rMap[r.gauge_type] = amt;
          rMap[String(r.gauge_type).toLowerCase()] = amt;
        }
      });
      setRatesByGauge(rMap);
    });
  }, []);

  // ── Fetch bills ──
  const fetchBills = async () => {
    setBillLoading(true); setBillError(null);
    const { data, error } = await supabase.from("inward_bills").select("*").order("created_at", { ascending: false });
    if (error) { setBillError(error.message); }
    else {
      setBills((data ?? []).map((r: any) => ({
        id: r.id,
        inwardNo: r.inward_no ? String(r.inward_no) : (typeof r.id === "string" && r.id.length > 8 ? r.id.slice(0, 8) : String(r.id)),
        partyId: r.party_id ?? undefined,
        clientName: partyMap[r.party_id]?.name ?? r.party_id ?? "",
        billingTo: partyMap[r.party_id]?.name ?? "",
        deliveryTo: partyMap[r.party_id]?.name ?? "",
        otherAccessTo: "",
        clientDcNo: r.client_dc_no ?? "",
        clientDcDate: r.client_dc_date ?? "",
        through: r.through ?? "",
        inwardDate: r.inward_date ?? "",
        receiveDate: r.receive_date ?? "",
        commitDate: r.commit_date ?? "",
        calibMethod: r.calib_method ?? "Lab Method",
        methodOfReporting: r.method_of_reporting ?? "Lab Format",
        modeOfCollection: r.mode_of_collection ?? "By Hand",
        modeOfDispatch: r.mode_of_dispatch ?? "By Hand",
        compliance: r.compliance ?? "Required",
        decisionRule: r.decision_rule ?? "Yes",
        anySpecificReq: r.any_specific_req ?? "",
        labAuthorizedPerson: employeeList.find(e => e.id === r.lab_authorized_person_id)?.name ?? "",
        designation: "",
        customerAuthPerson: r.customer_auth_person ?? "",
        contact: r.contact ?? "",
        billingFirm: firmMap[r.billing_firm_id] ?? "",
      })));
    }
    setBillLoading(false);
  };

  useEffect(() => { fetchBills(); }, [partyList.length, firmList.length]);

  // ── Fetch past registered gauges for active party ──
  const fetchPastGauges = async (partyId?: string) => {
    if (!partyId) {
      setPastGauges([]);
      return;
    }
    setPastGaugesLoading(true);
    try {
      const { data, error } = await supabase
        .from("inward_items")
        .select(`
          id, gauge_name, class, gauge_type, identification_no, calib_frequency,
          make, manu_sr_no, process, unit, calib_location, calib_under,
          gauge_condition, method, size, upper_tolerance, lower_tolerance,
          specification, lab_id, created_at,
          inward_bills!inner(party_id)
        `)
        .eq("inward_bills.party_id", partyId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (!error && data) {
        const seen = new Set<string>();
        const unique: any[] = [];
        for (const r of data) {
          const key = `${r.gauge_name}_${r.identification_no}`.trim().toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            unique.push(r);
          }
        }
        const ids = unique.map(u => u.id).filter(Boolean);
        const jobDueMap: Record<string, string> = {};
        if (ids.length > 0) {
          const { data: cj } = await supabase
            .from("calib_jobs")
            .select("inward_item_id, next_calib_date")
            .in("inward_item_id", ids);
          (cj ?? []).forEach((j: any) => {
            if (j.inward_item_id && j.next_calib_date) jobDueMap[j.inward_item_id] = j.next_calib_date;
          });
        }
        setPastGauges(unique.map(u => ({
          ...u,
          computedDueDate: jobDueMap[u.id] || computeNextCalibDate(u.created_at, u.calib_frequency),
        })));
      }
    } catch (e) {
      console.error("Error fetching past gauges:", e);
    } finally {
      setPastGaugesLoading(false);
    }
  };

  // ── Fetch items for a bill ──
  const fetchItems = async (billId: string) => {
    setItemLoading(true); setItemError(null);
    const { data, error } = await supabase.from("inward_items").select("*").eq("inward_bill_id", billId).order("id");
    if (error) { setItemError(error.message); }
    else {
      const itemIds = (data ?? []).map((r: any) => r.id).filter(Boolean);
      const paramsByItem: Record<string, any[]> = {};
      if (itemIds.length > 0) {
        const { data: paramRows, error: paramErr } = await supabase
          .from("inward_item_parameters")
          .select("*")
          .in("inward_item_id", itemIds)
          .order("sort_order", { ascending: true });
        if (!paramErr && paramRows) {
          for (const pr of paramRows as any[]) {
            if (!paramsByItem[pr.inward_item_id]) paramsByItem[pr.inward_item_id] = [];
            paramsByItem[pr.inward_item_id].push({
              parameter: pr.parameter,
              basicSize: pr.basic_size ?? "",
              specLimitMax: pr.spec_limit_max ?? "",
              specLimitMin: pr.spec_limit_min ?? "",
              wearLimit: pr.wear_limit ?? "",
            });
          }
        } else if (paramErr && !isMissingSchemaError(paramErr)) {
          console.warn("inward_item_parameters fetch warning:", paramErr.message);
        }
      }
      const mappedItems: InwardItem[] = (data ?? []).map((r: any) => ({
        id: r.id, inwardBillId: r.inward_bill_id,
        gaugeName: r.gauge_name, class: r.class, gaugeType: r.gauge_type,
        identificationNo: r.identification_no, calibFrequency: r.calib_frequency,
        make: r.make, manuSrNo: r.manu_sr_no, process: r.process, unit: r.unit,
        calibLocation: r.calib_location, calibUnder: r.calib_under,
        gaugeCondition: r.gauge_condition, method: r.method,
        size: r.size, upperTolerance: r.upper_tolerance, lowerTolerance: r.lower_tolerance,
        specification: r.specification,
        parameters: paramsByItem[r.id]?.length
          ? paramsByItem[r.id]
          : Array.isArray(r.parameters) && r.parameters.length > 0
            ? r.parameters
            : deriveParameters(r.gauge_type, r.size, r.upper_tolerance, r.lower_tolerance, r.unit || "mm", r.specification || ""),
        labId: r.lab_id ?? "",
      }));
      setItems(mappedItems);
      setSavedDataList(mappedItems);
    }
    setItemLoading(false);
  };

  const getPayload = (data: Omit<InwardBill, "id">) => {
    const partyObj = partyList.find(p => p.name === data.clientName);
    const firmObj  = firmList.find(f => f.name === data.billingFirm);
    const empObj   = employeeList.find(e => e.name === data.labAuthorizedPerson);
    return {
      party_id: partyObj?.id ?? null,
      billing_firm_id: firmObj?.id ?? null,
      client_dc_no: data.clientDcNo || null,
      client_dc_date: data.clientDcDate || null,
      through: data.through || null,
      inward_date: data.inwardDate || null,
      receive_date: data.receiveDate || null,
      commit_date: data.commitDate || null,
      calib_method: data.calibMethod || "Lab Method",
      method_of_reporting: data.methodOfReporting || "Lab Format",
      mode_of_collection: data.modeOfCollection || "By Hand",
      mode_of_dispatch: data.modeOfDispatch || "By Hand",
      compliance: data.compliance || "Required",
      decision_rule: data.decisionRule || "Yes",
      any_specific_req: data.anySpecificReq || null,
      lab_authorized_person_id: empObj?.id ?? null,
      customer_auth_person: data.customerAuthPerson || null,
      contact: data.contact || null,
    };
  };

  // ── Auto-generate Next Sequential Inward Challan No (e.g. 19519, 19520, ...) ──
  const generateNextInwardNo = async (): Promise<string> => {
    const { data } = await supabase.from("inward_bills").select("inward_no");
    let maxNo = 19518;
    for (const r of data ?? []) {
      if (r.inward_no) {
        const num = parseInt(String(r.inward_no).replace(/\D/g, ""), 10);
        if (!isNaN(num) && num > maxNo) {
          maxNo = num;
        }
      }
    }
    return String(maxNo + 1);
  };

  // ── Bill CRUD ──
  const handleBillSave = async (data: Omit<InwardBill, "id">) => {
    if (!data.clientName) { swalWarning("Client Required", "Please select a Client Name."); return; }
    const payload = getPayload(data);
    if (!payload.party_id) {
      const msg = "Selected client / party not found in system.";
      setBillError(msg);
      swalError("Invalid Client", msg);
      return;
    }
    const nextInwardNo = await generateNextInwardNo();
    const finalPayload = { ...payload, inward_no: nextInwardNo };
    const { data: row, error } = await supabase.from("inward_bills").insert(finalPayload).select("id, inward_no").single();
    if (error) { setBillError(error.message); swalError("Save Failed", error.message); return; }
    const newBillId = String(row?.id);
    await fetchBills();
    swalToast(`Inward Challan #${row?.inward_no || newBillId} created`);
    setActiveBillId(newBillId);
    setItemForm(EMPTY_ITEM);
    setEditingItemId(null);
    await fetchItems(newBillId);
    fetchPastGauges(String(payload.party_id));
    setView("items");
  };

  const handleBillUpdate = async (data: Omit<InwardBill, "id">) => {
    if (editingBillId === null) return;
    const payload = getPayload(data);
    const { error } = await supabase.from("inward_bills").update(payload).eq("id", editingBillId);
    if (error) { setBillError(error.message); swalError("Update Failed", error.message); return; }
    swalToast("Inward Challan updated");
    setEditingBillId(null);
    fetchBills();
  };

  const handleBillDelete = async (idToDelete: string) => {
    if (!(await swalConfirmDelete("Inward Challan", "All gauges attached to this challan will also be deleted."))) return;
    const { error } = await supabase.from("inward_bills").delete().eq("id", idToDelete);
    if (error) { setBillError(error.message); swalError("Delete Failed", error.message); return; }
    if (editingBillId === idToDelete) { setEditingBillId(null); }
    if (activeBillId === idToDelete) { setActiveBillId(null); setView("list"); }
    swalToast("Inward Challan deleted", "info");
    fetchBills();
  };

  const handleBillEdit = (bill: InwardBill) => {
    setEditingBillId(bill.id);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const billFormInitial = editingBillId !== null
    ? (bills.find(b => b.id === editingBillId) ?? EMPTY_BILL)
    : EMPTY_BILL;

  // ── Auto-generate Next 8-Digit VMC Lab ID (YYMMXXXX) ──
  const generateNextLabId = async (): Promise<string> => {
    const [itemsRes, jobsRes] = await Promise.all([
      supabase.from("inward_items").select("lab_id"),
      supabase.from("calib_jobs").select("lab_id"),
    ]);
    const allIds = [
      ...(itemsRes.data ?? []).map((r: any) => r.lab_id),
      ...(jobsRes.data ?? []).map((r: any) => r.lab_id),
    ].filter(Boolean);

    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const prefix = `${yy}${mm}`;

    let maxSeq = 0;
    for (const id of allIds) {
      const str = String(id).trim();
      if (str.startsWith(prefix) && str.length >= 8) {
        const seq = parseInt(str.slice(prefix.length), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      } else if (/^\d{8}$/.test(str)) {
        const seq = parseInt(str.slice(4), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }
    const nextSeq = maxSeq > 0 ? maxSeq + 1 : 1001;
    return `${prefix}${String(nextSeq).padStart(4, "0")}`;
  };

  // ── Item CRUD ──
  const handleItemSave = async () => {
    if (!itemForm.gaugeName || activeBillId === null) {
      swalWarning("Gauge Name Required", "Please select a Gauge / Instrument Name.");
      return;
    }
    setItemError(null);

    // Calibration frequency validation
    const rawFreq = (itemForm.calibFrequency || "").trim();
    if (!rawFreq) {
      const msg = "Invalid frequency limit: Calibration frequency is not set. Please specify a frequency limit (e.g. 5).";
      setItemError(msg);
      swalWarning("Frequency Required", msg);
      return;
    }
    const freqNum = parseInt(rawFreq.replace(/\D+/g, ""), 10);
    if (isNaN(freqNum) || freqNum <= 0) {
      const msg = "Invalid frequency limit: Calibration frequency must be a valid positive number.";
      setItemError(msg);
      swalWarning("Invalid Frequency", msg);
      return;
    }
    const normGauge = (itemForm.gaugeName || "").toLowerCase().replace(/guage/g, "gauge").replace(/[^a-z0-9]/g, "").trim();
    const maxReadings = readingMastersMap[normGauge];
    if (maxReadings && freqNum > maxReadings) {
      const msg = `Frequency limit exceeded: The entered frequency (${freqNum}) exceeds the available readings (${maxReadings}) in Reading Master for ${itemForm.gaugeName}.`;
      setItemError(msg);
      swalWarning("Frequency Limit Exceeded", msg);
      return;
    }

    let finalLabId = itemForm.labId?.trim();
    if (!finalLabId) {
      finalLabId = await generateNextLabId();
    }
    const payload = {
      inward_bill_id: activeBillId, gauge_name: itemForm.gaugeName,
      class: itemForm.class, gauge_type: itemForm.gaugeType,
      identification_no: itemForm.identificationNo, calib_frequency: itemForm.calibFrequency,
      make: itemForm.make, manu_sr_no: itemForm.manuSrNo, process: itemForm.process,
      unit: itemForm.unit, calib_location: itemForm.calibLocation, calib_under: itemForm.calibUnder,
      gauge_condition: itemForm.gaugeCondition, method: itemForm.method,
      size: itemForm.size, upper_tolerance: itemForm.upperTolerance, lower_tolerance: itemForm.lowerTolerance,
      specification: itemForm.specification || (itemForm.size ? `${itemForm.size} mm` : ""),
      lab_id: finalLabId,
    };
    const { data: insertedItem, error } = await supabase.from("inward_items").insert(payload).select("id").single();
    if (error) { setItemError(error.message); swalError("Save Failed", error.message); return; }
    if (insertedItem?.id && itemForm.parameters?.length) {
      const { error: pErr } = await supabase.from("inward_item_parameters").insert(
        itemForm.parameters.map((p, idx) => ({
          inward_item_id: insertedItem.id,
          parameter: p.parameter,
          basic_size: p.basicSize,
          spec_limit_max: p.specLimitMax,
          spec_limit_min: p.specLimitMin,
          wear_limit: p.wearLimit,
          sort_order: idx,
        }))
      );
      if (pErr && !isMissingSchemaError(pErr)) console.warn("inward_item_parameters insert:", pErr.message);
    }
    setItemForm(EMPTY_ITEM);
    swalToast("Gauge item added to challan");
    fetchItems(activeBillId);
  };

  const handleItemUpdate = async () => {
    if (editingItemId === null || activeBillId === null) return;
    setItemError(null);

    // Calibration frequency validation
    const rawFreq = (itemForm.calibFrequency || "").trim();
    if (!rawFreq) {
      const msg = "Invalid frequency limit: Calibration frequency is not set. Please specify a frequency limit (e.g. 5).";
      setItemError(msg);
      swalWarning("Frequency Required", msg);
      return;
    }
    const freqNum = parseInt(rawFreq.replace(/\D+/g, ""), 10);
    if (isNaN(freqNum) || freqNum <= 0) {
      const msg = "Invalid frequency limit: Calibration frequency must be a valid positive number.";
      setItemError(msg);
      swalWarning("Invalid Frequency", msg);
      return;
    }
    const normGauge = (itemForm.gaugeName || "").toLowerCase().replace(/guage/g, "gauge").replace(/[^a-z0-9]/g, "").trim();
    const maxReadings = readingMastersMap[normGauge];
    if (maxReadings && freqNum > maxReadings) {
      const msg = `Frequency limit exceeded: The entered frequency (${freqNum}) exceeds the available readings (${maxReadings}) in Reading Master for ${itemForm.gaugeName}.`;
      setItemError(msg);
      swalWarning("Frequency Limit Exceeded", msg);
      return;
    }

    const payload = {
      gauge_name: itemForm.gaugeName, class: itemForm.class, gauge_type: itemForm.gaugeType,
      identification_no: itemForm.identificationNo, calib_frequency: itemForm.calibFrequency,
      make: itemForm.make, manu_sr_no: itemForm.manuSrNo, process: itemForm.process,
      unit: itemForm.unit, calib_location: itemForm.calibLocation, calib_under: itemForm.calibUnder,
      gauge_condition: itemForm.gaugeCondition, method: itemForm.method,
      size: itemForm.size, upper_tolerance: itemForm.upperTolerance, lower_tolerance: itemForm.lowerTolerance,
      specification: itemForm.specification || (itemForm.size ? `${itemForm.size} ${itemForm.unit || "mm"}` : ""),
    };
    const { error } = await supabase.from("inward_items").update(payload).eq("id", editingItemId);
    if (error) { setItemError(error.message); swalError("Update Failed", error.message); return; }
    if (itemForm.parameters?.length) {
      const { error: delErr } = await supabase.from("inward_item_parameters").delete().eq("inward_item_id", editingItemId);
      if (!delErr) {
        await supabase.from("inward_item_parameters").insert(
          itemForm.parameters.map((p, idx) => ({
            inward_item_id: editingItemId,
            parameter: p.parameter,
            basic_size: p.basicSize,
            spec_limit_max: p.specLimitMax,
            spec_limit_min: p.specLimitMin,
            wear_limit: p.wearLimit,
            sort_order: idx,
          }))
        );
      } else if (!isMissingSchemaError(delErr)) {
        console.warn("inward_item_parameters update:", delErr.message);
      }
    }
    swalToast("Gauge item updated");
    setItemForm(EMPTY_ITEM); setEditingItemId(null); setView("items"); fetchItems(activeBillId);
  };

  const handleItemDelete = async (itemId: string) => {
    if (activeBillId === null) return;
    if (!(await swalConfirmDelete("Gauge Item", "Remove this gauge item from the inward challan?"))) return;
    const { error } = await supabase.from("inward_items").delete().eq("id", itemId);
    if (error) { setItemError(error.message); swalError("Delete Failed", error.message); return; }
    swalToast("Gauge item removed", "info");
    fetchItems(activeBillId);
  };

  const handleItemEdit = (item: InwardItem) => {
    setEditingItemId(item.id);
    setItemForm({
      gaugeName: item.gaugeName, class: item.class, gaugeType: item.gaugeType,
      identificationNo: item.identificationNo, calibFrequency: item.calibFrequency,
      make: item.make, manuSrNo: item.manuSrNo, process: item.process,
      unit: item.unit, calibLocation: item.calibLocation, calibUnder: item.calibUnder,
      gaugeCondition: item.gaugeCondition, method: item.method,
      size: item.size, upperTolerance: item.upperTolerance, lowerTolerance: item.lowerTolerance,
      specification: item.specification, parameters: item.parameters, labId: item.labId
    });
    const formAnchor = document.getElementById("inward-form-container");
    if (formAnchor) formAnchor.scrollIntoView({ behavior: "smooth" });
  };

  const handleOpenChallan = (bill: InwardBill) => {
    setActiveBillId(bill.id);
    setItemForm(EMPTY_ITEM);
    setEditingItemId(null);
    setExpandedRow(null);
    fetchItems(bill.id);
    fetchPastGauges(bill.partyId);
    setView("items");
  };

  const handlePrintChallan = async (bill: InwardBill) => {
    setActiveBillId(bill.id);
    setExpandedRow(null);
    await fetchItems(bill.id);
    setView("challan");
    setTimeout(() => window.print(), 300);
  };

  const handleOpenOA = async (bill: InwardBill) => {
    const { data } = await supabase.from("inward_items").select("*").eq("inward_bill_id", bill.id).order("id");
    const billItems: InwardItem[] = (data ?? []).map((r: any) => ({
      id: r.id, inwardBillId: r.inward_bill_id,
      gaugeName: r.gauge_name, class: r.class, gaugeType: r.gauge_type,
      identificationNo: r.identification_no, calibFrequency: r.calib_frequency,
      make: r.make, manuSrNo: r.manu_sr_no, process: r.process, unit: r.unit,
      calibLocation: r.calib_location, calibUnder: r.calib_under,
      gaugeCondition: r.gauge_condition, method: r.method,
      size: r.size, upperTolerance: r.upper_tolerance, lowerTolerance: r.lower_tolerance,
      specification: r.specification,
      parameters: Array.isArray(r.parameters) && r.parameters.length > 0
        ? r.parameters
        : deriveParameters(r.gauge_type, r.size, r.upper_tolerance, r.lower_tolerance, r.unit || "mm", r.specification || ""),
      labId: r.lab_id ?? "",
    }));
    setOaModalBill(bill);
    setOaModalItems(billItems);
  };

  // ── Use past gauge directly into form ──
  const handleUsePastGauge = (past: any) => {
    setItemForm({
      gaugeName: past.gauge_name || "",
      class: past.class || "No Type",
      gaugeType: past.gauge_type || "OD Limit Gauge",
      identificationNo: past.identification_no || "",
      calibFrequency: past.calib_frequency || "",
      make: past.make || "",
      manuSrNo: past.manu_sr_no || "",
      process: past.process || "Calibration",
      unit: past.unit || "mm",
      calibLocation: past.calib_location || "Permanent Facility",
      calibUnder: past.calib_under || "NABL",
      gaugeCondition: past.gauge_condition || "ok",
      method: past.method || "Tolerance Method",
      size: past.size || "",
      upperTolerance: past.upper_tolerance || "",
      lowerTolerance: past.lower_tolerance || "",
      specification: past.specification || (past.size ? `${past.size} mm` : ""),
      parameters: Array.isArray(past.parameters) && past.parameters.length > 0
        ? past.parameters
        : deriveParameters(past.gauge_type, past.size, past.upper_tolerance, past.lower_tolerance),
      labId: "", // Will be assigned fresh on save
    });
    const formAnchor = document.getElementById("inward-form-container");
    if (formAnchor) formAnchor.scrollIntoView({ behavior: "smooth" });
  };

  // ── Date parsing helper for robust filtering ──
  const parseToTimestamp = (dateStr?: string | null): number | null => {
    if (!dateStr || !dateStr.trim()) return null;
    const s = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const parts = s.slice(0, 10).split("-");
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.getTime();
    }
    const m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) {
      const d = new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
      return d.getTime();
    }
    const t = new Date(s).getTime();
    return isNaN(t) ? null : t;
  };

  // ── Filtered / paginated bills with "View List" date filter ──
  const filteredBills = bills.filter(b => {
    const matchesSearch = [
      b.inwardNo, b.id, b.clientName, b.billingTo, b.deliveryTo, b.clientDcNo, b.calibMethod
    ].some(v => (v ?? "").toLowerCase().includes(billSearch.toLowerCase()));
    if (!matchesSearch) return false;

    if (filterRange) {
      const recordTime = parseToTimestamp(b.inwardDate) ?? parseToTimestamp(b.receiveDate);
      if (filterRange.from) {
        const fromTime = parseToTimestamp(filterRange.from);
        if (fromTime !== null && recordTime !== null && recordTime < fromTime) {
          return false;
        }
      }
      if (filterRange.to) {
        const toTime = parseToTimestamp(filterRange.to);
        // Include the entire day of 'to'
        if (toTime !== null && recordTime !== null && recordTime > toTime + 86400000 - 1) {
          return false;
        }
      }
    }
    return true;
  });

  const totalBillPages = Math.ceil(filteredBills.length / rowsPerPage);
  const paginatedBills = filteredBills.slice((billPage - 1) * rowsPerPage, billPage * rowsPerPage);
  const billExportData = filteredBills.map(b => ({
    inwardNo: b.inwardNo || b.id,
    clientName: b.clientName,
    inwardDate: b.inwardDate || "",
    dcInfo: `${b.clientDcNo ? `${b.clientDcNo}, ` : ""}${b.clientDcDate || ""}`,
    receiveDate: b.receiveDate || "",
    billingTo: b.billingTo || "",
    deliveryTo: b.deliveryTo || "",
    calibMethod: b.calibMethod || "",
  }));

  // ── Filtered / paginated items ──
  const filteredItems = items.filter(it =>
    [it.gaugeName, it.identificationNo, it.process, it.labId, it.make, it.specification].some(v =>
      (v ?? "").toLowerCase().includes(itemSearch.toLowerCase())
    )
  );
  const totalItemPages = Math.ceil(filteredItems.length / itemRowsPerPage);
  const paginatedItems = filteredItems.slice((itemPage - 1) * itemRowsPerPage, itemPage * itemRowsPerPage);
  const itemExportData = filteredItems.map(it => ({
    labId: it.labId, gaugeName: it.gaugeName, identificationNo: it.identificationNo,
    specification: it.specification, manuSrNo: it.manuSrNo, calibFrequency: it.calibFrequency,
    process: it.process
  }));

  // ── Filtered past gauges ──
  const filteredPastGauges = pastGauges.filter(pg =>
    [pg.gauge_name, pg.identification_no, pg.make, pg.specification].some(v =>
      (v ?? "").toLowerCase().includes(pastGaugesSearch.toLowerCase())
    )
  );

  const activeBill = bills.find(b => b.id === activeBillId);

  // ── Render: Challan print view ──
  if (view === "challan" && activeBill) {
    return (
      <div>
        <div className="print:hidden p-4 flex items-center gap-3 border-b border-border bg-white shadow-sm">
          <button
            onClick={() => setView("list")}
            className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors"
          >
            ← Back to Inward
          </button>
          <button
            onClick={() => window.print()}
            className="bg-[#e85d04] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-[#c74e03] transition-colors inline-flex items-center gap-1.5 shadow-sm"
          >
            <Printer size={14} /> Print / Save PDF
          </button>
          <span className="text-xs font-medium text-text-primary">Inward Challan #{activeBill.id} — {activeBill.clientName}</span>
        </div>
        <InwardChallan
          bill={activeBill}
          items={items}
          clientAddress={partyAddressMap[activeBill.clientName] ?? ""}
          firm={firmByNameMap[activeBill.billingFirm] ?? null}
        />
      </div>
    );
  }

  // ── Render: Items view (Image 2) ──
  if (view === "items" || view === "edit_item") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full flex flex-col gap-6">

        {/* Tag Label Modal */}
        {tagModalOpen && activeBill && (
          <GaugeTagModal
            bill={activeBill}
            items={items}
            selectedItem={tagModalSelectedItem}
            onClose={() => { setTagModalOpen(false); setTagModalSelectedItem(null); }}
          />
        )}

        {/* Datasheet Modal */}
        {datasheetModalItem && activeBill && (
          <InwardDatasheetModal
            bill={activeBill}
            item={datasheetModalItem}
            clientAddress={partyAddressMap[activeBill.clientName]}
            onClose={() => setDatasheetModalItem(null)}
          />
        )}

        {/* Top Header matching Image 2 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-border shadow-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              {activeBill?.clientName}
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-7 h-7 rounded bg-orange-50 text-[#e85d04] flex items-center justify-center border border-orange-200">
                <TableIcon size={16} />
              </div>
              <h1 className="text-xl font-bold text-text-primary">
                Inward No. {activeBill?.inwardNo || activeBill?.id} / {activeBill?.inwardDate}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePrintChallan(activeBill!)}
              className="border border-border text-text-secondary text-xs font-medium px-3 py-1.5 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5"
            >
              <Printer size={13} /> Print Challan
            </button>
            <button
              onClick={() => { setView("list"); setActiveBillId(null); }}
              className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded-lg transition-colors shadow-sm"
            >
              Close
            </button>
          </div>
        </div>

        {itemError && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">{itemError}</div>}

        {/* ── 1. Gauge Inward Form (Blue Header) ── */}
        <div id="inward-form-container">
          <InwardItemForm
            form={itemForm}
            editingItemId={editingItemId}
            gaugeNames={gaugeNames}
            readingMastersMap={readingMastersMap}
            threadSpecs={threadSpecs}
            taperReadings={taperReadings}
            dialTables={dialTables}
            gaugeTypeByName={gaugeTypeByName}
            onChange={(field, value) => setItemForm(prev => ({ ...prev, [field]: value }))}
            onSave={handleItemSave}
            onUpdate={handleItemUpdate}
            onBack={() => { setView("list"); setActiveBillId(null); setEditingItemId(null); setItemForm(EMPTY_ITEM); }}
          />
        </div>

        {/* ── 2. Company Gauge List (Yellow Header) ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#f39c12] text-white px-5 py-2.5 font-bold text-xs uppercase flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>Company Gauge List</span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-normal text-white/90">Search:</span>
              <input
                value={pastGaugesSearch}
                onChange={e => setPastGaugesSearch(e.target.value)}
                placeholder="Search registered..."
                className="bg-white text-gray-900 border border-amber-300 rounded px-2.5 py-1 text-xs focus:outline-none w-52"
              />
            </div>
          </div>

          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs min-w-[850px]">
              <thead className="bg-amber-50/70 border-b border-amber-200 text-amber-950 font-semibold sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-2 border-r border-amber-200/50">ID</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">NAME</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">MAKE</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">IDENTIFICATION NO.</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">SPECIFICATION</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">SR. NO.</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">FREQ</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">DUE DATE</th>
                  <th className="px-4 py-2 text-center w-24">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pastGaugesLoading ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-text-muted">Loading past registered gauges...</td></tr>
                ) : filteredPastGauges.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-6 text-center text-text-muted">
                      {pastGauges.length === 0
                        ? "No previous calibration records found for this company. Fill the Gauge Inward Form above to add new gauges."
                        : "No matching registered gauges found."}
                    </td>
                  </tr>
                ) : filteredPastGauges.map((pg, idx) => (
                  <tr key={pg.id || idx} className="hover:bg-amber-50/30 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-text-secondary border-r border-border">{pg.lab_id || pg.id}</td>
                    <td className="px-4 py-2.5 font-medium text-text-primary border-r border-border">{pg.gauge_name}</td>
                    <td className="px-4 py-2.5 text-text-secondary border-r border-border">{pg.make || "—"}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-text-primary border-r border-border">{pg.identification_no || "—"}</td>
                    <td className="px-4 py-2.5 text-text-secondary border-r border-border">{pg.specification || (pg.size ? `${pg.size} mm` : "—")}</td>
                    <td className="px-4 py-2.5 text-text-secondary border-r border-border">{pg.manu_sr_no || "—"}</td>
                    <td className="px-4 py-2.5 text-text-secondary border-r border-border">{pg.calib_frequency || "—"}</td>
                    <td className="px-4 py-2.5 text-text-secondary border-r border-border">{pg.computedDueDate || "—"}</td>
                    <td className="px-4 py-2.5 text-center">
                      <button
                        onClick={() => handleUsePastGauge(pg)}
                        className="text-[#e85d04] hover:underline font-bold text-xs"
                      >
                        Add
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-5 py-2.5 bg-surface-subtle border-t border-border text-xs text-text-secondary flex justify-between items-center">
            <span>Showing 1 to {filteredPastGauges.length} of {pastGauges.length} entries</span>
          </div>
        </div>

        {/* ── 3. Inward Gauges / Instruments (Blue Header) ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
            <span>Inward Gauges / Instruments</span>
            <button
              onClick={() => { setTagModalSelectedItem(null); setTagModalOpen(true); }}
              disabled={items.length === 0}
              className="bg-[#005a92] hover:bg-[#004b7a] text-white text-xs font-semibold px-3 py-1 rounded inline-flex items-center gap-1.5 shadow-sm disabled:opacity-40"
            >
              <Tag size={12} /> Print Tag ▾
            </button>
          </div>

          <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Show</span>
              <select
                value={itemRowsPerPage}
                onChange={e => { setItemRowsPerPage(Number(e.target.value)); setItemPage(1); }}
                className="border border-gray-300 rounded px-2 py-1 bg-white text-text-primary text-xs"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
              <span className="text-text-secondary">entries</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={itemSearch}
                onChange={e => { setItemSearch(e.target.value); setItemPage(1); }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[950px]">
              <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                <tr>
                  <th className="px-4 py-2.5 border-r border-border">IW ID</th>
                  <th className="px-4 py-2.5 border-r border-border">LAB ID</th>
                  <th className="px-4 py-2.5 border-r border-border">NAME</th>
                  <th className="px-4 py-2.5 border-r border-border">IDENTIFICATION NO.</th>
                  <th className="px-4 py-2.5 border-r border-border">SPECIFICATION</th>
                  <th className="px-4 py-2.5 border-r border-border">FREQ</th>
                  <th className="px-4 py-2.5 border-r border-border">MANF. SR. NO</th>
                  <th className="px-4 py-2.5 border-r border-border">PROCESS</th>
                  <th className="px-4 py-2.5 text-center w-56">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {itemLoading ? (
                  <tr><td colSpan={9} className="px-4 py-10 text-center"><div className="w-5 h-5 border-2 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto" /></td></tr>
                ) : paginatedItems.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-10 text-center text-text-muted">No items added to this inward challan yet. Use the form above or pick from history.</td></tr>
                ) : paginatedItems.map((it, idx) => (
                  <tr key={it.id} className="hover:bg-surface-subtle transition-colors">
                    <td className="px-4 py-3 font-mono text-text-secondary border-r border-border">
                      {activeBill?.inwardNo || activeBill?.id} / {(itemPage - 1) * itemRowsPerPage + idx + 1}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-[#e85d04] border-r border-border">
                      {it.labId || it.id}
                    </td>
                    <td className="px-4 py-3 font-medium text-text-primary border-r border-border">
                      {it.gaugeName}{it.make ? `, ${it.make}` : ""}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary border-r border-border">
                      {it.identificationNo || "—"}
                    </td>
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {it.specification || (it.size ? `${it.size} mm` : "—")}
                    </td>
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {it.calibFrequency || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-text-secondary border-r border-border">
                      {it.manuSrNo || "—"}
                    </td>
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {it.process}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-xs">
                        <button
                          onClick={() => { setTagModalSelectedItem(it); setTagModalOpen(true); }}
                          className="text-[#e85d04] hover:underline font-medium"
                        >
                          Tag
                        </button>
                        <span className="text-gray-300">|</span>
                        <button
                          onClick={() => setDatasheetModalItem(it)}
                          className="text-[#e85d04] hover:underline font-medium"
                        >
                          Datasheet
                        </button>
                        <span className="text-gray-300">|</span>
                        <button
                          onClick={() => handleItemEdit(it)}
                          className="text-[#e85d04] hover:underline font-medium"
                        >
                          Edit
                        </button>
                        <span className="text-gray-300">|</span>
                        <button
                          onClick={() => handleItemDelete(it.id)}
                          className="text-red-600 hover:underline font-medium"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
            <span>Showing {filteredItems.length === 0 ? 0 : (itemPage - 1) * itemRowsPerPage + 1} to {Math.min(itemPage * itemRowsPerPage, filteredItems.length)} of {filteredItems.length} entries</span>
            <div className="flex items-center gap-1">
              <button onClick={() => setItemPage(p => Math.max(1, p - 1))} disabled={itemPage === 1} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Previous</button>
              {Array.from({ length: Math.min(totalItemPages, 5) }, (_, i) => i + 1).map(pg => (
                <button key={pg} onClick={() => setItemPage(pg)} className={`px-3 py-1 border rounded transition-colors ${itemPage === pg ? "bg-[#e85d04] text-white border-[#e85d04]" : "border-border hover:bg-surface-muted"}`}>{pg}</button>
              ))}
              <button onClick={() => setItemPage(p => Math.min(totalItemPages, p + 1))} disabled={itemPage === totalItemPages || totalItemPages === 0} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Next</button>
            </div>
          </div>
        </div>

        {/* ── 4. Saved Data List (Yellow Header) ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#f39c12] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
            <span>Saved Data List</span>
          </div>
          <div className="overflow-x-auto max-h-56">
            <table className="w-full text-left text-xs min-w-[850px]">
              <thead className="bg-amber-50/70 border-b border-amber-200 text-amber-950 font-semibold sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-2 border-r border-amber-200/50">ID</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">NAME</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">MAKE</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">IDENTIFICATION NO.</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">SPECIFICATION</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">SR. NO.</th>
                  <th className="px-4 py-2 border-r border-amber-200/50">FREQ</th>
                  <th className="px-4 py-2 text-center w-24">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {savedDataList.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-6 text-center text-text-muted">
                      No saved data yet. Items added above will appear here.
                    </td>
                  </tr>
                ) : (
                  savedDataList.map((sItem) => (
                    <tr key={sItem.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-2 font-mono text-text-secondary border-r border-border">{sItem.labId || sItem.id}</td>
                      <td className="px-4 py-2 font-medium text-text-primary border-r border-border">{sItem.gaugeName}</td>
                      <td className="px-4 py-2 text-text-secondary border-r border-border">{sItem.make || "—"}</td>
                      <td className="px-4 py-2 font-mono text-text-secondary border-r border-border">{sItem.identificationNo || "—"}</td>
                      <td className="px-4 py-2 text-text-secondary border-r border-border">{sItem.specification || (sItem.size ? `${sItem.size} mm` : "—")}</td>
                      <td className="px-4 py-2 text-text-secondary border-r border-border">{sItem.manuSrNo || "—"}</td>
                      <td className="px-4 py-2 text-text-secondary border-r border-border">{sItem.calibFrequency || "—"}</td>
                      <td className="px-4 py-2 text-center">
                        <button
                          onClick={() => handleItemEdit(sItem)}
                          className="text-[#e85d04] hover:underline font-semibold text-xs"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

      </motion.div>
    );
  }

  // ── Render: List view (Image 1) ──
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full flex flex-col gap-6">

      {/* OA Modal */}
      {oaModalBill && (
        <InwardOAModal
          bill={oaModalBill}
          items={oaModalItems}
          clientAddress={partyAddressMap[oaModalBill.clientName]}
          firm={firmByNameMap[oaModalBill.billingFirm] ?? null}
          party={partyDetailsMap[oaModalBill.clientName] ?? null}
          ratesByGauge={ratesByGauge}
          onClose={() => setOaModalBill(null)}
        />
      )}

      {/* Page Header matching Image 1: TABLES / Inward Challan */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Inward Challan</h1>
        </div>
      </div>

      {billError && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">{billError}</div>}

      {/* ── 1. Create Challan Form (Image 1 top card) ── */}
      {showForm && (
        <InwardBillForm
          initial={billFormInitial}
          editingId={editingBillId}
          partyNames={partyNames}
          partyDetailsMap={partyDetailsMap}
          firmNames={firmList.map(f => f.name)}
          employeeNames={employeeList.map(e => e.name)}
          onSave={handleBillSave}
          onUpdate={handleBillUpdate}
          onDelete={() => { if (editingBillId) handleBillDelete(editingBillId); }}
          onCancel={() => { setEditingBillId(null); }}
        />
      )}

      {/* ── 2. View List (Image 1 date filter card) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase">
          <span>View List</span>
        </div>
        <div className="p-4 flex items-center gap-4 flex-wrap text-xs bg-surface-subtle/50">
          <div className="flex items-center gap-2">
            <span className="font-medium text-text-secondary">From:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-text-secondary">To:</span>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
            />
          </div>
          <button
            onClick={() => {
              if (!dateFrom && !dateTo) {
                setFilterRange(null);
              } else {
                setFilterRange({ from: dateFrom, to: dateTo });
              }
              setBillPage(1);
            }}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white font-semibold px-4 py-1.5 rounded text-xs transition-colors shadow-sm"
          >
            View
          </button>
          {filterRange && (
            <button
              onClick={() => { setDateFrom(""); setDateTo(""); setFilterRange(null); setBillPage(1); }}
              className="text-xs text-text-muted hover:text-text-primary underline ml-2"
            >
              Clear Filter
            </button>
          )}
        </div>
      </div>

      {/* ── 3. Data table (Image 1 challans table) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] text-white px-4 py-2 font-bold text-xs uppercase">
          <span>Data table</span>
        </div>

        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Show</span>
            <select
              value={rowsPerPage}
              onChange={e => { setRowsPerPage(Number(e.target.value)); setBillPage(1); }}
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
              data={billExportData}
              columns={BILL_COLS}
              filename="inward-challans"
              visibleColumns={billVisibleCols}
              onVisibilityChange={setBillVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={billSearch}
                onChange={e => { setBillSearch(e.target.value); setBillPage(1); }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
                placeholder="Search challan, party..."
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {BILL_COLS.filter(c => billVisibleCols.includes(c.key)).map(col => (
                  <th key={col.key} className="px-4 py-2.5 border-r border-border">
                    {col.label}
                  </th>
                ))}
                <th className="px-4 py-2.5 text-center w-52">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {billLoading ? (
                <tr><td colSpan={billVisibleCols.length + 1} className="px-4 py-10 text-center"><div className="w-5 h-5 border-2 border-brand-orange border-t-transparent rounded-full animate-spin mx-auto" /></td></tr>
              ) : paginatedBills.length === 0 ? (
                <tr><td colSpan={billVisibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">No inward challan records found.</td></tr>
              ) : paginatedBills.map(bill => (
                <tr key={bill.id} className="hover:bg-surface-subtle transition-colors">
                  {billVisibleCols.includes("inwardNo") && (
                    <td className="px-4 py-3 font-mono font-bold text-[#e85d04] border-r border-border">
                      {bill.inwardNo || bill.id}
                    </td>
                  )}
                  {billVisibleCols.includes("clientName") && (
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border">
                      {bill.clientName}
                    </td>
                  )}
                  {billVisibleCols.includes("inwardDate") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.inwardDate || "—"}
                    </td>
                  )}
                  {billVisibleCols.includes("dcInfo") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.clientDcNo ? `${bill.clientDcNo}, ` : ""}{bill.clientDcDate || "—"}
                    </td>
                  )}
                  {billVisibleCols.includes("receiveDate") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.receiveDate || "—"}
                    </td>
                  )}
                  {billVisibleCols.includes("billingTo") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.billingTo || "—"}
                    </td>
                  )}
                  {billVisibleCols.includes("deliveryTo") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.deliveryTo || "—"}
                    </td>
                  )}
                  {billVisibleCols.includes("calibMethod") && (
                    <td className="px-4 py-3 text-text-secondary border-r border-border">
                      {bill.calibMethod || "—"}
                    </td>
                  )}
                  <td className="px-4 py-3 text-center">
                    <div className="grid grid-cols-2 gap-1.5 w-44 mx-auto">
                      {/* Open Button (goes to Image 2) */}
                      <button
                        onClick={() => handleOpenChallan(bill)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2 rounded text-center transition-colors shadow-sm"
                      >
                        Open
                      </button>

                      {/* Print IW */}
                      <button
                        onClick={() => handlePrintChallan(bill)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2 rounded text-center transition-colors shadow-sm"
                      >
                        Print IW
                      </button>

                      {/* OA / Pro.Inv. */}
                      <button
                        onClick={() => handleOpenOA(bill)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-1.5 rounded text-center transition-colors shadow-sm whitespace-nowrap text-[10px]"
                      >
                        OA / Pro.Inv.
                      </button>

                      {/* Edit */}
                      <button
                        onClick={() => handleBillEdit(bill)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2 rounded text-center transition-colors shadow-sm"
                      >
                        Edit
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
          <span>Showing {filteredBills.length === 0 ? 0 : (billPage - 1) * rowsPerPage + 1} to {Math.min(billPage * rowsPerPage, filteredBills.length)} of {filteredBills.length} entries</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setBillPage(p => Math.max(1, p - 1))} disabled={billPage === 1} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Previous</button>
            {Array.from({ length: Math.min(totalBillPages, 5) }, (_, i) => i + 1).map(pg => (
              <button key={pg} onClick={() => setBillPage(pg)} className={`px-3 py-1 border rounded transition-colors ${billPage === pg ? "bg-[#e85d04] text-white border-[#e85d04]" : "border-border hover:bg-surface-muted"}`}>{pg}</button>
            ))}
            <button onClick={() => setBillPage(p => Math.min(totalBillPages, p + 1))} disabled={billPage === totalBillPages || totalBillPages === 0} className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Next</button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
