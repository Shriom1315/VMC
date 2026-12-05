import React, { useState, useEffect, useMemo } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  Printer,
  ArrowLeft,
  RefreshCw,
  Plus,
  Search,
  ExternalLink,
} from "lucide-react";
import { supabase, isMissingSchemaError } from "../../lib/supabase";
import { swalConfirmDelete, swalError, swalToast, swalWarning } from "../../lib/sweetAlert";
import ComboSelect from "../../components/ComboSelect";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";

interface Party {
  id: string;
  name: string;
  address?: string;
  contact?: string;
  email?: string;
}

interface InwardBill {
  id: string;
  inward_no: string;
  party_id: string;
  client_dc_no?: string;
  client_dc_date?: string;
}

interface InwardItem {
  id: string;
  inward_bill_id: string;
  lab_id: string;
  gauge_name: string;
  identification_no?: string;
  manu_sr_no?: string;
  process?: string;
  calib_under?: string;
  specification?: string;
  size?: string;
  unit?: string;
  upper_tolerance?: string;
  lower_tolerance?: string;
  inward_bills?: InwardBill;
}

interface DispatchRecord {
  id: string;
  job_id?: string;
  party_id: string;
  dc_no: string;
  dispatch_date: string;
  courier: string;
  instruments?: string;
  tracking_no?: string;
  status?: string;
  created_at?: string;
  party_name?: string;
}

const OUTWARD_COLS: ColumnDef[] = [
  { key: "dcNo",         label: "OUTWARD ID" },
  { key: "partyName",    label: "PARTY NAME" },
  { key: "dispatchDate", label: "OUTWARD DT" },
  { key: "courier",      label: "TRANSPORT BY" },
];

// Format date to DD-MM-YYYY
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

// Format Date object to DD-MM-YYYY
function getTodayDMY(): string {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

// Convert DD-MM-YYYY to YYYY-MM-DD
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

export default function DispatchPage() {
  const [viewMode, setViewMode] = useState<"list" | "detail" | "print">("list");
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Core Data
  const [parties, setParties] = useState<Party[]>([]);
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [dispatchItemsMap, setDispatchItemsMap] = useState<Record<string, string[]>>({});
  const [inwardItems, setInwardItems] = useState<InwardItem[]>([]);
  const [firstJobId, setFirstJobId] = useState<string | null>(null);

  // Selection
  const [currentDispatch, setCurrentDispatch] = useState<DispatchRecord | null>(null);

  // List View State
  const [searchTerm, setSearchTerm] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState<string[]>(OUTWARD_COLS.map(c => c.key));

  // Form State for "Create Chalan"
  const [formClient, setFormClient] = useState("");
  const [formDate, setFormDate] = useState(getTodayDMY());
  const [formTransport, setFormTransport] = useState("");
  const [creating, setCreating] = useState(false);

  // Detail View State
  const [detailSearchOutward, setDetailSearchOutward] = useState("");
  const [detailPageSize, setDetailPageSize] = useState(10);
  const [detailSearchInward, setDetailSearchInward] = useState("");
  const [showAllInward, setShowAllInward] = useState(false);

  // Fetch master & dispatch data
  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // 1. Parties
      const { data: partyData } = await supabase.from("parties").select("id, name, address, contact, email").order("name");
      const pList: Party[] = partyData || [];
      setParties(pList);

      const partyMap: Record<string, string> = {};
      pList.forEach(p => { partyMap[p.id] = p.name; });

      // 2. Dispatches
      const { data: dispData, error: dispErr } = await supabase
        .from("dispatches")
        .select("*")
        .order("created_at", { ascending: false });

      if (dispErr) throw dispErr;

      const mappedDispatches: DispatchRecord[] = (dispData || []).map((d: any) => ({
        ...d,
        party_name: partyMap[d.party_id] || d.party_id || "Unknown Client"
      }));

      // Sort by DC NO descending (numeric or string)
      mappedDispatches.sort((a, b) => {
        const numA = parseInt(a.dc_no) || 0;
        const numB = parseInt(b.dc_no) || 0;
        return numB - numA;
      });

      setDispatches(mappedDispatches);

      // 3. Inward items with bills
      const { data: itemData, error: itemErr } = await supabase
        .from("inward_items")
        .select("*, inward_bills(*)")
        .order("created_at", { ascending: false });

      if (itemErr) throw itemErr;
      setInwardItems(itemData || []);

      // 4. Normalized dispatch_items (if migrated) + calib_jobs fallback for legacy FK
      const [diRes, jobRes] = await Promise.all([
        supabase.from("dispatch_items").select("dispatch_id, inward_item_id"),
        supabase.from("calib_jobs").select("id").limit(1),
      ]);
      if (!diRes.error && diRes.data) {
        const diMap: Record<string, string[]> = {};
        (diRes.data as any[]).forEach(r => {
          if (!r.dispatch_id || !r.inward_item_id) return;
          if (!diMap[r.dispatch_id]) diMap[r.dispatch_id] = [];
          diMap[r.dispatch_id].push(r.inward_item_id);
        });
        setDispatchItemsMap(diMap);
      } else if (diRes.error && !isMissingSchemaError(diRes.error)) {
        console.warn("dispatch_items load warning:", diRes.error.message);
      }
      if (jobRes.data && jobRes.data[0]) {
        setFirstJobId(jobRes.data[0].id);
      } else {
        setFirstJobId(null);
      }
    } catch (err: any) {
      console.error("Error loading outward data:", err);
      setErrorMsg(err.message || "Failed to load Outward Challans");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update current dispatch if dispatches list changed
  useEffect(() => {
    if (currentDispatch) {
      const updated = dispatches.find(d => d.id === currentDispatch.id);
      if (updated) setCurrentDispatch(updated);
    }
  }, [dispatches]);

  // Handle Create Outward Challan
  const handleCreateChalan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClient) {
      swalWarning("Client Required", "Please select a Client Name before creating an outward challan.");
      return;
    }
    if (!formDate) {
      swalWarning("Outward Date Required", "Please enter a valid Outward Date.");
      return;
    }

    const matchedParty = parties.find(p => p.name === formClient || p.id === formClient);
    const partyId = matchedParty ? matchedParty.id : formClient;

    setCreating(true);
    setErrorMsg(null);
    try {
      // Determine next Outward ID (highest numeric dc_no + 1, min 15910)
      let maxId = 15909;
      dispatches.forEach(d => {
        const n = parseInt(d.dc_no);
        if (!isNaN(n) && n > maxId) {
          maxId = n;
        }
      });
      const nextDcNo = String(maxId + 1);
      const isoDate = parseDMYtoYMD(formDate);

      const newRecord: Record<string, any> = {
        dc_no: nextDcNo,
        party_id: partyId,
        dispatch_date: isoDate,
        courier: formTransport || "-",
        instruments: "",
        tracking_no: JSON.stringify({ item_ids: [] }),
        status: "dispatched"
      };
      if (firstJobId) {
        newRecord.job_id = firstJobId;
      }

      const { data, error } = await supabase.from("dispatches").insert(newRecord).select().single();
      if (error) throw error;

      const fullRecord: DispatchRecord = {
        ...data,
        party_name: matchedParty ? matchedParty.name : "Unknown Client"
      };

      setDispatches(prev => [fullRecord, ...prev]);
      setCurrentDispatch(fullRecord);
      setViewMode("detail"); // Open detail view immediately
      setFormTransport("");
    } catch (err: any) {
      console.error("Error creating outward challan:", err);
      setErrorMsg("Failed to create challan: " + err.message);
    } finally {
      setCreating(false);
    }
  };

  // Helper to extract item IDs attached to current dispatch (normalized dispatch_items first, tracking_no JSON fallback)
  const currentItemIds = useMemo<string[]>(() => {
    if (!currentDispatch) return [];
    const normalized = dispatchItemsMap[currentDispatch.id];
    if (Array.isArray(normalized) && normalized.length > 0) return normalized;
    if (!currentDispatch.tracking_no) return [];
    try {
      const parsed = JSON.parse(currentDispatch.tracking_no);
      if (Array.isArray(parsed.item_ids)) return parsed.item_ids;
    } catch {
      // ignore non-JSON tracking strings
    }
    return [];
  }, [currentDispatch, dispatchItemsMap]);

  // Outward items attached to current challan
  const outwardItemsForChalan = useMemo<InwardItem[]>(() => {
    if (!currentItemIds.length) return [];
    const idSet = new Set(currentItemIds);
    return inwardItems.filter(item => idSet.has(item.id));
  }, [currentItemIds, inwardItems]);

  // Available Inward items for current client
  const inwardItemsForClient = useMemo<InwardItem[]>(() => {
    if (!currentDispatch) return [];
    const attachedSet = new Set(currentItemIds);
    return inwardItems.filter(item => {
      // Must not already be attached to this challan
      if (attachedSet.has(item.id)) return false;
      // Filter by party unless showAllInward is toggled
      if (!showAllInward && item.inward_bills?.party_id !== currentDispatch.party_id) {
        return false;
      }
      return true;
    });
  }, [currentDispatch, currentItemIds, inwardItems, showAllInward]);

  // Add an item to current challan
  const handleAddItem = async (itemId: string) => {
    if (!currentDispatch) return;
    const newIds = Array.from(new Set([...currentItemIds, itemId]));
    const itemToAdd = inwardItems.find(i => i.id === itemId);
    const names = [currentDispatch.instruments, itemToAdd?.gauge_name].filter(Boolean).join(", ");

    try {
      const { error: diErr } = await supabase
        .from("dispatch_items")
        .upsert({
          dispatch_id: currentDispatch.id,
          inward_item_id: itemId,
        }, { onConflict: "dispatch_id,inward_item_id" });
      if (diErr && !isMissingSchemaError(diErr)) {
        throw diErr;
      }

      const newTracking = JSON.stringify({ item_ids: newIds });
      const { error } = await supabase
        .from("dispatches")
        .update({
          tracking_no: newTracking,
          instruments: names.slice(0, 250)
        })
        .eq("id", currentDispatch.id);

      if (error) throw error;

      const updated = {
        ...currentDispatch,
        tracking_no: newTracking,
        instruments: names
      };
      setDispatchItemsMap(prev => ({ ...prev, [currentDispatch.id]: newIds }));
      setCurrentDispatch(updated);
      setDispatches(prev => prev.map(d => (d.id === updated.id ? updated : d)));
      swalToast("Item added to outward challan");
    } catch (err: any) {
      swalError("Add Item Failed", err.message);
    }
  };

  // Remove an item from current challan
  const handleRemoveItem = async (itemId: string) => {
    if (!currentDispatch) return;
    const newIds = currentItemIds.filter(id => id !== itemId);
    try {
      const { error: diErr } = await supabase
        .from("dispatch_items")
        .delete()
        .eq("dispatch_id", currentDispatch.id)
        .eq("inward_item_id", itemId);
      if (diErr && !isMissingSchemaError(diErr)) {
        throw diErr;
      }

      const newTracking = JSON.stringify({ item_ids: newIds });
      const { error } = await supabase
        .from("dispatches")
        .update({ tracking_no: newTracking })
        .eq("id", currentDispatch.id);

      if (error) throw error;

      const updated = {
        ...currentDispatch,
        tracking_no: newTracking
      };
      setDispatchItemsMap(prev => ({ ...prev, [currentDispatch.id]: newIds }));
      setCurrentDispatch(updated);
      setDispatches(prev => prev.map(d => (d.id === updated.id ? updated : d)));
      swalToast("Item removed from outward challan", "info");
    } catch (err: any) {
      swalError("Remove Item Failed", err.message);
    }
  };

  const handleDeleteDispatch = async (disp: DispatchRecord) => {
    if (!(await swalConfirmDelete(`Outward Challan #${disp.dc_no}`))) return;
    try {
      const { error: diErr } = await supabase.from("dispatch_items").delete().eq("dispatch_id", disp.id);
      if (diErr && !isMissingSchemaError(diErr)) throw diErr;
      const { error } = await supabase.from("dispatches").delete().eq("id", disp.id);
      if (error) throw error;
      setDispatches(prev => prev.filter(d => d.id !== disp.id));
      swalToast(`Outward Challan #${disp.dc_no} deleted`, "info");
    } catch (err: any) {
      swalError("Delete Failed", err.message);
    }
  };

  // Filtered dispatches for List View
  const filteredDispatches = useMemo(() => {
    return dispatches.filter(d => {
      const q = searchTerm.toLowerCase();
      return (
        d.dc_no.toLowerCase().includes(q) ||
        (d.party_name && d.party_name.toLowerCase().includes(q)) ||
        d.courier.toLowerCase().includes(q) ||
        formatDateDMY(d.dispatch_date).includes(q)
      );
    });
  }, [dispatches, searchTerm]);

  // Export Data formatted for ExportToolbar
  const exportData = useMemo(() => {
    return filteredDispatches.map(d => ({
      dcNo: d.dc_no,
      partyName: d.party_name || "",
      dispatchDate: formatDateDMY(d.dispatch_date),
      courier: d.courier || "",
    }));
  }, [filteredDispatches]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredDispatches.length / pageSize) || 1;
  const paginatedDispatches = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDispatches.slice(start, start + pageSize);
  }, [filteredDispatches, currentPage, pageSize]);

  // Selected party object for current dispatch
  const currentPartyObj = useMemo(() => {
    if (!currentDispatch) return null;
    return parties.find(p => p.id === currentDispatch.party_id);
  }, [currentDispatch, parties]);

  const inputCls = "w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-text-muted">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange mb-3" />
        <p className="text-xs">Loading Outward Challans...</p>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 3: PRINT VIEW (Styled matching InwardChallan print layout)
  // ═════════════════════════════════════════════════════════════════════════════
  if (viewMode === "print" && currentDispatch) {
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
            #printable-outward-chalan {
              border: none !important;
              box-shadow: none !important;
              padding: 10mm 15mm !important;
              width: 100% !important;
              max-width: 100% !important;
            }
          }
        `}</style>

        {/* Top Control Bar matching Inward Page lines 603-617 */}
        <div className="print:hidden p-4 flex items-center justify-between gap-3 border-b border-border bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode("detail")}
              className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={13} /> Back to Outward
            </button>
            <button
              onClick={() => window.print()}
              className="bg-[#e85d04] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-[#c74e03] transition-colors inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print / Save PDF
            </button>
          </div>
          <span className="text-xs font-medium text-text-primary">
            Outward Challan #{currentDispatch.dc_no} — {currentPartyObj?.name || currentDispatch.party_name}
          </span>
        </div>

        {/* Printable Sheet */}
        <div className="bg-surface-subtle min-h-screen py-8 flex justify-center">
          <div
            id="printable-outward-chalan"
            className="w-full max-w-[850px] bg-white border border-border shadow-sm p-8 md:p-10 font-sans text-black"
            style={{ minHeight: "1050px" }}
          >
            {/* Top Header */}
            <div className="flex justify-between items-start pb-6">
              {/* Left: Company Details */}
              <div className="text-[12.5px] leading-relaxed max-w-[480px]">
                <h1 className="text-[15px] font-bold tracking-wide text-black mb-1">
                  VIKRAMADITYA METROLOGY CENTRE LLP.
                </h1>
                <p className="text-black">Plot No, A-15/1 Near Ultratech, MIDC Shiroli (P),</p>
                <p className="text-black">Tal. Hatkanagale, Dist Kolhapur. 416122. Maharashtra</p>
                <p className="text-black">Contact: 9503601616/7262831818</p>
                <p className="text-black">Email: vikramadityametrologycenter@gmail.com</p>
              </div>

              {/* Right: Outward Title and Number */}
              <div className="text-right">
                <h2 className="text-[16px] font-bold tracking-wider text-black">OUTWARD CHALAN</h2>
                <div className="text-[28px] font-bold text-black leading-tight mt-1">
                  {currentDispatch.dc_no}
                </div>
              </div>
            </div>

            {/* Deliver To */}
            <div className="mt-4 text-[12.5px] leading-relaxed">
              <div className="font-semibold text-black">Deliver To,</div>
              <div className="font-bold text-black uppercase mt-0.5">
                {currentPartyObj?.name || currentDispatch.party_name}
              </div>
              <div className="text-black">-</div>
              <div className="text-black">{currentPartyObj?.address || "Plot No.F75 M.I.D.C. SHIROLI"}</div>
              <div className="text-black">-</div>
            </div>

            {/* 4-Cell Outward Summary Table */}
            <div className="mt-4">
              <table className="w-full border-collapse border border-black text-center text-[12px]">
                <thead>
                  <tr className="border-b border-black font-semibold bg-gray-50/50">
                    <th className="border-r border-black py-1.5 px-3 font-semibold">Outward No</th>
                    <th className="border-r border-black py-1.5 px-3 font-semibold">Outward Date</th>
                    <th className="border-r border-black py-1.5 px-3 font-semibold">Transport By</th>
                    <th className="py-1.5 px-3 font-semibold">Guage Qty</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="font-normal">
                    <td className="border-r border-black py-1.5 px-3 font-bold">{currentDispatch.dc_no}</td>
                    <td className="border-r border-black py-1.5 px-3">{formatDateDMY(currentDispatch.dispatch_date)}</td>
                    <td className="border-r border-black py-1.5 px-3 uppercase">{currentDispatch.courier || "-"}</td>
                    <td className="py-1.5 px-3 font-bold">{outwardItemsForChalan.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Items Table */}
            <div className="mt-4">
              <table className="w-full border-collapse border border-black text-[11.5px]">
                <thead>
                  <tr className="border-b border-black font-bold text-center bg-gray-50/50">
                    <th className="border-r border-black py-2 px-2 w-[45px]">S/R</th>
                    <th className="border-r border-black py-2 px-3 text-left w-[210px]">Guage Name</th>
                    <th className="border-r border-black py-2 px-2 text-center w-[120px]">Indentification No.</th>
                    <th className="border-r border-black py-2 px-2 text-center w-[90px]">LAB ID</th>
                    <th className="border-r border-black py-2 px-2 text-center w-[130px]">DC No./DC Date</th>
                    <th className="border-r border-black py-2 px-3 text-left">Specification</th>
                    <th className="py-2 px-2 text-center w-[45px]">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {outwardItemsForChalan.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="border-b border-black py-6 text-center text-gray-400 italic">
                        No gauges added to this challan yet.
                      </td>
                    </tr>
                  ) : (
                    outwardItemsForChalan.map((item, idx) => {
                      const bill = item.inward_bills;
                      const dcInfo = bill?.client_dc_no
                        ? `${bill.client_dc_no}${bill.client_dc_date ? `, ${formatDateDMY(bill.client_dc_date)}` : ""}`
                        : "-";

                      return (
                        <tr key={item.id} className="border-b border-black align-top">
                          <td className="border-r border-black py-2 px-2 text-center">{idx + 1}</td>
                          <td className="border-r border-black py-2 px-3 text-left font-medium">{item.gauge_name}</td>
                          <td className="border-r border-black py-2 px-2 text-center">{item.identification_no || "-"}</td>
                          <td className="border-r border-black py-2 px-2 text-center font-mono">{item.lab_id}</td>
                          <td className="border-r border-black py-2 px-2 text-center leading-tight">{dcInfo}</td>
                          <td className="border-r border-black py-2 px-3 text-left leading-tight">
                            {item.specification ||
                              (item.size ? `Range ${item.size} ${item.unit || "mm"}` : "-")}
                          </td>
                          <td className="py-2 px-2 text-center font-medium">1</td>
                        </tr>
                      );
                    })
                  )}
                  {/* Total Qty Row */}
                  <tr className="border-b border-black font-bold">
                    <td colSpan={6} className="border-r border-black py-2 px-4 text-right">
                      Total Qty
                    </td>
                    <td className="py-2 px-2 text-center">{outwardItemsForChalan.length}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Bottom Sign-off Section */}
            <div className="mt-16 flex justify-between items-start text-[12px] pt-4">
              <div className="space-y-6 w-[280px]">
                <div>
                  <span className="font-semibold text-black">Receiver Name: </span>
                  <span className="inline-block border-b border-black w-40"></span>
                </div>
                <div>
                  <span className="font-semibold text-black">Contact Num: </span>
                  <span className="inline-block border-b border-black w-40"></span>
                </div>
                <div>
                  <span className="font-semibold text-black">Signatory: </span>
                  <span className="inline-block border-b border-black w-44"></span>
                </div>
              </div>

              <div className="text-center w-[260px] flex flex-col justify-between h-[120px]">
                <div className="font-bold text-black text-[12.5px]">
                  For Vikramaditya Metrology Centre
                </div>
                <div className="border-t border-dashed border-gray-400 pt-1 font-semibold text-black text-[12px]">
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
  // VIEW 2: OPEN VIEW (Items Management, styled exactly like Inward Items view)
  // ═════════════════════════════════════════════════════════════════════════════
  if (viewMode === "detail" && currentDispatch) {
    const filteredOutwardItems = outwardItemsForChalan.filter(it => {
      const q = detailSearchOutward.toLowerCase();
      return (
        it.lab_id.toLowerCase().includes(q) ||
        it.gauge_name.toLowerCase().includes(q) ||
        (it.identification_no && it.identification_no.toLowerCase().includes(q))
      );
    });

    const filteredInwardItems = inwardItemsForClient.filter(it => {
      const q = detailSearchInward.toLowerCase();
      return (
        it.lab_id.toLowerCase().includes(q) ||
        it.gauge_name.toLowerCase().includes(q) ||
        (it.identification_no && it.identification_no.toLowerCase().includes(q))
      );
    });

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full flex flex-col gap-6"
      >
        {/* Top Header Card matching Inward Page lines 653-681 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-border shadow-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-text-muted">
              {currentPartyObj?.name || currentDispatch.party_name}
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <div className="w-7 h-7 rounded bg-orange-50 text-[#e85d04] flex items-center justify-center border border-orange-200">
                <TableIcon size={16} />
              </div>
              <h1 className="text-xl font-bold text-text-primary">
                Outward No. {currentDispatch.dc_no} / {formatDateDMY(currentDispatch.dispatch_date)}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode("print")}
              className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={13} /> Print Chalan
            </button>
            <button
              onClick={() => setViewMode("list")}
              className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft size={13} /> Close
            </button>
          </div>
        </div>

        {/* ── 1. BLUE TABLE: OUTWARD ITEMS FROM THIS CHALAN ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
            <span>OUTWARD ITEMS FROM THIS CHALAN</span>
            <button
              onClick={loadData}
              className="text-xs text-white/90 hover:text-white underline font-normal flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" /> Refresh Table
            </button>
          </div>

          {/* Controls Bar */}
          <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Show</span>
              <select
                value={detailPageSize}
                onChange={e => setDetailPageSize(Number(e.target.value))}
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
                value={detailSearchOutward}
                onChange={e => setDetailSearchOutward(e.target.value)}
                placeholder="Search gauges..."
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[950px]">
              <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                <tr>
                  <th className="px-4 py-2.5 border-r border-border text-center w-12">SN</th>
                  <th className="px-4 py-2.5 border-r border-border text-center">IW ID</th>
                  <th className="px-4 py-2.5 border-r border-border">LAB ID</th>
                  <th className="px-4 py-2.5 border-r border-border">NAME</th>
                  <th className="px-4 py-2.5 border-r border-border">IDENTIFICATION NO</th>
                  <th className="px-4 py-2.5 border-r border-border">MANF. SR. NO</th>
                  <th className="px-4 py-2.5 border-r border-border">PROCESS</th>
                  <th className="px-4 py-2.5 border-r border-border">STATUS</th>
                  <th className="px-4 py-2.5 text-center w-28">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredOutwardItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-10 text-center text-text-muted">
                      No items attached to this challan yet. Use the red table below to add items.
                    </td>
                  </tr>
                ) : (
                  filteredOutwardItems.slice(0, detailPageSize).map((item, idx) => (
                    <tr key={item.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 border-r border-border text-center font-medium text-text-secondary">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-center font-mono text-text-secondary">
                        {item.inward_bills?.inward_no || "-"}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono font-bold text-[#e85d04]">
                        {item.lab_id}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-medium text-text-primary">
                        {item.gauge_name}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono text-text-secondary">
                        {item.identification_no || "—"}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono text-text-secondary">
                        {item.manu_sr_no || "—"}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-text-secondary">
                        {item.process || "Calibration"}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-text-secondary">
                        {item.calib_under ? `${item.calib_under} Calibrate` : "NABL Calibrate"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleRemoveItem(item.id)}
                          className="text-red-600 hover:underline font-semibold text-xs"
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
            <span>Showing 1 to {filteredOutwardItems.length} of {filteredOutwardItems.length} entries</span>
          </div>
        </div>

        {/* ── 2. RED TABLE: INWARDED ITEMS ── */}
        <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
          <div className="bg-[#d9534f] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
            <span>INWARDED ITEMS</span>
            <div className="flex items-center gap-3">
              <label className="text-xs text-white/90 font-normal flex items-center gap-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllInward}
                  onChange={e => setShowAllInward(e.target.checked)}
                  className="rounded"
                />
                Show all lab items
              </label>
              <button
                onClick={loadData}
                className="text-xs text-white/90 hover:text-white underline font-normal flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Refresh Table
              </button>
            </div>
          </div>

          {/* Controls Bar */}
          <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
            <div className="text-xs text-text-secondary">
              Gauges available in lab for{" "}
              <strong className="text-text-primary">{currentPartyObj?.name || currentDispatch.party_name}</strong>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={detailSearchInward}
                onChange={e => setDetailSearchInward(e.target.value)}
                placeholder="Search gauges..."
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-red-600 w-48"
              />
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[950px]">
              <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
                <tr>
                  <th className="px-4 py-2.5 border-r border-border text-center w-12">SN</th>
                  <th className="px-4 py-2.5 border-r border-border text-center">IW ID</th>
                  <th className="px-4 py-2.5 border-r border-border">LAB ID</th>
                  <th className="px-4 py-2.5 border-r border-border">NAME</th>
                  <th className="px-4 py-2.5 border-r border-border">IDENTIFICATION NO</th>
                  <th className="px-4 py-2.5 border-r border-border">MANF. SR. NO</th>
                  <th className="px-4 py-2.5 border-r border-border">PROCESS</th>
                  <th className="px-4 py-2.5 border-r border-border">STATUS</th>
                  <th className="px-4 py-2.5 text-center w-28">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredInwardItems.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-text-muted">
                      <p>No pending inwarded items found for this client.</p>
                    </td>
                  </tr>
                ) : (
                  filteredInwardItems.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-surface-subtle transition-colors">
                      <td className="px-4 py-3 border-r border-border text-center font-medium text-text-secondary">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-center font-mono text-text-secondary">
                        {item.inward_bills?.inward_no || "-"}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono font-bold text-[#e85d04]">
                        {item.lab_id}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-medium text-text-primary">
                        {item.gauge_name}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono text-text-secondary">
                        {item.identification_no || "—"}
                      </td>
                      <td className="px-4 py-3 border-r border-border font-mono text-text-secondary">
                        {item.manu_sr_no || "—"}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-text-secondary">
                        {item.process || "Calibration"}
                      </td>
                      <td className="px-4 py-3 border-r border-border text-text-secondary">
                        {item.calib_under ? `${item.calib_under} Calibrate` : "NABL Calibrate"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => handleAddItem(item.id)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-sm"
                        >
                          + Add
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
            <span>Showing 1 to {filteredInwardItems.length} of {filteredInwardItems.length} entries</span>
          </div>
        </div>
      </motion.div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 1: MAIN OUTWARD CHALAN LIST & CREATE (Styled exactly like MaterialInwardPage)
  // ═════════════════════════════════════════════════════════════════════════════
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* Page Header matching MaterialInwardPage lines 970-978 */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-orange-100/40 text-[#e85d04] flex items-center justify-center border border-orange-200 shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Outward Chalan</h1>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* ── CARD 1: CREATE CHALAN FORM ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm relative z-30">
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl">
          <span>Creat Chalan</span>
        </div>

        <form onSubmit={handleCreateChalan}>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {/* Client Name with CustomSelect */}
            <div className="lg:col-span-1 relative z-40">
              <label className={labelCls}>Client Name:</label>
              <CustomSelect
                value={formClient}
                onChange={setFormClient}
                options={["", ...parties.map(p => p.name)]}
                placeholder="Select an Option"
                searchable
              />
            </div>

            {/* Outward Date */}
            <div>
              <label className={labelCls}>Outward Date:</label>
              <input
                type="date"
                value={parseDMYtoYMD(formDate)}
                onChange={e => setFormDate(fromIsoDate(e.target.value))}
                className={inputCls}
              />
            </div>

            {/* Transport By */}
            <div>
              <label className={labelCls}>Transport By:</label>
              <input
                type="text"
                value={formTransport}
                onChange={e => setFormTransport(e.target.value)}
                placeholder="e.g. RUSHIKESH, Ronit"
                className={inputCls}
              />
            </div>
          </div>

          <div className="px-5 pb-5 pt-3 border-t border-border flex items-center gap-2">
            <button
              type="submit"
              disabled={creating}
              className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded transition-colors shadow-sm flex items-center gap-1.5"
            >
              {creating && <RefreshCw className="w-3 h-3 animate-spin" />}
              Create Chalan
            </button>
            <button
              type="button"
              onClick={() => {
                setFormClient("");
                setFormTransport("");
              }}
              className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded transition-colors shadow-sm"
            >
              Close
            </button>
          </div>
        </form>
      </div>

      {/* ── CARD 2: DATA TABLE ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden relative z-10">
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
              columns={OUTWARD_COLS}
              filename="outward-challans"
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={searchTerm}
                onChange={e => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
                placeholder="Search outward..."
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="px-4 py-2.5 border-r border-border w-36">OUTWARD ID</th>
                <th className="px-4 py-2.5 border-r border-border">PARTY NAME</th>
                <th className="px-4 py-2.5 border-r border-border w-36 text-center">OUTWARD DT</th>
                <th className="px-4 py-2.5 border-r border-border w-44 text-center">TRANSPORT BY</th>
                <th className="px-4 py-2.5 text-center w-48">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedDispatches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-text-muted">
                    No outward challan records found.
                  </td>
                </tr>
              ) : (
                paginatedDispatches.map(d => (
                  <tr key={d.id} className="hover:bg-surface-subtle transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-[#e85d04] border-r border-border">
                      {d.dc_no}
                    </td>
                    <td className="px-4 py-3 font-semibold text-text-primary border-r border-border uppercase">
                      {d.party_name}
                    </td>
                    <td className="px-4 py-3 text-text-secondary border-r border-border text-center">
                      {formatDateDMY(d.dispatch_date)}
                    </td>
                    <td className="px-4 py-3 text-text-secondary border-r border-border text-center font-medium">
                      {d.courier || "-"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => {
                            setCurrentDispatch(d);
                            setViewMode("detail");
                          }}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-sm"
                        >
                          Open
                        </button>
                        <button
                          onClick={() => {
                            setCurrentDispatch(d);
                            setViewMode("print");
                          }}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-sm"
                        >
                          Print
                        </button>
                        <button
                          onClick={() => handleDeleteDispatch(d)}
                          className="border border-red-200 text-red-600 hover:bg-red-50 text-[11px] font-semibold py-1 px-2.5 rounded transition-colors"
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

        {/* Pagination & Showing entries */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
          <div>
            Showing{" "}
            {filteredDispatches.length === 0
              ? 0
              : (currentPage - 1) * pageSize + 1}{" "}
            to {Math.min(currentPage * pageSize, filteredDispatches.length)} of{" "}
            {filteredDispatches.length.toLocaleString()} entries
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors"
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
              className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
