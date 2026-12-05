import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../../components/ExportToolbar";

interface RegisterRow {
  id: string;
  inwardNo: string;
  inwardDate: string;
  partyName: string;
  clientDcNo: string;
  labId: string;
  gaugeName: string;
  identNo: string;
  specification: string;
  process: string;
  calibUnder: string;
  certNo: string;
  calibDate: string;
}

const COLS: ColumnDef[] = [
  { key: "inwardNo", label: "IWN NO." },
  { key: "inwardDate", label: "INWARD DATE" },
  { key: "partyName", label: "PARTY NAME" },
  { key: "clientDcNo", label: "CLIENT DC" },
  { key: "labId", label: "LAB ID" },
  { key: "gaugeName", label: "GAUGE NAME" },
  { key: "identNo", label: "ID NO." },
  { key: "certNo", label: "CERT NO." },
];

export default function LabInwardRegisterPage() {
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [partyNames, setPartyNames] = useState<string[]>([]);
  const [filterParty, setFilterParty] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [visibleCols, setVisibleCols] = useState(COLS.map(c => c.key));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [itemsRes, pRes, jobsRes] = await Promise.all([
        supabase
          .from("inward_items")
          .select("*, inward_bills(id, inward_no, inward_date, client_dc_no, party_id)")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("parties").select("id, name").order("name"),
        supabase.from("calib_jobs").select("inward_item_id, cert_no, calib_date"),
      ]);
      const pMap: Record<string, string> = {};
      const pList: string[] = [];
      (pRes.data ?? []).forEach((p: any) => {
        pMap[p.id] = p.name;
        if (p.name) pList.push(p.name);
      });
      setPartyNames(pList);

      const jobMap: Record<string, any> = {};
      (jobsRes.data ?? []).forEach((j: any) => {
        if (j.inward_item_id) jobMap[j.inward_item_id] = j;
      });

      setRows(
        (itemsRes.data ?? []).map((it: any) => {
          const bill = it.inward_bills;
          const job = jobMap[it.id];
          return {
            id: it.id,
            inwardNo: bill?.inward_no || "—",
            inwardDate: bill?.inward_date ? String(bill.inward_date).slice(0, 10) : String(it.created_at || "").slice(0, 10),
            partyName: pMap[bill?.party_id] || "—",
            clientDcNo: bill?.client_dc_no || "—",
            labId: it.lab_id || "—",
            gaugeName: it.gauge_name || "—",
            identNo: it.identification_no || "—",
            specification: it.specification || (it.size ? `${it.size} ${it.unit || "mm"}` : "—"),
            process: it.process || "Calibration",
            calibUnder: it.calib_under || "NABL",
            certNo: job?.cert_no || "Pending",
            calibDate: job?.calib_date ? String(job.calib_date).slice(0, 10) : "—",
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
      if (fromDate && r.inwardDate && r.inwardDate < fromDate) return false;
      if (toDate && r.inwardDate && r.inwardDate > toDate) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [r.inwardNo, r.partyName, r.labId, r.gaugeName, r.identNo, r.certNo].some(v => v.toLowerCase().includes(q));
      }
      return true;
    });
  }, [rows, filterParty, fromDate, toDate, search]);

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
          <h1 className="text-lg font-semibold text-text-primary">LAB Inward Register</h1>
          <p className="text-xs text-text-secondary mt-0.5">Complete ISO/IEC 17025 inward receiving &amp; traceability register</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
        >
          <Printer size={14} /> Print Register
        </button>
      </div>

      <div className="print:hidden bg-white rounded-xl border border-border p-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs shadow-sm">
        <div className="md:col-span-2">
          <label htmlFor="reg-party" className="block font-semibold text-gray-800 mb-1">Party:</label>
          <select id="reg-party" value={filterParty} onChange={e => setFilterParty(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-1.5 bg-white">
            <option value="ALL">All Parties</option>
            {partyNames.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="reg-from" className="block font-semibold text-gray-800 mb-1">From Date:</label>
          <input id="reg-from" type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="w-full border border-gray-300 rounded px-2.5 py-1.5" />
        </div>
        <div>
          <label htmlFor="reg-to" className="block font-semibold text-gray-800 mb-1">To Date:</label>
          <input id="reg-to" type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="w-full border border-gray-300 rounded px-2.5 py-1.5" />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="print:hidden p-3.5 border-b border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-64">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search IWN, Lab ID, gauge..."
              className="w-full border border-gray-300 rounded pl-8 pr-3 py-1.5 text-xs bg-white" />
          </div>
          <ExportToolbar
            data={filtered.map(r => ({
              inwardNo: r.inwardNo,
              inwardDate: r.inwardDate,
              partyName: r.partyName,
              clientDcNo: r.clientDcNo,
              labId: r.labId,
              gaugeName: r.gaugeName,
              identNo: r.identNo,
              certNo: r.certNo,
            }))}
            columns={COLS}
            visibleColumns={visibleCols}
            onVisibilityChange={setVisibleCols}
            filename="lab_inward_register"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[1000px]">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-3 py-2.5 border-r border-border">IWN NO.</th>
                <th className="px-3 py-2.5 border-r border-border">INWARD DT</th>
                <th className="px-3 py-2.5 border-r border-border">PARTY NAME</th>
                <th className="px-3 py-2.5 border-r border-border">CLIENT DC</th>
                <th className="px-3 py-2.5 border-r border-border">LAB ID</th>
                <th className="px-3 py-2.5 border-r border-border">GAUGE / INSTRUMENT</th>
                <th className="px-3 py-2.5 border-r border-border">ID NO.</th>
                <th className="px-3 py-2.5 border-r border-border">PROCESS</th>
                <th className="px-3 py-2.5">CERT NO.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-text-muted">No inward records found.</td></tr>
              ) : filtered.map(r => (
                <tr key={r.id} className="hover:bg-surface-subtle">
                  <td className="px-3 py-2.5 border-r border-border font-mono">{r.inwardNo}</td>
                  <td className="px-3 py-2.5 border-r border-border font-mono">{r.inwardDate}</td>
                  <td className="px-3 py-2.5 border-r border-border font-medium">{r.partyName}</td>
                  <td className="px-3 py-2.5 border-r border-border font-mono">{r.clientDcNo}</td>
                  <td className="px-3 py-2.5 border-r border-border font-mono font-bold text-[#e85d04]">{r.labId}</td>
                  <td className="px-3 py-2.5 border-r border-border">{r.gaugeName}</td>
                  <td className="px-3 py-2.5 border-r border-border font-mono">{r.identNo}</td>
                  <td className="px-3 py-2.5 border-r border-border">{r.calibUnder} {r.process}</td>
                  <td className="px-3 py-2.5 font-mono">{r.certNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
