import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  Printer,
  ArrowLeft,
  RefreshCw,
  Plus,
  Trash2,
  X,
  Check,
} from "lucide-react";
import { supabase, isMissingSchemaError, type DbFirm } from "../../lib/supabase";
import { swalError, swalSuccess, swalToast, swalWarning } from "../../lib/sweetAlert";
import { isValidPercent } from "../../lib/validators";
import ComboSelect from "../../components/ComboSelect";
import CustomSelect from "../../components/CustomSelect";

interface Party {
  id: string;
  name: string;
  address?: string;
  contact?: string;
  gst_no?: string;
  gst_type?: string;
  rate_type?: string;
  discount_rate?: number;
  email?: string;
}

interface InvoiceItemRow {
  id: string;
  sn: number;
  sys_iw_id: string;
  gauge_name: string;
  specification: string;
  identification: string;
  dc_no: string;
  hsn: string;
  qty: number;
  calib_rate: number;
  repair_rate: number;
  amount: number;
}

interface InvoiceRecord {
  id: string;
  sys_id: number;
  invoice_no: string;
  party_id: string;
  party_name?: string;
  invoice_date: string;
  amount: number;
  gst_amount: number;
  total: number;
  status: string;
  created_at?: string;
  // Detail payload in dc_ref
  order_no?: string;
  order_date?: string;
  billing_firm?: string;
  discount_calib_pct?: number;
  discount_repair_pct?: number;
  total_calib?: number;
  total_repair?: number;
  courier_ch?: number;
  pf_pct?: number;
  pf_amount?: number;
  gross_amount?: number;
  net_amount?: number;
  items: InvoiceItemRow[];
}

function formatDateDMY(dateStr?: string | null): string {
  if (!dateStr) return "";
  const parts = dateStr.split("T")[0].split("-");
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return dateStr;
  }
  return dateStr;
}

function getTodayDMY(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

function parseDMYtoYMD(dmyStr: string): string {
  const parts = dmyStr.split("-");
  if (parts.length === 3) {
    if (parts[2].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
  }
  return dmyStr;
}

function fromIsoDate(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return iso;
}

const DEFAULT_FIRMS = [
  "VIKRAMADITYA METROLOGY CENTRE LLP.",
  "VIKRAMADITYA CALIBRATION",
  "VIKRAMADITYA ENTERPRISES",
];

const emptyRow = (sn: number): InvoiceItemRow => ({
  id: String(Math.random()),
  sn,
  sys_iw_id: "",
  gauge_name: "",
  specification: "",
  identification: "-",
  dc_no: "",
  hsn: "998346",
  qty: 1,
  calib_rate: 0,
  repair_rate: 0,
  amount: 0,
});

export default function SalesInvoicePage() {
  const [viewMode, setViewMode] = useState<"list" | "new" | "modify" | "print">("list");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Core Data
  const [parties, setParties] = useState<Party[]>([]);
  const [firmsList, setFirmsList] = useState<DbFirm[]>([]);
  const [ratesByGauge, setRatesByGauge] = useState<Record<string, number>>({});
  const [customRatesMap, setCustomRatesMap] = useState<Record<string, Record<string, number>>>({});
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);

  const firmNames = useMemo(
    () => (firmsList.length > 0 ? firmsList.map(f => f.firm_name) : DEFAULT_FIRMS),
    [firmsList]
  );

  // List View Controls
  const [searchTerm, setSearchTerm] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Inline "Edit Info" Card State (Image 4)
  const [showEditInfo, setShowEditInfo] = useState(false);
  const [editInfoTarget, setEditInfoTarget] = useState<InvoiceRecord | null>(null);
  const [editClientName, setEditClientName] = useState("");
  const [editBillingDate, setEditBillingDate] = useState("");
  const [editOrderNo, setEditOrderNo] = useState("");
  const [editOrderDate, setEditOrderDate] = useState("");

  // Bottom "Filter" Card State (Image 1)
  const [filterFirm, setFilterFirm] = useState("");
  const [filterParty, setFilterParty] = useState("ALL");
  const [filterFrom, setFilterFrom] = useState("01-10-2026");
  const [filterTo, setFilterTo] = useState("01-11-2026");

  // Form State for "New Invoice" & "Modify Invoice"
  const [formBillingFirm, setFormBillingFirm] = useState(DEFAULT_FIRMS[0]);
  const [formBillingDate, setFormBillingDate] = useState(getTodayDMY());
  const [formParty, setFormParty] = useState("");
  const [formFromDate, setFormFromDate] = useState("01-05-2026");
  const [formToDate, setFormToDate] = useState(getTodayDMY());
  const [formOutwardNo, setFormOutwardNo] = useState("");
  const [formOrderNo, setFormOrderNo] = useState("-");
  const [formOrderDate, setFormOrderDate] = useState(getTodayDMY());

  // Item rows in active form
  const [formItems, setFormItems] = useState<InvoiceItemRow[]>([emptyRow(1)]);

  // Calculation fields in active form
  const [calibDiscountPct, setCalibDiscountPct] = useState(0);
  const [repairDiscountPct, setRepairDiscountPct] = useState(0);
  const [courierCharges, setCourierCharges] = useState(0);
  const [pfPct, setPfPct] = useState(0);

  // Print mode variant: "A" or "B"
  const [printVariant, setPrintVariant] = useState<"A" | "B">("A");

  // Load Invoices, Parties, Firms & Rates
  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [partyRes, firmRes, ratesRes, customRes, invRes, invItemsRes] = await Promise.all([
        supabase.from("parties").select("*").order("name"),
        supabase.from("firms").select("*").order("firm_name"),
        supabase.from("rates").select("gauge_type, calib_rate, repair_rate"),
        supabase.from("custom_po_rates").select("party_id, gauge_type, calib_rate, repair_rate"),
        supabase.from("invoices").select("*").order("created_at", { ascending: false }),
        supabase.from("invoice_items").select("*").order("sn"),
      ]);

      const pList: Party[] = partyRes.data || [];
      setParties(pList);
      setFirmsList((firmRes.data || []) as DbFirm[]);

      const rMap: Record<string, number> = {};
      (ratesRes.data || []).forEach((r: any) => {
        if (r.gauge_type) {
          rMap[String(r.gauge_type).trim().toLowerCase()] = Number(r.calib_rate || 0);
        }
      });
      setRatesByGauge(rMap);

      const cMap: Record<string, Record<string, number>> = {};
      (customRes.data || []).forEach((c: any) => {
        if (!c.party_id || !c.gauge_type) return;
        if (!cMap[c.party_id]) cMap[c.party_id] = {};
        cMap[c.party_id][String(c.gauge_type).trim().toLowerCase()] = Number(c.calib_rate ?? 0);
      });
      setCustomRatesMap(cMap);

      const itemsByInvoice: Record<string, InvoiceItemRow[]> = {};
      if (!invItemsRes.error && invItemsRes.data) {
        (invItemsRes.data as any[]).forEach((row, idx) => {
          if (!row.invoice_id) return;
          if (!itemsByInvoice[row.invoice_id]) itemsByInvoice[row.invoice_id] = [];
          itemsByInvoice[row.invoice_id].push({
            id: String(row.id),
            sn: row.sn || idx + 1,
            sys_iw_id: row.sys_iw_id || "",
            gauge_name: row.gauge_name || "",
            specification: row.specification || "",
            identification: row.identification || "-",
            dc_no: row.dc_no || "",
            hsn: row.hsn || "998346",
            qty: Number(row.qty || 1),
            calib_rate: Number(row.calib_rate || 0),
            repair_rate: Number(row.repair_rate || 0),
            amount: Number(row.amount || 0),
          });
        });
      } else if (invItemsRes.error && !isMissingSchemaError(invItemsRes.error)) {
        console.warn("invoice_items load warning:", invItemsRes.error.message);
      }

      const partyMap: Record<string, string> = {};
      pList.forEach(p => { partyMap[p.id] = p.name; });

      if (invRes.error) throw invRes.error;
      const invData = invRes.data;

      const mapped: InvoiceRecord[] = (invData || []).map((r: any) => {
        let meta: any = {};
        try {
          if (r.dc_ref && r.dc_ref.startsWith("{")) {
            meta = JSON.parse(r.dc_ref);
          }
        } catch {
          meta = {};
        }

        const normItems = itemsByInvoice[r.id];
        return {
          id: r.id,
          sys_id: meta.sys_id || parseInt(r.invoice_no.split("/").pop() || "0") || 0,
          invoice_no: r.invoice_no,
          party_id: r.party_id,
          party_name: partyMap[r.party_id] || "Unknown Client",
          invoice_date: r.invoice_date,
          amount: Number(r.amount || 0),
          gst_amount: Number(r.gst_amount || 0),
          total: Number(r.total || 0),
          status: r.status || "issued",
          created_at: r.created_at,
          order_no: meta.order_no || "-",
          order_date: meta.order_date || r.invoice_date,
          billing_firm: meta.billing_firm || (firmRes.data?.[0]?.firm_name ?? DEFAULT_FIRMS[0]),
          discount_calib_pct: meta.discount_calib_pct || 0,
          discount_repair_pct: meta.discount_repair_pct || 0,
          total_calib: meta.total_calib || r.amount || 0,
          total_repair: meta.total_repair || 0,
          courier_ch: meta.courier_ch || 0,
          pf_pct: meta.pf_pct || 0,
          pf_amount: meta.pf_amount || 0,
          gross_amount: meta.gross_amount || r.total || 0,
          net_amount: meta.net_amount || r.total || 0,
          items: (normItems && normItems.length > 0)
            ? normItems
            : (Array.isArray(meta.items) ? meta.items : []),
        };
      });

      // Sort by sys_id descending
      mapped.sort((a, b) => b.sys_id - a.sys_id);
      setInvoices(mapped);
    } catch (err: any) {
      console.error("Error loading invoice data:", err);
      setErrorMsg(err.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Recalculate row amounts & totals in real time
  const calculations = useMemo(() => {
    let totCalib = 0;
    let totRepair = 0;

    formItems.forEach(row => {
      const q = Number(row.qty) || 1;
      const c = Number(row.calib_rate) || 0;
      const r = Number(row.repair_rate) || 0;
      totCalib += q * c;
      totRepair += q * r;
    });

    const calibDiscount = (totCalib * (Number(calibDiscountPct) || 0)) / 100;
    const netCalib = Math.max(0, totCalib - calibDiscount);

    const repairDiscount = (totRepair * (Number(repairDiscountPct) || 0)) / 100;
    const netRepair = Math.max(0, totRepair - repairDiscount);

    const taxableTotal = netCalib + netRepair;
    const pfAmt = (taxableTotal * (Number(pfPct) || 0)) / 100;
    const courier = Number(courierCharges) || 0;

    const preGst = taxableTotal + courier + pfAmt;
    const gstAmt = Math.round(preGst * 0.18 * 100) / 100;
    const grossAmt = preGst + gstAmt;
    const netAmt = Math.round(grossAmt);

    return {
      totCalib,
      calibDiscount,
      totRepair,
      repairDiscount,
      taxableTotal,
      courier,
      pfAmt,
      gstAmt,
      grossAmt,
      netAmt,
    };
  }, [formItems, calibDiscountPct, repairDiscountPct, courierCharges, pfPct]);

  // Update item row field
  const handleItemRowChange = (index: number, field: keyof InvoiceItemRow, val: any) => {
    setFormItems(prev => {
      const copy = [...prev];
      const target = { ...copy[index], [field]: val };

      if (field === "qty" || field === "calib_rate" || field === "repair_rate") {
        const q = field === "qty" ? Number(val) : Number(target.qty);
        const c = field === "calib_rate" ? Number(val) : Number(target.calib_rate);
        const r = field === "repair_rate" ? Number(val) : Number(target.repair_rate);
        target.amount = (q || 1) * ((c || 0) + (r || 0));
      }

      copy[index] = target;
      return copy;
    });
  };

  // Add row directly below or at end
  const handleAddRow = (atIndex?: number) => {
    setFormItems(prev => {
      const newRow = emptyRow(prev.length + 1);
      if (typeof atIndex === "number") {
        const copy = [...prev];
        copy.splice(atIndex + 1, 0, newRow);
        // re-index sn
        return copy.map((r, i) => ({ ...r, sn: i + 1 }));
      }
      return [...prev, newRow].map((r, i) => ({ ...r, sn: i + 1 }));
    });
  };

  // Remove row
  const handleRemoveRow = (index: number) => {
    if (formItems.length <= 1) {
      setFormItems([emptyRow(1)]);
      return;
    }
    setFormItems(prev => {
      const copy = prev.filter((_, i) => i !== index);
      return copy.map((r, i) => ({ ...r, sn: i + 1 }));
    });
  };

  // Pull items from Outward Challan if Outward No is entered
  const handleFetchOutwardGauges = async () => {
    if (!formOutwardNo) {
      swalWarning("Outward No Required", "Please enter an Outward Challan No. to load gauges.");
      return;
    }

    try {
      const { data: disp } = await supabase
        .from("dispatches")
        .select("*")
        .eq("dc_no", formOutwardNo.trim())
        .single();

      if (!disp) {
        swalWarning("Challan Not Found", `Outward Challan #${formOutwardNo} was not found.`);
        return;
      }

      // If party is not set, set party + auto-apply party discount
      let dispPartyObj: Party | undefined;
      if (disp.party_id) {
        dispPartyObj = parties.find(p => p.id === disp.party_id);
        if (dispPartyObj) {
          setFormParty(dispPartyObj.name);
          if (dispPartyObj.discount_rate && calibDiscountPct === 0) {
            setCalibDiscountPct(Number(dispPartyObj.discount_rate) || 0);
          }
        }
      }

      // Fetch items attached from dispatch_items first, fallback to tracking_no JSON
      let itemIds: string[] = [];
      const { data: diRows, error: diErr } = await supabase
        .from("dispatch_items")
        .select("inward_item_id")
        .eq("dispatch_id", disp.id);
      if (!diErr && diRows && diRows.length > 0) {
        itemIds = diRows.map((x: any) => x.inward_item_id);
      } else {
        try {
          const parsed = JSON.parse(disp.tracking_no || "{}");
          if (Array.isArray(parsed.item_ids)) itemIds = parsed.item_ids;
        } catch {
          itemIds = [];
        }
      }

      if (itemIds.length > 0) {
        const { data: gauges } = await supabase
          .from("inward_items")
          .select("*, inward_bills(*)")
          .in("id", itemIds);

        if (gauges && gauges.length > 0) {
          const partyCustom = disp.party_id ? (customRatesMap[disp.party_id] || {}) : {};
          const loadedRows: InvoiceItemRow[] = gauges.map((g: any, idx: number) => {
            const gKey = String(g.gauge_name || "").trim().toLowerCase();
            const isPoParty = String(dispPartyObj?.rate_type || "").toLowerCase().includes("po");
            const unitRate = (isPoParty && partyCustom[gKey] != null)
              ? partyCustom[gKey]
              : (partyCustom[gKey] ?? ratesByGauge[gKey] ?? 0);
            const isRepair = String(g.process || "").toLowerCase() === "repair";
            const calibRate = isRepair ? 0 : unitRate;
            const repairRate = isRepair ? unitRate : 0;
            return {
              id: String(Math.random()),
              sn: idx + 1,
              sys_iw_id: g.inward_bills?.inward_no || "",
              gauge_name: g.gauge_name || "",
              specification: g.specification || (g.size ? `Range ${g.size} ${g.unit || "mm"}` : ""),
              identification: g.identification_no || "-",
              dc_no: g.inward_bills?.client_dc_no || disp.dc_no,
              hsn: "998346",
              qty: 1,
              calib_rate: calibRate,
              repair_rate: repairRate,
              amount: calibRate + repairRate,
            };
          });
          setFormItems(loadedRows);
        }
      }
    } catch (err: any) {
      swalError("Outward Fetch Failed", err.message);
    }
  };

  // Open "New Invoice" form
  const handleOpenNewInvoice = () => {
    setFormBillingFirm(DEFAULT_FIRMS[0]);
    setFormBillingDate(getTodayDMY());
    setFormParty("");
    setFormFromDate("01-05-2026");
    setFormToDate(getTodayDMY());
    setFormOutwardNo("");
    setFormOrderNo("-");
    setFormOrderDate(getTodayDMY());
    setFormItems([emptyRow(1)]);
    setCalibDiscountPct(0);
    setRepairDiscountPct(0);
    setCourierCharges(0);
    setPfPct(0);
    setViewMode("new");
  };

  // Open "Modify Invoice" form
  const handleOpenModifyInvoice = (inv: InvoiceRecord) => {
    setSelectedInvoice(inv);
    setFormBillingFirm(inv.billing_firm || DEFAULT_FIRMS[0]);
    setFormBillingDate(formatDateDMY(inv.invoice_date));
    setFormParty(inv.party_name || "");
    setFormOrderNo(inv.order_no || "-");
    setFormOrderDate(formatDateDMY(inv.order_date));
    setFormItems(inv.items.length > 0 ? inv.items : [emptyRow(1)]);
    setCalibDiscountPct(inv.discount_calib_pct || 0);
    setRepairDiscountPct(inv.discount_repair_pct || 0);
    setCourierCharges(inv.courier_ch || 0);
    setPfPct(inv.pf_pct || 0);
    setViewMode("modify");
  };

  // Open "Edit Info" inline red card (Image 4)
  const handleOpenEditInfo = (inv: InvoiceRecord) => {
    setEditInfoTarget(inv);
    setEditClientName(inv.party_name || "");
    setEditBillingDate(formatDateDMY(inv.invoice_date));
    setEditOrderNo(inv.order_no || "-");
    setEditOrderDate(formatDateDMY(inv.order_date));
    setShowEditInfo(true);
  };

  // Save Inline Edit Info
  const handleSaveEditInfo = async () => {
    if (!editInfoTarget) return;
    try {
      const matchedParty = parties.find(p => p.name === editClientName || p.id === editClientName);
      const partyId = matchedParty ? matchedParty.id : editInfoTarget.party_id;
      const isoBillingDate = parseDMYtoYMD(editBillingDate);
      const isoOrderDate = parseDMYtoYMD(editOrderDate);

      // Read current dc_ref
      let meta: any = {};
      try {
        const { data: cur } = await supabase.from("invoices").select("dc_ref").eq("id", editInfoTarget.id).single();
        if (cur?.dc_ref && cur.dc_ref.startsWith("{")) meta = JSON.parse(cur.dc_ref);
      } catch (e) {
        meta = {};
      }

      meta.order_no = editOrderNo;
      meta.order_date = isoOrderDate;

      const { error } = await supabase
        .from("invoices")
        .update({
          party_id: partyId,
          invoice_date: isoBillingDate,
          dc_ref: JSON.stringify(meta),
        })
        .eq("id", editInfoTarget.id);

      if (error) throw error;

      setShowEditInfo(false);
      setEditInfoTarget(null);
      swalToast("Invoice info updated");
      loadData();
    } catch (err: any) {
      swalError("Update Failed", err.message);
    }
  };

  // Save New Invoice
  const handleSaveInvoice = async (andPrint: boolean) => {
    if (!formParty) {
      swalWarning("Party Required", "Please select a Client / Party Name.");
      return;
    }

    const matchedParty = parties.find(p => p.name === formParty || p.id === formParty);
    if (!matchedParty) {
      swalWarning("Party Not Found", "Selected party not recognized in database.");
      return;
    }
    if (!isValidPercent(calibDiscountPct) || !isValidPercent(repairDiscountPct) || !isValidPercent(pfPct)) {
      swalWarning("Invalid Percentage", "Discount and P&F percentages must be between 0% and 100%.");
      return;
    }
    const validLineItems = formItems.filter(it => it.gauge_name.trim() !== "");
    if (validLineItems.length === 0) {
      swalWarning("Line Items Required", "Please add at least one calibration or repair item before saving the invoice.");
      return;
    }

    try {
      // Calculate next Bill No and Sys ID
      let maxSysId = 1448;
      let maxBillSeq = 939;

      invoices.forEach(inv => {
        if (inv.sys_id > maxSysId) maxSysId = inv.sys_id;
        const parts = inv.invoice_no.split("/");
        if (parts.length === 2) {
          const num = parseInt(parts[1]);
          if (!isNaN(num) && num > maxBillSeq) maxBillSeq = num;
        }
      });

      const nextSysId = maxSysId + 1;
      const nextBillSeqStr = String(maxBillSeq + 1).padStart(4, "0");
      const nextBillNo = `26-27/${nextBillSeqStr}`;

      const isoDate = parseDMYtoYMD(formBillingDate);
      const isoOrderDate = parseDMYtoYMD(formOrderDate);

      const meta = {
        sys_id: nextSysId,
        order_no: formOrderNo || "-",
        order_date: isoOrderDate,
        billing_firm: formBillingFirm,
        discount_calib_pct: calibDiscountPct,
        discount_repair_pct: repairDiscountPct,
        total_calib: calculations.totCalib,
        total_repair: calculations.totRepair,
        courier_ch: calculations.courier,
        pf_pct: pfPct,
        pf_amount: calculations.pfAmt,
        gst_amount: calculations.gstAmt,
        gross_amount: calculations.grossAmt,
        net_amount: calculations.netAmt,
        items: formItems,
      };

      const newRecord = {
        invoice_no: nextBillNo,
        party_id: matchedParty.id,
        invoice_date: isoDate,
        amount: calculations.taxableTotal,
        gst_amount: calculations.gstAmt,
        total: calculations.netAmt,
        status: "issued",
        dc_ref: JSON.stringify(meta),
      };

      const { data, error } = await supabase.from("invoices").insert(newRecord).select().single();
      if (error) throw error;

      if (data?.id && formItems.length > 0) {
        const { error: iiErr } = await supabase.from("invoice_items").insert(
          formItems.map((it, idx) => ({
            invoice_id: data.id,
            sn: it.sn || idx + 1,
            sys_iw_id: it.sys_iw_id || null,
            gauge_name: it.gauge_name,
            specification: it.specification || null,
            identification: it.identification || null,
            dc_no: it.dc_no || null,
            hsn: it.hsn || "998346",
            qty: Number(it.qty || 1),
            calib_rate: Number(it.calib_rate || 0),
            repair_rate: Number(it.repair_rate || 0),
            amount: Number(it.amount || 0),
          }))
        );
        if (iiErr && !isMissingSchemaError(iiErr)) console.warn("invoice_items insert:", iiErr.message);
      }

      const created: InvoiceRecord = {
        ...data,
        sys_id: nextSysId,
        party_name: matchedParty.name,
        ...meta,
      };

      setInvoices(prev => [created, ...prev]);
      swalSuccess("Invoice Created", `Tax Invoice ${created.invoice_no} saved successfully.`);

      if (andPrint) {
        setSelectedInvoice(created);
        setViewMode("print");
      } else {
        setViewMode("list");
      }
    } catch (err: any) {
      swalError("Save Failed", err.message);
    }
  };

  // Modify Existing Invoice
  const handleUpdateInvoice = async (andPrint: boolean) => {
    if (!selectedInvoice) return;

    try {
      const isoDate = parseDMYtoYMD(formBillingDate);
      const isoOrderDate = parseDMYtoYMD(formOrderDate);

      const matchedParty = parties.find(p => p.name === formParty || p.id === formParty);
      const partyId = matchedParty ? matchedParty.id : selectedInvoice.party_id;

      const meta = {
        sys_id: selectedInvoice.sys_id,
        order_no: formOrderNo || "-",
        order_date: isoOrderDate,
        billing_firm: formBillingFirm,
        discount_calib_pct: calibDiscountPct,
        discount_repair_pct: repairDiscountPct,
        total_calib: calculations.totCalib,
        total_repair: calculations.totRepair,
        courier_ch: calculations.courier,
        pf_pct: pfPct,
        pf_amount: calculations.pfAmt,
        gst_amount: calculations.gstAmt,
        gross_amount: calculations.grossAmt,
        net_amount: calculations.netAmt,
        items: formItems,
      };

      const { error } = await supabase
        .from("invoices")
        .update({
          party_id: partyId,
          invoice_date: isoDate,
          amount: calculations.taxableTotal,
          gst_amount: calculations.gstAmt,
          total: calculations.netAmt,
          dc_ref: JSON.stringify(meta),
        })
        .eq("id", selectedInvoice.id);

      if (error) throw error;

      const { error: delIiErr } = await supabase.from("invoice_items").delete().eq("invoice_id", selectedInvoice.id);
      if (!delIiErr && formItems.length > 0) {
        await supabase.from("invoice_items").insert(
          formItems.map((it, idx) => ({
            invoice_id: selectedInvoice.id,
            sn: it.sn || idx + 1,
            sys_iw_id: it.sys_iw_id || null,
            gauge_name: it.gauge_name,
            specification: it.specification || null,
            identification: it.identification || null,
            dc_no: it.dc_no || null,
            hsn: it.hsn || "998346",
            qty: Number(it.qty || 1),
            calib_rate: Number(it.calib_rate || 0),
            repair_rate: Number(it.repair_rate || 0),
            amount: Number(it.amount || 0),
          }))
        );
      } else if (delIiErr && !isMissingSchemaError(delIiErr)) {
        console.warn("invoice_items update:", delIiErr.message);
      }

      const updated: InvoiceRecord = {
        ...selectedInvoice,
        party_id: partyId,
        party_name: matchedParty ? matchedParty.name : selectedInvoice.party_name,
        invoice_date: isoDate,
        amount: calculations.taxableTotal,
        gst_amount: calculations.gstAmt,
        total: calculations.netAmt,
        ...meta,
      };

      setInvoices(prev => prev.map(inv => (inv.id === updated.id ? updated : inv)));
      swalToast(`Invoice ${updated.invoice_no} updated`);

      if (andPrint) {
        setSelectedInvoice(updated);
        setViewMode("print");
      } else {
        setViewMode("list");
      }
    } catch (err: any) {
      swalError("Update Failed", err.message);
    }
  };

  // Filtered invoices for Data Table
  const filteredInvoices = useMemo(() => {
    const fromIso = filterFrom ? parseDMYtoYMD(filterFrom) : "";
    const toIso = filterTo ? parseDMYtoYMD(filterTo) : "";
    return invoices.filter(inv => {
      const q = searchTerm.toLowerCase();
      const matchSearch =
        String(inv.sys_id).includes(q) ||
        inv.invoice_no.toLowerCase().includes(q) ||
        (inv.party_name && inv.party_name.toLowerCase().includes(q)) ||
        formatDateDMY(inv.invoice_date).includes(q);

      if (!matchSearch) return false;

      if (filterFirm && inv.billing_firm !== filterFirm) {
        return false;
      }
      if (filterParty !== "ALL" && inv.party_name !== filterParty && inv.party_id !== filterParty) {
        return false;
      }
      const invIso = (inv.invoice_date || "").slice(0, 10);
      if (fromIso && fromIso.length === 10 && invIso && invIso < fromIso) return false;
      if (toIso && toIso.length === 10 && invIso && invIso > toIso) return false;

      return true;
    });
  }, [invoices, searchTerm, filterFirm, filterParty, filterFrom, filterTo]);

  const totalPages = Math.ceil(filteredInvoices.length / pageSize) || 1;
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, currentPage, pageSize]);

  // Selected party object for current printed invoice
  const printPartyObj = useMemo(() => {
    if (!selectedInvoice) return null;
    return parties.find(p => p.id === selectedInvoice.party_id);
  }, [selectedInvoice, parties]);

  const inputCls = "w-full bg-white border border-gray-300 rounded-md px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-text-muted">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange mb-3" />
        <p className="text-xs">Loading Billing Master...</p>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 4: PRINT VIEW (Tax Invoice & Delivery Challan Bill)
  // ═════════════════════════════════════════════════════════════════════════════
  if (viewMode === "print" && selectedInvoice) {
    const itemsToPrint = selectedInvoice.items;
    const isIgst = String(printPartyObj?.gst_type || "").toUpperCase() === "IGST";
    const firmObj = firmsList.find(f => f.firm_name === selectedInvoice.billing_firm) || firmsList[0];

    return (
      <div>
        <style>{`
          @media print {
            body {
              background: white !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .print\\:hidden {
              display: none !important;
            }
            #printable-tax-invoice {
              border: none !important;
              box-shadow: none !important;
              padding: 10mm 15mm !important;
              width: 100% !important;
              max-width: 100% !important;
            }
          }
        `}</style>

        {/* Top Controls */}
        <div className="print:hidden p-4 flex items-center justify-between gap-3 border-b border-border bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode("list")}
              className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={13} /> Back to Billing
            </button>
            <button
              onClick={() => window.print()}
              className="bg-[#e85d04] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-[#c74e03] transition-colors inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print / Save PDF
            </button>
          </div>
          <span className="text-xs font-medium text-text-primary">
            Bill No: {selectedInvoice.invoice_no} — {printPartyObj?.name || selectedInvoice.party_name}
          </span>
        </div>

        {/* Printable Sheet */}
        <div className="bg-surface-subtle min-h-screen py-8 flex justify-center">
          <div
            id="printable-tax-invoice"
            className="w-full max-w-[850px] bg-white border border-border shadow-sm p-8 md:p-10 font-sans text-black"
            style={{ minHeight: "1050px" }}
          >
            {/* Header */}
            <div className="border-b-2 border-black pb-4 text-center">
              <h1 className="text-[17px] font-bold tracking-wide text-black">
                {firmObj?.firm_name || selectedInvoice.billing_firm || firmNames[0]}
              </h1>
              <p className="text-[11.5px] text-black mt-0.5">
                {firmObj?.address || "Plot No, A-15/1 Near Ultratech, MIDC Shiroli (P), Tal. Hatkanagale, Dist Kolhapur. 416122. Maharashtra"}
              </p>
              <p className="text-[11.5px] text-black">
                Contact: {firmObj?.contact || firmObj?.phone || "9503601616 / 7262831818"} | Email: {firmObj?.email || "vikramadityametrologycenter@gmail.com"}
                {(firmObj?.gstin || firmObj?.gst_no) ? ` | GSTIN: ${firmObj?.gstin || firmObj?.gst_no}` : ""}
              </p>
              <div className="mt-2 inline-block px-4 py-0.5 border border-black font-bold text-[13px] uppercase">
                {printVariant === "B" ? "DELIVERY CHALLAN & BILL" : "TAX INVOICE"}
              </div>
            </div>

            {/* Invoice Meta Grid */}
            <div className="grid grid-cols-2 gap-4 border-b border-black py-3 text-[12px] leading-relaxed">
              <div>
                <div className="font-semibold text-black">Billed To:</div>
                <div className="font-bold uppercase text-black">{printPartyObj?.name || selectedInvoice.party_name}</div>
                <div>{printPartyObj?.address || "M.I.D.C., Shiroli, Kolhapur"}</div>
                {printPartyObj?.gst_no && <div>GSTIN: <span className="font-mono font-semibold">{printPartyObj.gst_no}</span></div>}
              </div>
              <div className="text-right space-y-0.5">
                <div>Invoice No: <span className="font-bold font-mono">{selectedInvoice.invoice_no}</span></div>
                <div>Invoice Date: <span className="font-medium">{formatDateDMY(selectedInvoice.invoice_date)}</span></div>
                <div>Order No: <span className="font-medium">{selectedInvoice.order_no || "-"}</span></div>
                <div>Order Date: <span className="font-medium">{formatDateDMY(selectedInvoice.order_date)}</span></div>
              </div>
            </div>

            {/* Table */}
            <div className="mt-4">
              <table className="w-full border-collapse border border-black text-[11.5px]">
                <thead>
                  <tr className="border-b border-black font-bold text-center bg-gray-50/50">
                    <th className="border-r border-black py-2 px-2 w-[40px]">S/N</th>
                    <th className="border-r border-black py-2 px-3 text-left">Description of Service</th>
                    <th className="border-r border-black py-2 px-2 text-center w-[90px]">HSN/SAC</th>
                    <th className="border-r border-black py-2 px-2 text-center w-[50px]">Qty</th>
                    <th className="border-r border-black py-2 px-3 text-right w-[90px]">Rate (₹)</th>
                    <th className="py-2 px-3 text-right w-[100px]">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {itemsToPrint.map((item, idx) => (
                    <tr key={item.id || idx} className="border-b border-black align-top">
                      <td className="border-r border-black py-2 px-2 text-center">{idx + 1}</td>
                      <td className="border-r border-black py-2 px-3 text-left">
                        <div className="font-semibold">{item.gauge_name}</div>
                        {item.specification && (
                          <div className="text-[10.5px] text-gray-700">Spec: {item.specification}</div>
                        )}
                        {item.identification && item.identification !== "-" && (
                          <div className="text-[10.5px] text-gray-700">ID: {item.identification}</div>
                        )}
                      </td>
                      <td className="border-r border-black py-2 px-2 text-center font-mono">{item.hsn || "998346"}</td>
                      <td className="border-r border-black py-2 px-2 text-center">{item.qty || 1}</td>
                      <td className="border-r border-black py-2 px-3 text-right font-mono">
                        {((item.calib_rate || 0) + (item.repair_rate || 0)).toFixed(2)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">
                        {(item.amount || (item.qty || 1) * ((item.calib_rate || 0) + (item.repair_rate || 0))).toFixed(2)}
                      </td>
                    </tr>
                  ))}

                  {/* Subtotal */}
                  <tr className="border-b border-black">
                    <td colSpan={5} className="border-r border-black py-1.5 px-3 text-right font-semibold">Taxable Amount</td>
                    <td className="py-1.5 px-3 text-right font-mono font-semibold">{selectedInvoice.amount.toFixed(2)}</td>
                  </tr>

                  {/* GST Breakup (IGST vs CGST+SGST from Party profile) */}
                  {isIgst ? (
                    <tr className="border-b border-black">
                      <td colSpan={5} className="border-r border-black py-1 px-3 text-right text-[11px]">IGST @ 18%</td>
                      <td className="py-1 px-3 text-right font-mono text-[11px]">{selectedInvoice.gst_amount.toFixed(2)}</td>
                    </tr>
                  ) : (
                    <>
                      <tr className="border-b border-black">
                        <td colSpan={5} className="border-r border-black py-1 px-3 text-right text-[11px]">CGST @ 9%</td>
                        <td className="py-1 px-3 text-right font-mono text-[11px]">{(selectedInvoice.gst_amount / 2).toFixed(2)}</td>
                      </tr>
                      <tr className="border-b border-black">
                        <td colSpan={5} className="border-r border-black py-1 px-3 text-right text-[11px]">SGST @ 9%</td>
                        <td className="py-1 px-3 text-right font-mono text-[11px]">{(selectedInvoice.gst_amount / 2).toFixed(2)}</td>
                      </tr>
                    </>
                  )}

                  {/* Net Amount */}
                  <tr className="border-b border-black font-bold bg-gray-50/50">
                    <td colSpan={5} className="border-r border-black py-2 px-3 text-right">Total Payable Amount</td>
                    <td className="py-2 px-3 text-right font-mono text-[12.5px]">₹{selectedInvoice.total.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Bottom Sign-off */}
            <div className="mt-16 flex justify-between items-end text-[12px]">
              <div>
                <p className="font-semibold text-black">Terms &amp; Conditions:</p>
                <p className="text-[11px] text-gray-700">1. Payment due within 30 days of invoice date.</p>
                <p className="text-[11px] text-gray-700">2. Subject to Kolhapur jurisdiction.</p>
              </div>
              <div className="text-center w-[250px]">
                <div className="font-bold text-black text-[12px]">For Vikramaditya Metrology Centre LLP.</div>
                <div className="h-16"></div>
                <div className="border-t border-dashed border-gray-400 pt-1 font-semibold text-black text-[11.5px]">
                  Authorised Signatory
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 2 & 3: NEW INVOICE / MODIFY INVOICE (Images 2, 3 & 5)
  // ═════════════════════════════════════════════════════════════════════════════
  if (viewMode === "new" || viewMode === "modify") {
    const isModify = viewMode === "modify";

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full flex flex-col gap-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-border shadow-sm">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${isModify ? "bg-red-50 text-red-600 border-red-200" : "bg-orange-50 text-[#e85d04] border-orange-200"} flex items-center justify-center border shadow-sm`}>
              <TableIcon size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-text-primary tracking-tight">
                {isModify ? "Modify Invoice" : "New Invoice"}
              </h1>
              {isModify && selectedInvoice && (
                <p className="text-xs text-text-muted mt-0.5">
                  Editing Bill No: <span className="font-mono font-bold text-[#e85d04]">{selectedInvoice.invoice_no}</span>
                </p>
              )}
            </div>
          </div>
          <button
            onClick={() => setViewMode("list")}
            className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5"
          >
            <ArrowLeft size={13} /> Back to Billing Master
          </button>
        </div>

        {/* ── CARD 1: FILTER CARD ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20">
          <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl">
            <span>Filter</span>
          </div>

          <div className="p-5 space-y-4 text-xs">
            {/* Billing Firm */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Billing Firm :</label>
              <div className="md:col-span-3">
                <CustomSelect
                  value={formBillingFirm}
                  onChange={setFormBillingFirm}
                  options={firmNames}
                  placeholder="Select Billing Firm"
                />
              </div>
            </div>

            {/* Billing Date */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Billing Date :</label>
              <div className="md:col-span-3">
                <input
                  type="date"
                  value={parseDMYtoYMD(formBillingDate)}
                  onChange={e => setFormBillingDate(fromIsoDate(e.target.value))}
                  className="w-48 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04]"
                />
              </div>
            </div>

            {/* Party */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Party :</label>
              <div className="md:col-span-3 relative z-30">
                <ComboSelect
                  value={formParty}
                  onChange={(name) => {
                    setFormParty(name);
                    const p = parties.find(x => x.name === name);
                    if (p && p.discount_rate != null) setCalibDiscountPct(Number(p.discount_rate) || 0);
                  }}
                  options={["", ...parties.map(p => p.name)]}
                  placeholder="Select an Option"
                />
              </div>
            </div>

            {/* From, To & Outward No */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">From :</label>
              <div className="md:col-span-3 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={formFromDate}
                  onChange={e => setFormFromDate(e.target.value)}
                  className="w-32 border border-gray-300 rounded px-2.5 py-1 text-xs"
                />
                <span className="font-semibold text-gray-600">To :</span>
                <input
                  type="text"
                  value={formToDate}
                  onChange={e => setFormToDate(e.target.value)}
                  className="w-32 border border-gray-300 rounded px-2.5 py-1 text-xs"
                />
                <span className="font-semibold text-gray-600">Outward No :</span>
                <input
                  type="text"
                  value={formOutwardNo}
                  onChange={e => setFormOutwardNo(e.target.value)}
                  placeholder="e.g. 15909"
                  className="w-28 border border-gray-300 rounded px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={handleFetchOutwardGauges}
                  className="px-4 py-1 bg-[#e85d04] hover:bg-[#c74e03] text-white rounded font-semibold text-xs transition-colors shadow-sm"
                >
                  View
                </button>
              </div>
            </div>

            {/* Order No & Order Date */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Order No :</label>
              <div className="md:col-span-3 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={formOrderNo}
                  onChange={e => setFormOrderNo(e.target.value)}
                  placeholder="PO / Order Ref"
                  className="w-48 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800"
                />
                <span className="font-semibold text-gray-600">Order Date :</span>
                <input
                  type="text"
                  value={formOrderDate}
                  onChange={e => setFormOrderDate(e.target.value)}
                  className="w-36 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800"
                  placeholder="DD-MM-YYYY"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── CARD 2: NEW / MODIFY INVOICE ITEMS ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className={`${isModify ? "bg-[#d9534f]" : "bg-[#e85d04]"} text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between`}>
            <span>{isModify ? "Modify Invoice" : "New Invoice"}</span>
          </div>

          <div className="p-4 overflow-x-auto">
            {/* Upper Summary Bar (Images 2 & 5) */}
            <div className="bg-[#c74e03] text-white text-xs font-semibold px-3 py-2 flex items-center justify-between border-b border-gray-700">
              <div className="grid grid-cols-10 gap-2 w-full text-center text-[11px]">
                <span className="col-span-1">SN</span>
                <span className="col-span-1">SYS IW ID</span>
                <span className="col-span-2 text-left">GUAGE NAME</span>
                <span className="col-span-2 text-left">SPECIFICATION</span>
                <span className="col-span-1">IDENTIFICATION</span>
                <span className="col-span-1">HSN</span>
                <span className="col-span-1">CALIBRATION</span>
                <span className="col-span-1">{isModify ? "REPAIR" : "REPAIR/NEW"}</span>
              </div>
            </div>

            {/* Lower Editable Items Table */}
            <table className="w-full text-left border-collapse text-xs mt-1">
              <thead>
                <tr className="bg-[#c74e03] text-white text-[11px]">
                  <th className="py-2 px-2 border border-border text-center w-10">SN</th>
                  <th className="py-2 px-2 border border-border text-center w-14">S.ID</th>
                  <th className="py-2 px-3 border border-border w-44">GUAGE NAME</th>
                  <th className="py-2 px-3 border border-border w-40">SPECIFICATION</th>
                  <th className="py-2 px-2 border border-border w-28">IDENTIFICATION</th>
                  <th className="py-2 px-2 border border-border w-24">DC NO.</th>
                  <th className="py-2 px-2 border border-border w-24">HSN</th>
                  <th className="py-2 px-2 border border-border text-center w-14">QTY</th>
                  <th className="py-2 px-2 border border-border text-right w-24">CALIBRATION</th>
                  <th className="py-2 px-2 border border-border text-right w-24">REPAIR</th>
                  <th className="py-2 px-2 border border-border text-right w-24">AMOUNT</th>
                  <th className="py-2 px-2 border border-border text-center w-20">
                    <button
                      type="button"
                      onClick={() => handleAddRow()}
                      className="px-2 py-0.5 bg-white text-gray-800 rounded font-semibold text-[11px] border border-gray-300 hover:bg-gray-100"
                    >
                      Add
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {formItems.map((row, idx) => (
                  <tr key={row.id || idx} className="border-b border-gray-200 hover:bg-gray-50">
                    <td className="py-1.5 px-2 border border-gray-200 text-center font-medium">{idx + 1}</td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.sys_iw_id}
                        onChange={e => handleItemRowChange(idx, "sys_iw_id", e.target.value)}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-center"
                        placeholder="ID"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.gauge_name}
                        onChange={e => handleItemRowChange(idx, "gauge_name", e.target.value)}
                        className="w-full border border-gray-300 rounded px-2 py-1 text-xs font-medium"
                        placeholder="Gauge name"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.specification}
                        onChange={e => handleItemRowChange(idx, "specification", e.target.value)}
                        className="w-full border border-gray-300 rounded px-2 py-1 text-xs"
                        placeholder="0 TO 0.8 0"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.identification}
                        onChange={e => handleItemRowChange(idx, "identification", e.target.value)}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-center"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.dc_no}
                        onChange={e => handleItemRowChange(idx, "dc_no", e.target.value)}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-center"
                        placeholder="DC No."
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="text"
                        value={row.hsn}
                        onChange={e => handleItemRowChange(idx, "hsn", e.target.value)}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-center font-mono"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="number"
                        value={row.qty}
                        onChange={e => handleItemRowChange(idx, "qty", Number(e.target.value))}
                        className="w-full border border-gray-300 rounded px-1 py-1 text-xs text-center"
                        min={1}
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="number"
                        value={row.calib_rate}
                        onChange={e => handleItemRowChange(idx, "calib_rate", Number(e.target.value))}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200">
                      <input
                        type="number"
                        value={row.repair_rate}
                        onChange={e => handleItemRowChange(idx, "repair_rate", Number(e.target.value))}
                        className="w-full border border-gray-300 rounded px-1.5 py-1 text-xs text-right font-mono"
                      />
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200 text-right font-mono font-semibold">
                      {row.amount.toFixed(2)}
                    </td>
                    <td className="py-1.5 px-2 border border-gray-200 text-center">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(idx)}
                          title="Remove row"
                          className="w-5 h-5 bg-gray-100 hover:bg-red-50 text-gray-700 hover:text-red-600 rounded border border-gray-300 flex items-center justify-center text-[10px] font-bold"
                        >
                          x
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddRow(idx)}
                          title="Add row below"
                          className="w-5 h-5 bg-gray-100 hover:bg-orange-50 text-gray-700 hover:text-[#e85d04] rounded border border-gray-300 flex items-center justify-center text-[10px] font-bold"
                        >
                          +
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Financial Calculations Box (Images 2, 3 & 5) */}
            <div className="mt-6 max-w-sm space-y-2 text-xs">
              {/* Total Calibration */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">Total Calibration</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.totCalib}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono text-gray-700"
                />
              </div>

              {/* Calibration Discount % */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">Calibration Discount %</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={calibDiscountPct}
                    onChange={e => setCalibDiscountPct(Number(e.target.value))}
                    className="w-16 border border-gray-300 rounded px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    readOnly
                    value={calculations.calibDiscount.toFixed(2)}
                    className="flex-1 bg-gray-100 border border-gray-300 rounded px-2 py-1 text-xs text-right font-mono"
                  />
                </div>
              </div>

              {/* Total Repairing */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">Total Repairing</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.totRepair}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono text-gray-700"
                />
              </div>

              {/* Repairing Discount % */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">Repairing Discount %</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={repairDiscountPct}
                    onChange={e => setRepairDiscountPct(Number(e.target.value))}
                    className="w-16 border border-gray-300 rounded px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    readOnly
                    value={calculations.repairDiscount.toFixed(2)}
                    className="flex-1 bg-gray-100 border border-gray-300 rounded px-2 py-1 text-xs text-right font-mono"
                  />
                </div>
              </div>

              {/* Total Amount */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600 font-semibold">Total Amount</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.taxableTotal.toFixed(2)}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono font-bold text-gray-800"
                />
              </div>

              {/* Courier CH. */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">Courier CH.</span>
                <input
                  type="number"
                  value={courierCharges}
                  onChange={e => setCourierCharges(Number(e.target.value))}
                  className="border border-gray-300 rounded px-2.5 py-1 text-xs font-mono"
                />
              </div>

              {/* P&F CH % */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">P&amp;F CH %</span>
                <input
                  type="number"
                  value={pfPct}
                  onChange={e => setPfPct(Number(e.target.value))}
                  className="border border-gray-300 rounded px-2.5 py-1 text-xs font-mono"
                />
              </div>

              {/* P&F Amount Rs. */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600">P&amp;F Amount Rs.</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.pfAmt.toFixed(2)}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono text-gray-700"
                />
              </div>

              {/* GST Amount */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600 font-semibold">GST Amount (18%)</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.gstAmt.toFixed(2)}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono font-bold text-gray-800"
                />
              </div>

              {/* Gross Amount */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-600 font-semibold">Gross Amount</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.grossAmt.toFixed(2)}
                  className="bg-gray-100 border border-gray-300 rounded px-2.5 py-1 font-mono font-bold text-gray-800"
                />
              </div>

              {/* Net Amount */}
              <div className="grid grid-cols-2 items-center gap-2">
                <span className="text-gray-900 font-bold">Net Amount</span>
                <input
                  type="text"
                  readOnly
                  value={calculations.netAmt.toFixed(2)}
                  className="bg-orange-50 border border-orange-300 rounded px-2.5 py-1 font-mono font-bold text-[#c74e03]"
                />
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="mt-8 pt-4 border-t border-gray-200 flex items-center gap-3">
              {isModify ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleUpdateInvoice(true)}
                    className="px-5 py-2 bg-[#d9534f] hover:bg-red-700 text-white rounded font-semibold text-xs transition-colors shadow-sm"
                  >
                    Modify &amp; Print
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateInvoice(false)}
                    className="px-4 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white rounded font-semibold text-xs transition-colors shadow-sm"
                  >
                    Save Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className="px-4 py-2 bg-gray-500 hover:bg-gray-600 text-white rounded font-semibold text-xs transition-colors shadow-sm"
                  >
                    Cancle
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleSaveInvoice(true)}
                    className="px-5 py-2 bg-[#e85d04] hover:bg-[#c74e03] text-white rounded font-semibold text-xs transition-colors shadow-sm"
                  >
                    Save &amp; Print
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveInvoice(false)}
                    className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded font-semibold text-xs transition-colors"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className="px-4 py-2 border border-gray-300 hover:bg-gray-50 text-gray-700 rounded font-semibold text-xs transition-colors"
                  >
                    Close
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </motion.div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 1: BILLING MASTER MAIN PAGE (Images 1 & 4)
  // ═════════════════════════════════════════════════════════════════════════════
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* Page Header matching Image 1: TABLES / Billing Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Billing Master</h1>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* [New] Button (Green button #e85d04) */}
      <div>
        <button
          onClick={handleOpenNewInvoice}
          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded transition-colors shadow-sm inline-flex items-center gap-1.5"
        >
          New
        </button>
      </div>

      {/* ── INLINE "EDIT INVOICE DATA" CARD (Image 4) ── */}
      {showEditInfo && editInfoTarget && (
        <div className="bg-white rounded-xl border border-red-300 shadow-sm overflow-hidden relative z-30 animate-fadeIn">
          <div className="bg-[#d9534f] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
            <span>Edit Invoice Data</span>
            <button
              onClick={() => setShowEditInfo(false)}
              className="text-white hover:text-white/80 text-xs font-semibold"
            >
              ✕
            </button>
          </div>

          <div className="p-5 space-y-4 text-xs">
            {/* Client Name */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Client Name:</label>
              <div className="md:col-span-3 relative z-40">
                <ComboSelect
                  value={editClientName}
                  onChange={setEditClientName}
                  options={["", ...parties.map(p => p.name)]}
                  placeholder="Select an Option"
                />
              </div>
            </div>

            {/* Billing Date */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Billing Date:</label>
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={editBillingDate}
                  onChange={e => setEditBillingDate(e.target.value)}
                  className="w-48 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 focus:outline-none focus:border-[#d9534f]"
                  placeholder="DD-MM-YYYY"
                />
              </div>
            </div>

            {/* Order No & Order Date */}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
              <label className="text-gray-700 font-semibold md:col-span-1">Order No:</label>
              <div className="md:col-span-3 flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={editOrderNo}
                  onChange={e => setEditOrderNo(e.target.value)}
                  className="w-48 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800"
                />
                <span className="font-semibold text-gray-600">Order Date:</span>
                <input
                  type="text"
                  value={editOrderDate}
                  onChange={e => setEditOrderDate(e.target.value)}
                  className="w-36 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800"
                  placeholder="DD-MM-YYYY"
                />
              </div>
            </div>

            {/* Action buttons */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveEditInfo}
                className="px-5 py-1.5 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition-colors"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setShowEditInfo(false)}
                className="px-5 py-1.5 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CARD 1: DATA TABLE ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden relative z-10">
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
          <span>Data Table</span>
        </div>

        {/* Controls Bar */}
        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">show</span>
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

          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Search:</span>
            <input
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
              placeholder="Search bills, client..."
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="py-2.5 px-4 border border-border w-24">SYS ID</th>
                <th className="py-2.5 px-4 border border-border w-36">BILL NO</th>
                <th className="py-2.5 px-4 border border-border w-32 text-center">DATE</th>
                <th className="py-2.5 px-4 border border-border">PARTY NAME</th>
                <th className="py-2.5 px-4 border border-border text-center w-64">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedInvoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-text-muted">
                    No billing records found.
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-surface-subtle transition-colors text-[11.5px]">
                    <td className="py-2.5 px-4 font-mono font-bold text-gray-800 border-r border-border">
                      {inv.sys_id}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-[#e85d04] border-r border-border">
                      {inv.invoice_no}
                    </td>
                    <td className="py-2.5 px-4 text-center text-text-secondary border-r border-border">
                      {formatDateDMY(inv.invoice_date)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-text-primary border-r border-border uppercase">
                      {inv.party_name}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        {/* Print */}
                        <button
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setPrintVariant("A");
                            setViewMode("print");
                          }}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Print
                        </button>

                        {/* Print B */}
                        <button
                          onClick={() => {
                            setSelectedInvoice(inv);
                            setPrintVariant("B");
                            setViewMode("print");
                          }}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Print B
                        </button>

                        {/* Modify */}
                        <button
                          onClick={() => handleOpenModifyInvoice(inv)}
                          className="bg-[#d9534f] hover:bg-red-700 text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Modify
                        </button>

                        {/* Edit Info */}
                        <button
                          onClick={() => handleOpenEditInfo(inv)}
                          className="bg-[#d9534f] hover:bg-red-700 text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Edit Info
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
            {filteredInvoices.length === 0
              ? 0
              : (currentPage - 1) * pageSize + 1}{" "}
            to {Math.min(currentPage * pageSize, filteredInvoices.length)} of{" "}
            {filteredInvoices.length.toLocaleString()} entries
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
                className={`px-3 py-1 border rounded transition-colors ${
                  currentPage === pg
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

      {/* ── CARD 2: BOTTOM FILTER CARD (Image 1) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20">
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl">
          <span>Filter</span>
        </div>

        <div className="p-5 space-y-4 text-xs max-w-xl">
          {/* Billing Firm */}
          <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
            <label className="text-gray-700 font-semibold md:col-span-1">Billing Firm :</label>
            <div className="md:col-span-3">
              <CustomSelect
                value={filterFirm}
                onChange={v => { setFilterFirm(v); setCurrentPage(1); }}
                options={["", ...firmNames]}
                placeholder="Select Billing Firm"
              />
            </div>
          </div>

          {/* Party */}
          <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
            <label className="text-gray-700 font-semibold md:col-span-1">Party</label>
            <div className="md:col-span-3">
              <CustomSelect
                value={filterParty}
                onChange={v => {
                  setFilterParty(v);
                  setCurrentPage(1);
                }}
                options={["ALL", ...parties.map(p => p.name)]}
                placeholder="Select Party"
                searchable
              />
            </div>
          </div>

          {/* From & To */}
          <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2">
            <label className="text-gray-700 font-semibold md:col-span-1">From</label>
            <div className="md:col-span-3 flex items-center gap-3">
              <input
                type="date"
                value={parseDMYtoYMD(filterFrom)}
                onChange={e => setFilterFrom(fromIsoDate(e.target.value))}
                className="w-40 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04]"
              />
              <span className="font-semibold text-gray-600">To :</span>
              <input
                type="date"
                value={parseDMYtoYMD(filterTo)}
                onChange={e => setFilterTo(fromIsoDate(e.target.value))}
                className="w-40 border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04]"
              />
            </div>
          </div>

          {/* Submit */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setCurrentPage(1)}
              className="px-4 py-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white rounded font-semibold text-xs transition-colors shadow-sm"
            >
              Submit
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
