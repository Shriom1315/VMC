import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { supabase, isMissingSchemaError } from "../../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../../components/ExportToolbar";

interface PendingRow {
  id: string;
  inwardNo: string;
  inwardDate: string;
  commitDate: string;
  partyName: string;
  labId: string;
  gaugeName: string;
  identNo: string;
  stage: "Pending Calibration" | "Pending Dispatch";
}

const COLS: ColumnDef[] = [
  { key: "inwardNo", label: "IWN NO." },
  { key: "inwardDate", label: "INWARD DATE" },
  { key: "commitDate", label: "COMMIT DATE" },
  { key: "partyName", label: "PARTY NAME" },
  { key: "labId", label: "LAB ID" },
  { key: "gaugeName", label: "GAUGE NAME" },
  { key: "stage", label: "PENDING STAGE" },
];

export default function PendingItemsReportPage() {
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [stageFilter, setStageFilter] = useState<"ALL" | "Pending Calibration" | "Pending Dispatch">("ALL");
  const [search, setSearch] = useState("");
  const [visibleCols, setVisibleCols] = useState(COLS.map(c => c.key));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [itemsRes, pRes, jobsRes, diRes, dispRes] = await Promise.all([
        supabase
          .from("inward_items")
          .select("id, lab_id, gauge_name, identification_no, created_at, inward_bills(id, inward_no, inward_date, commit_date, party_id)")
          .order("created_at", { ascending: false })
          .limit(500),
        supabase.from("parties").select("id, name"),
        supabase.from("calib_jobs").select("inward_item_id, status").eq("status", "generated"),
        supabase.from("dispatch_items").select("inward_item_id"),
        supabase.from("dispatches").select("tracking_no"),
      ]);

      const pMap: Record<string, string> = {};
      (pRes.data ?? []).forEach((p: any) => { pMap[p.id] = p.name; });

      const calibratedSet = new Set<string>(
        (jobsRes.data ?? []).map((j: any) => j.inward_item_id).filter(Boolean)
      );

      const dispatchedSet = new Set<string>();
      if (!diRes.error && diRes.data) {
        (diRes.data as any[]).forEach(x => { if (x.inward_item_id) dispatchedSet.add(x.inward_item_id); });
      } else if (diRes.error && !isMissingSchemaError(diRes.error)) {
        console.warn(diRes.error.message);
      }
      (dispRes.data ?? []).forEach((d: any) => {
        try {
          const parsed = JSON.parse(d.tracking_no || "{}");
          if (Array.isArray(parsed.item_ids)) parsed.item_ids.forEach((id: string) => dispatchedSet.add(id));
        } catch {
          // ignore
        }
      });

      const pendingList: PendingRow[] = [];
      (itemsRes.data ?? []).forEach((it: any) => {
        if (dispatchedSet.has(it.id)) return;
        const bill = it.inward_bills;
        const isCalibrated = calibratedSet.has(it.id);
        pendingList.push({
          id: it.id,
          inwardNo: bill?.inward_no || "—",
          inwardDate: bill?.inward_date ? String(bill.inward_date).slice(0, 10) : String(it.created_at || "").slice(0, 10),
          commitDate: bill?.commit_date ? String(bill.commit_date).slice(0, 10) : "—",
          partyName: pMap[bill?.party_id] || "—",
          labId: it.lab_id || "—",
          gaugeName: it.gauge_name || "—",
          identNo: it.identification_no || "—",
          stage: isCalibrated ? "Pending Dispatch" : "Pending Calibration",
        });
      });

      setRows(pendingList);
      setLoading(false);
    };
    load();
  }, []);

  const filtered = useMemo(() => {
    return rows.filter(r => {
      if (stageFilter !== "ALL" && r.stage !== stageFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return [r.inwardNo, r.partyName, r.labId, r.gaugeName, r.identNo].some(v => v.toLowerCase().includes(q));
      }
      return true;
    });
  }, [rows, stageFilter, search]);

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
          <h1 className="text-lg font-semibold text-text-primary">Pending Items Report</h1>
          <p className="text-xs text-text-secondary mt-0.5">Work-in-progress instruments awaiting calibration certificate or outward dispatch</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
        >
          <Printer size={14} /> Print Pending List
        </button>
      </div>

      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="print:hidden p-3.5 border-b border-border bg-surface-subtle flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <select
              aria-label="Filter pending stage"
              value={stageFilter}
              onChange={e => setStageFilter(e.target.value as any)}
              className="border border-gray-300 rounded px-3 py-1.5 text-xs bg-white"
            >
              <option value="ALL">All Pending ({rows.length})</option>
              <option value="Pending Calibration">Pending Calibration</option>
              <option value="Pending Dispatch">Calibrated — Pending Dispatch</option>
            </select>
            <div className="relative w-64">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search Lab ID, party, gauge..."
                className="w-full border border-gray-300 rounded pl-8 pr-3 py-1.5 text-xs bg-white" />
            </div>
          </div>
          <ExportToolbar
            data={filtered.map(r => ({
              inwardNo: r.inwardNo,
              inwardDate: r.inwardDate,
              commitDate: r.commitDate,
              partyName: r.partyName,
              labId: r.labId,
              gaugeName: r.gaugeName,
              stage: r.stage,
            }))}
            columns={COLS}
            visibleColumns={visibleCols}
            onVisibilityChange={setVisibleCols}
            filename="pending_items_report"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[900px]">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-4 py-2.5 border-r border-border">#</th>
                <th className="px-4 py-2.5 border-r border-border">IWN NO.</th>
                <th className="px-4 py-2.5 border-r border-border">INWARD DT</th>
                <th className="px-4 py-2.5 border-r border-border">COMMIT DT</th>
                <th className="px-4 py-2.5 border-r border-border">PARTY NAME</th>
                <th className="px-4 py-2.5 border-r border-border">LAB ID</th>
                <th className="px-4 py-2.5 border-r border-border">GAUGE NAME</th>
                <th className="px-4 py-2.5">STAGE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-text-muted">No pending items found.</td></tr>
              ) : filtered.map((r, i) => (
                <tr key={r.id} className="hover:bg-surface-subtle">
                  <td className="px-4 py-2.5 border-r border-border font-mono">{i + 1}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.inwardNo}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.inwardDate}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono">{r.commitDate}</td>
                  <td className="px-4 py-2.5 border-r border-border font-medium">{r.partyName}</td>
                  <td className="px-4 py-2.5 border-r border-border font-mono font-bold text-[#e85d04]">{r.labId}</td>
                  <td className="px-4 py-2.5 border-r border-border">{r.gaugeName}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      r.stage === "Pending Calibration" ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-700"
                    }`}>
                      {r.stage}
                    </span>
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
