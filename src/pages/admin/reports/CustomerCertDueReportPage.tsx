import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../../components/ExportToolbar";

interface DueRow {
  id: string;
  certNo: string;
  labId: string;
  partyName: string;
  partyId: string;
  gaugeName: string;
  identNo: string;
  calibDate: string;
  dueDate: string;
  daysLeft: number | null;
}

const COLS: ColumnDef[] = [
  { key: "certNo", label: "CERT NO." },
  { key: "partyName", label: "CUSTOMER" },
  { key: "labId", label: "LAB ID" },
  { key: "gaugeName", label: "GAUGE / INSTRUMENT" },
  { key: "identNo", label: "IDENTIFICATION NO." },
  { key: "calibDate", label: "CALIB. DATE" },
  { key: "dueDate", label: "NEXT DUE DATE" },
];

export default function CustomerCertDueReportPage() {
  const [rows, setRows] = useState<DueRow[]>([]);
  const [partyNames, setPartyNames] = useState<string[]>([]);
  const [filterParty, setFilterParty] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [windowFilter, setWindowFilter] = useState<"all" | "overdue" | "30" | "60">("all");
  const [search, setSearch] = useState("");
  const [visibleCols, setVisibleCols] = useState(COLS.map(c => c.key));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [jobsRes, pRes] = await Promise.all([
        supabase.from("calib_jobs").select("*").eq("status", "generated").order("next_calib_date", { ascending: true }),
        supabase.from("parties").select("id, name").order("name"),
      ]);
      const pMap: Record<string, string> = {};
      const pList: string[] = [];
      (pRes.data ?? []).forEach((p: any) => {
        pMap[p.id] = p.name;
        if (p.name) pList.push(p.name);
      });
      setPartyNames(pList);

      const nowMs = new Date().setHours(0, 0, 0, 0);
      setRows(
        (jobsRes.data ?? []).map((j: any) => {
          const due = j.next_calib_date ? String(j.next_calib_date).slice(0, 10) : "";
          const dueMs = due ? new Date(due).getTime() : NaN;
          const daysLeft = !isNaN(dueMs) ? Math.round((dueMs - nowMs) / 86400000) : null;
          return {
            id: j.id,
            certNo: j.cert_no || "",
            labId: j.lab_id || "",
            partyName: pMap[j.party_id] || j.client_name || "—",
            partyId: j.party_id || "",
            gaugeName: j.name || "",
            identNo: j.identification_no || "—",
            calibDate: j.calib_date ? String(j.calib_date).slice(0, 10) : "",
            dueDate: due,
            daysLeft,
          };
        })
      );
      setLoading(false);
    };
    load();
  }, []);

  const filtered = useMemo(() => {
    return rows.filter(r => {
      if (filterParty !== "ALL" && r.partyName !== filterParty) return false;
      if (fromDate && r.dueDate && r.dueDate < fromDate) return false;
      if (toDate && r.dueDate && r.dueDate > toDate) return false;
      if (windowFilter === "overdue" && (r.daysLeft === null || r.daysLeft >= 0)) return false;
      if (windowFilter === "30" && (r.daysLeft === null || r.daysLeft < 0 || r.daysLeft > 30)) return false;
      if (windowFilter === "60" && (r.daysLeft === null || r.daysLeft < 0 || r.daysLeft > 60)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [r.certNo, r.partyName, r.labId, r.gaugeName, r.identNo].some(v => v.toLowerCase().includes(q));
      }
      return true;
    });
  }, [rows, filterParty, fromDate, toDate, windowFilter, search]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-6 h-6 border-2 border-brand-orange border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="w-full flex flex-col gap-6">
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Customer Certificate Due Report</h1>
          <p className="text-xs text-text-secondary mt-0.5">Track upcoming &amp; overdue calibration renewals by party</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
        >
          <Printer size={14} /> Print Due Report
        </button>
      </div>

      <div className="print:hidden bg-white rounded-xl border border-border p-4 grid grid-cols-1 md:grid-cols-5 gap-3 text-xs shadow-sm">
        <div className="md:col-span-2">
          <label htmlFor="due-party" className="block font-semibold text-gray-800 mb-1">Party:</label>
          <select id="due-party" value={filterParty} onChange={e => setFilterParty(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 bg-white">
            <option value="ALL">All Parties</option>
            {partyNames.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="due-from" className="block font-semibold text-gray-800 mb-1">Due From:</label>
          <input id="due-from" type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="w-full border border-gray-300 rounded px-2.5 py-1.5" />
        </div>
        <div>
          <label htmlFor="due-to" className="block font-semibold text-gray-800 mb-1">Due To:</label>
          <input id="due-to" type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="w-full border border-gray-300 rounded px-2.5 py-1.5" />
        </div>
        <div>
          <label htmlFor="due-win" className="block font-semibold text-gray-800 mb-1">Due Window:</label>
          <select id="due-win" value={windowFilter} onChange={e => setWindowFilter(e.target.value as any)} className="w-full border border-gray-300 rounded px-2.5 py-1.5 bg-white">
            <option value="all">All Certificates</option>
            <option value="overdue">Overdue Only</option>
            <option value="30">Due in Next 30 Days</option>
            <option value="60">Due in Next 60 Days</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="print:hidden p-3.5 border-b border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-64">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search cert, party, gauge..."
              className="w-full border border-gray-300 rounded pl-8 pr-3 py-1.5 text-xs bg-white" />
          </div>
          <ExportToolbar
            data={filtered.map(r => ({
              certNo: r.certNo,
              partyName: r.partyName,
              labId: r.labId,
              gaugeName: r.gaugeName,
              identNo: r.identNo,
              calibDate: r.calibDate,
              dueDate: r.dueDate,
            }))}
            columns={COLS}
            visibleColumns={visibleCols}
            onVisibilityChange={setVisibleCols}
            filename="customer_cert_due_report"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[900px]">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-4 py-2.5 border-r border-border">#</th>
                <th className="px-4 py-2.5 border-r border-border">CERT NO.</th>
                <th className="px-4 py-2.5 border-r border-border">PARTY NAME</th>
                <th className="px-4 py-2.5 border-r border-border">LAB ID</th>
                <th className="px-4 py-2.5 border-r border-border">GAUGE / INSTRUMENT</th>
                <th className="px-4 py-2.5 border-r border-border">IDENTIFICATION NO.</th>
                <th className="px-4 py-2.5 border-r border-border">CALIB. DATE</th>
                <th className="px-4 py-2.5 border-r border-border">NEXT DUE DATE</th>
                <th className="px-4 py-2.5">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-text-muted">No certificates match the due filter criteria.</td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id} className="hover:bg-surface-subtle">
                  <td className="px-4 py-2.5 border-r border-border font-mono">{i + 1}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono font-semibold text-[#e85d04]">{r.certNo || "—"}</td>
                  <td className="px-4 py-2.5 border-r border-border font-medium">{r.partyName}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.labId || "—"}</td>
                  <td className="px-4 py-2.5 border-r border-border">{r.gaugeName}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.identNo}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.calibDate || "—"}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono font-semibold">{r.dueDate || "—"}</td>
                  <td className="px-4 py-2.5">
                    {r.daysLeft === null ? (
                      <span className="text-text-muted">—</span>
                    ) : r.daysLeft < 0 ? (
                      <span className="bg-red-100 text-red-700 text-[10px] font-bold px-2 py-0.5 rounded-full">Overdue ({Math.abs(r.daysLeft)}d)</span>
                    ) : r.daysLeft <= 30 ? (
                      <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">Due in {r.daysLeft}d</span>
                    ) : (
                      <span className="bg-green-100 text-green-700 text-[10px] font-bold px-2 py-0.5 rounded-full">Valid ({r.daysLeft}d)</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
