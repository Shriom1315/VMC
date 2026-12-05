import { motion } from "motion/react";
import { useState, useEffect, useMemo } from "react";
import { Download } from "lucide-react";
import { supabase } from "../../../lib/supabase";

interface GSTRow { invoiceNo: string; party: string; date: string; monthKey: string; taxable: number; cgst: number; sgst: number; igst: number; total: number; }

function formatMonthLabel(ym: string): string {
  if (ym === "ALL") return "All Months";
  const [y, m] = ym.split("-");
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (isNaN(d.getTime())) return ym;
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export default function GSTReportPage() {
  const [month,    setMonth]    = useState("ALL");
  const [allRows,  setAllRows]  = useState<GSTRow[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState<string | null>(null);

  useEffect(() => {
    const fetch = async () => {
      setLoading(true); setError(null);
      const { data, error: err } = await supabase.from("invoices").select("*, parties(name, gst_type)").order("invoice_date", { ascending: false });
      if (err) { setError(err.message); }
      else {
        setAllRows((data ?? []).map((r: any) => {
          const taxable = Number(r.amount ?? 0);
          const storedGst = r.gst_amount != null ? Number(r.gst_amount) : Number((taxable * 0.18).toFixed(2));
          const isIgst = String(r.parties?.gst_type || "").toUpperCase() === "IGST";
          const cgst = isIgst ? 0 : +(storedGst / 2).toFixed(2);
          const sgst = isIgst ? 0 : +(storedGst / 2).toFixed(2);
          const igst = isIgst ? +storedGst.toFixed(2) : 0;
          const total = r.total != null ? Number(r.total) : +(taxable + storedGst).toFixed(2);
          const dateStr = String(r.invoice_date ?? "").slice(0, 10);
          const monthKey = /^\d{4}-\d{2}/.test(dateStr) ? dateStr.slice(0, 7) : "Other";
          return { invoiceNo: r.invoice_no ?? "", party: r.parties?.name ?? r.party ?? "", date: dateStr, monthKey, taxable, cgst, sgst, igst, total };
        }));
      }
      setLoading(false);
    };
    fetch();
  }, []);

  const monthOptions = useMemo(() => {
    const keys = Array.from(new Set(allRows.map(r => r.monthKey).filter(Boolean))).sort().reverse();
    return ["ALL", ...keys];
  }, [allRows]);

  const rows = useMemo(
    () => (month === "ALL" ? allRows : allRows.filter(r => r.monthKey === month)),
    [allRows, month]
  );

  const totals = rows.reduce((acc, r) => ({ taxable: acc.taxable + r.taxable, cgst: acc.cgst + r.cgst, sgst: acc.sgst + r.sgst, igst: acc.igst + r.igst, total: acc.total + r.total }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });

  if (loading) return <div className="flex items-center justify-center py-20"><div className="w-6 h-6 border-2 border-brand-orange border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-lg font-semibold text-text-primary">Sales GST Report</h1><p className="text-xs text-text-secondary mt-0.5">Monthly GST summary for filing — CGST / SGST / IGST breakup</p></div>
        <div className="flex items-center gap-2">
          <select aria-label="Select GST month" value={month} onChange={e => setMonth(e.target.value)} className="border border-gray-300 rounded-md px-3 py-2 text-xs text-text-primary bg-white focus:outline-none focus:ring-1 focus:ring-brand-orange">
            {monthOptions.map(m => <option key={m} value={m}>{formatMonthLabel(m)}</option>)}
          </select>
          <button
            onClick={() => {
              const header = "Invoice No.,Party,Date,Taxable (₹),CGST (₹),SGST (₹),IGST (₹),Total (₹)";
              const csvRows = rows.map(r => [r.invoiceNo, r.party, r.date, r.taxable, r.cgst.toFixed(2), r.sgst.toFixed(2), r.igst.toFixed(2), r.total.toFixed(2)].join(","));
              const blob = new Blob([[header, ...csvRows].join("\n")], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a"); a.href = url; a.download = `GST_Report_${month.replace(" ","_")}.csv`; a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 border border-border text-text-secondary text-xs font-medium px-3 py-2 rounded-lg hover:bg-surface-muted transition-colors">
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2.5">{error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[{ label: "Taxable Value", value: totals.taxable, color: "text-text-primary" }, { label: "CGST (9%)", value: totals.cgst, color: "text-[#e85d04]" }, { label: "SGST (9%)", value: totals.sgst, color: "text-[#e85d04]" }, { label: "IGST (18%)", value: totals.igst, color: "text-purple-600" }, { label: "Total Tax", value: totals.cgst + totals.sgst + totals.igst, color: "text-brand-orange" }].map(c => (
          <div key={c.label} className="bg-white rounded-lg border border-border p-4">
            <div className="text-xs text-text-secondary mb-1">{c.label}</div>
            <div className={`text-lg font-semibold ${c.color}`}>₹{c.value.toLocaleString(undefined, { maximumFractionDigits: 0 })}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[800px]">
          <thead className="bg-surface-muted border-b border-border">
            <tr>{["Invoice No.","Party","Date","Taxable (₹)","CGST (₹)","SGST (₹)","IGST (₹)","Total (₹)"].map((h, i) => <th key={i} className="px-4 py-2.5 text-xs font-medium text-text-secondary border-r border-border last:border-r-0">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-surface-subtle">
                <td className="px-4 py-3 font-mono text-brand-orange border-r border-border">{r.invoiceNo}</td>
                <td className="px-4 py-3 font-medium text-text-primary border-r border-border">{r.party}</td>
                <td className="px-4 py-3 text-text-secondary border-r border-border">{r.date}</td>
                <td className="px-4 py-3 font-mono text-text-primary border-r border-border">₹{r.taxable.toLocaleString()}</td>
                <td className="px-4 py-3 font-mono text-[#e85d04] border-r border-border">{r.cgst > 0 ? `₹${r.cgst.toFixed(0)}` : "—"}</td>
                <td className="px-4 py-3 font-mono text-[#e85d04] border-r border-border">{r.sgst > 0 ? `₹${r.sgst.toFixed(0)}` : "—"}</td>
                <td className="px-4 py-3 font-mono text-purple-600 border-r border-border">{r.igst > 0 ? `₹${r.igst.toFixed(0)}` : "—"}</td>
                <td className="px-4 py-3 font-mono font-semibold text-text-primary">₹{r.total.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              </tr>
            ))}
            <tr className="bg-surface-muted font-semibold">
              <td colSpan={3} className="px-4 py-3 text-text-primary border-r border-border">Totals</td>
              <td className="px-4 py-3 font-mono text-text-primary border-r border-border">₹{totals.taxable.toLocaleString()}</td>
              <td className="px-4 py-3 font-mono text-[#e85d04] border-r border-border">₹{totals.cgst.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="px-4 py-3 font-mono text-[#e85d04] border-r border-border">₹{totals.sgst.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="px-4 py-3 font-mono text-purple-600 border-r border-border">₹{totals.igst.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="px-4 py-3 font-mono text-text-primary">₹{totals.total.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}
