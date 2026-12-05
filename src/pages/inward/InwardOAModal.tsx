import React, { useMemo, useState } from "react";
import { X, Printer, Save } from "lucide-react";
import { InwardBill, InwardItem } from "./types";
import { supabase, isMissingSchemaError, type DbFirm, type DbParty } from "../../lib/supabase";

interface Props {
  bill: InwardBill;
  items: InwardItem[];
  clientAddress?: string;
  firm?: DbFirm | null;
  party?: DbParty | null;
  ratesByGauge?: Record<string, number>;
  onClose: () => void;
}

export default function InwardOAModal({
  bill,
  items,
  clientAddress = "",
  firm,
  party,
  ratesByGauge = {},
  onClose,
}: Props) {
  const [pfCharges, setPfCharges] = useState<string>("0");
  const [courierCharges, setCourierCharges] = useState<string>("0");
  const [savingOA, setSavingOA] = useState(false);
  const [oaStatus, setOaStatus] = useState<string | null>(null);

  const handlePrint = () => {
    window.print();
  };

  const pricing = useMemo(() => {
    const discountPct = Number(party?.discount_rate || 0);
    const isIgst = String(party?.gst_type || "").toUpperCase() === "IGST";
    const rows = items.map(it => {
      const baseRate = ratesByGauge[it.gaugeName] ?? 0;
      const netRate = +(baseRate * (1 - discountPct / 100)).toFixed(2);
      return { it, baseRate, discountPct, netRate };
    });
    const materialTotal = +rows.reduce((s, r) => s + r.netRate, 0).toFixed(2);
    const pf = parseFloat(pfCharges) || 0;
    const courier = parseFloat(courierCharges) || 0;
    const grossTotal = +(materialTotal + pf + courier).toFixed(2);
    const gstAmount = +(grossTotal * 0.18).toFixed(2);
    const grandTotal = Math.round(grossTotal + gstAmount);
    return { rows, discountPct, isIgst, materialTotal, pf, courier, grossTotal, gstAmount, grandTotal };
  }, [items, ratesByGauge, party, pfCharges, courierCharges]);

  const handleSaveOA = async () => {
    setSavingOA(true);
    setOaStatus(null);
    try {
      const oaNo = `OA-${bill.inwardNo || bill.id}`;
      const { data: oaRow, error } = await supabase
        .from("proforma_invoices")
        .upsert({
          inward_bill_id: bill.id,
          oa_no: oaNo,
          oa_date: new Date().toISOString().split("T")[0],
          party_id: party?.id || null,
          party_name: bill.clientName,
          firm_id: firm?.id || null,
          firm_name: firm?.firm_name || bill.billingFirm || null,
          subtotal: pricing.materialTotal,
          pf_charges: pricing.pf,
          courier_charges: pricing.courier,
          gst_type: pricing.isIgst ? "IGST" : "CGST/SGST",
          gst_amount: pricing.gstAmount,
          grand_total: pricing.grandTotal,
          status: "issued",
        }, { onConflict: "oa_no" })
        .select("id")
        .single();
      if (error) {
        if (isMissingSchemaError(error)) {
          setOaStatus("Proforma / OA schema migration pending (`01_target_schema.sql`). You can still print this OA.");
          return;
        }
        throw error;
      }
      if (oaRow?.id) {
        await supabase.from("proforma_invoice_items").delete().eq("proforma_id", oaRow.id);
        if (pricing.rows.length > 0) {
          await supabase.from("proforma_invoice_items").insert(
            pricing.rows.map(r => ({
              proforma_id: oaRow.id,
              inward_item_id: r.it.id,
              gauge_name: r.it.gaugeName,
              specification: r.it.specification || r.it.size || "",
              qty: 1,
              unit_rate: r.baseRate,
              discount_pct: r.discountPct,
              line_total: r.netRate,
            }))
          );
        }
      }
      setOaStatus(`Saved OA / Proforma ${oaNo} (Rs. ${pricing.grandTotal.toLocaleString("en-IN")}).`);
    } catch (e: any) {
      setOaStatus("Save failed: " + (e?.message || "Unknown error"));
    } finally {
      setSavingOA(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    const parts = dateStr.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full overflow-hidden border border-border flex flex-col max-h-[92vh]">
        {/* Modal Toolbar - Hidden in Print */}
        <div className="print:hidden px-6 py-4 border-b border-border flex items-center justify-between bg-surface-subtle">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              Order Acknowledgement / Proforma Invoice — Inward #{bill.inwardNo || bill.id}
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Customer copy confirming receipt of {items.length} gauge(s) for calibration
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSaveOA}
              disabled={savingOA}
              className="bg-blue-600 text-white text-xs font-semibold px-3.5 py-2 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Save size={14} /> {savingOA ? "Saving..." : "Save OA / Proforma"}
            </button>
            <button
              onClick={handlePrint}
              className="bg-brand-orange text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print OA / Proforma
            </button>
            <button
              onClick={onClose}
              className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-muted transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>
        {oaStatus && (
          <div className="print:hidden px-6 py-2 text-xs bg-amber-50 border-b border-amber-200 text-amber-900">
            {oaStatus}
          </div>
        )}

        {/* Printable Document Content */}
        <div className="p-8 overflow-y-auto flex-1 bg-surface-muted/20 print:p-0 print:bg-white text-black font-sans">
          <div className="bg-white p-6 shadow-sm border border-gray-300 rounded-lg print:border-none print:shadow-none print:p-0 max-w-[210mm] mx-auto text-xs">
            {/* Header */}
            <div className="border-b-2 border-black pb-3 mb-3 flex justify-between items-start">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-black uppercase">
                  {firm?.firm_name || bill.billingFirm || "VIKRAMADITYA METROLOGY CENTRE LLP"}
                </h1>
                <p className="text-[10px] text-gray-700 leading-tight mt-0.5">
                  {firm?.address || "Plot No. A-15/1 Near Ultratech, MIDC Shiroli (P), Tal. Hatkanagale, Dist Kolhapur - 416122, Maharashtra"}<br />
                  Contact: {firm?.contact || firm?.phone || "9503601616 / 7262831818"} | Email: {firm?.email || "vikramadityametrologycenter@gmail.com"}
                  {(firm?.gstin || firm?.gst_no) ? ` | GSTIN: ${firm?.gstin || firm?.gst_no}` : ""}
                </p>
              </div>
              <div className="text-right">
                <span className="inline-block border border-black px-2 py-1 font-bold text-xs uppercase bg-gray-100">
                  Order Acknowledgement / OA
                </span>
                <p className="text-[10px] font-semibold mt-1">NABL Accredited Laboratory</p>
              </div>
            </div>

            {/* Bill & Client Meta Info */}
            <div className="grid grid-cols-2 gap-4 border border-gray-300 p-3 mb-4 rounded bg-gray-50/50">
              <div>
                <table className="w-full text-xs">
                  <tbody>
                    <tr>
                      <td className="font-bold w-28 py-0.5 text-gray-700">Client Name:</td>
                      <td className="font-semibold">{bill.clientName}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Address:</td>
                      <td>{clientAddress || bill.deliveryTo || "MIDC Shiroli, Kolhapur"}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Contact Person:</td>
                      <td>{bill.customerAuthPerson || "—"} ({bill.contact || "—"})</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Collection Mode:</td>
                      <td>{bill.modeOfCollection || "By Hand"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div>
                <table className="w-full text-xs">
                  <tbody>
                    <tr>
                      <td className="font-bold w-32 py-0.5 text-gray-700">Inward No:</td>
                      <td className="font-mono font-bold text-brand-orange">{bill.inwardNo || bill.id}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Inward Date:</td>
                      <td>{formatDate(bill.inwardDate)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Client DC No / Dt:</td>
                      <td className="font-mono">{bill.clientDcNo || "—"} / {formatDate(bill.clientDcDate)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Commitment Date:</td>
                      <td className="font-bold text-[#c74e03]">{formatDate(bill.commitDate)}</td>
                    </tr>
                    <tr>
                      <td className="font-bold py-0.5 text-gray-700">Calibration Method:</td>
                      <td>{bill.calibMethod || "Lab Method"} ({bill.methodOfReporting || "Lab Format"})</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Items Table */}
            <div className="border border-gray-300 mb-4 rounded overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 border-b border-gray-300 font-bold">
                  <tr>
                    <th className="p-2 border-r border-gray-300 text-center w-8">#</th>
                    <th className="p-2 border-r border-gray-300">Lab ID</th>
                    <th className="p-2 border-r border-gray-300">Instrument / Gauge Name</th>
                    <th className="p-2 border-r border-gray-300">Identification No.</th>
                    <th className="p-2 border-r border-gray-300">Specification / Size</th>
                    <th className="p-2 border-r border-gray-300">Make / Sr No.</th>
                    <th className="p-2 border-r border-gray-300">Frequency</th>
                    <th className="p-2 border-r border-gray-300 text-center">Process</th>
                    <th className="p-2 text-right">Est. Rate (Rs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {pricing.rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-4 text-center text-gray-500">
                        No instruments registered under this challan yet.
                      </td>
                    </tr>
                  ) : (
                    pricing.rows.map(({ it, netRate }, idx) => (
                      <tr key={it.id || idx}>
                        <td className="p-2 text-center border-r border-gray-300 font-semibold">{idx + 1}</td>
                        <td className="p-2 font-mono font-bold text-black border-r border-gray-300">{it.labId || it.id}</td>
                        <td className="p-2 font-medium border-r border-gray-300">{it.gaugeName}</td>
                        <td className="p-2 font-mono font-semibold border-r border-gray-300">{it.identificationNo || "—"}</td>
                        <td className="p-2 border-r border-gray-300">{it.specification || (it.size ? `${it.size} mm` : "—")}</td>
                        <td className="p-2 border-r border-gray-300">{it.make || "—"} {it.manuSrNo ? `/ ${it.manuSrNo}` : ""}</td>
                        <td className="p-2 border-r border-gray-300">{it.calibFrequency || "—"}</td>
                        <td className="p-2 text-center font-medium border-r border-gray-300">{it.process || "Calibration"}</td>
                        <td className="p-2 text-right font-mono">{netRate > 0 ? netRate.toFixed(2) : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pricing / Proforma Totals */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 border border-gray-300 p-3 mb-4 rounded bg-gray-50/40 text-xs">
              <div className="print:hidden flex items-center gap-3">
                <label className="text-[11px] font-semibold text-gray-700">
                  P&amp;F Charges:
                  <input type="number" min="0" value={pfCharges} onChange={e => setPfCharges(e.target.value)}
                    className="ml-1.5 w-20 border border-gray-300 rounded px-2 py-0.5 bg-white text-xs" />
                </label>
                <label className="text-[11px] font-semibold text-gray-700">
                  Courier:
                  <input type="number" min="0" value={courierCharges} onChange={e => setCourierCharges(e.target.value)}
                    className="ml-1.5 w-20 border border-gray-300 rounded px-2 py-0.5 bg-white text-xs" />
                </label>
              </div>
              <div className="ml-auto w-full sm:w-64 space-y-1 text-[11px]">
                <div className="flex justify-between"><span>Material Total {pricing.discountPct > 0 ? `(after ${pricing.discountPct}% disc)` : ""}:</span><span className="font-mono">Rs. {pricing.materialTotal.toFixed(2)}</span></div>
                {pricing.pf > 0 && <div className="flex justify-between"><span>P&amp;F Charges:</span><span className="font-mono">Rs. {pricing.pf.toFixed(2)}</span></div>}
                {pricing.courier > 0 && <div className="flex justify-between"><span>Courier Charges:</span><span className="font-mono">Rs. {pricing.courier.toFixed(2)}</span></div>}
                {pricing.isIgst ? (
                  <div className="flex justify-between"><span>IGST (18%):</span><span className="font-mono">Rs. {pricing.gstAmount.toFixed(2)}</span></div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>CGST (9%):</span><span className="font-mono">Rs. {(pricing.gstAmount / 2).toFixed(2)}</span></div>
                    <div className="flex justify-between"><span>SGST (9%):</span><span className="font-mono">Rs. {(pricing.gstAmount / 2).toFixed(2)}</span></div>
                  </>
                )}
                <div className="flex justify-between font-bold border-t border-gray-300 pt-1 text-xs">
                  <span>Estimated Total:</span><span className="font-mono">Rs. {pricing.grandTotal.toLocaleString("en-IN")}.00</span>
                </div>
              </div>
            </div>

            {/* Terms and Signatures */}
            <div className="grid grid-cols-2 gap-6 mt-6 pt-4 border-t border-gray-300">
              <div className="text-[10px] text-gray-600 leading-relaxed">
                <p className="font-bold text-gray-800 uppercase mb-1">Terms &amp; Conditions:</p>
                <ol className="list-decimal pl-3 space-y-0.5">
                  <li>Calibration will be performed in accordance with ISO/IEC 17025 standard procedures.</li>
                  <li>Decision rule is applied as agreed unless otherwise specified in writing.</li>
                  <li>Instruments will be ready on or before committed date: <strong>{formatDate(bill.commitDate)}</strong>.</li>
                </ol>
              </div>
              <div className="flex flex-col justify-end items-end text-center">
                <div className="w-48 pt-10 border-t border-black text-xs font-bold">
                  Authorized Signatory<br />
                  <span className="text-[10px] font-normal text-gray-600">VIKRAMADITYA METROLOGY CENTRE LLP</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer - Hidden in Print */}
        <div className="print:hidden px-6 py-3 border-t border-border bg-white flex justify-between items-center text-xs text-text-muted">
          <span>Official Order Acknowledgement / Proforma Slip</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 border border-gray-300 rounded-lg text-text-secondary hover:bg-surface-muted text-xs font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

