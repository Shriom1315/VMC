import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import { supabase } from "../../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../../components/ExportToolbar";

interface EquipSpec {
  id: string;
  equipment_name: string;
  code_no: string;
  serial_no: string;
  make: string;
  size_range: string;
  least_count: string;
  cal_agency: string;
  periodicity_no: string;
  date_of_installation: string;
  reference_std: string;
  equipment_location: string;
}

interface HistRow {
  id: string;
  equipment_id: string | null;
  master_equipment_name: string;
  cal_by: string;
  calibration_date: string;
  calibration_due_dt: string;
  cal_certi_no: string;
  traceability: string;
  format_no: string;
  remark: string;
}

const COLS: ColumnDef[] = [
  { key: "calibration_date", label: "CALIB. DATE" },
  { key: "cal_certi_no", label: "CERTIFICATE NO." },
  { key: "cal_by", label: "CALIBRATED BY" },
  { key: "calibration_due_dt", label: "DUE DATE" },
  { key: "traceability", label: "TRACEABILITY" },
  { key: "remark", label: "REMARK" },
];

export default function MasterEquipmentHistoryCardPage() {
  const [equipments, setEquipments] = useState<EquipSpec[]>([]);
  const [history, setHistory] = useState<HistRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [visibleCols, setVisibleCols] = useState(COLS.map(c => c.key));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [eqRes, hRes] = await Promise.all([
        supabase.from("equipments").select("*").order("equipment_name"),
        supabase.from("equipment_history").select("*").order("calibration_date", { ascending: false }),
      ]);
      const eqs = (eqRes.data ?? []) as EquipSpec[];
      setEquipments(eqs);
      setHistory((hRes.data ?? []) as HistRow[]);
      setLoading(false);
    };
    load();
  }, []);

  const selectedEquip = useMemo(
    () => equipments.find(e => e.id === selectedId) || null,
    [equipments, selectedId]
  );

  const filtered = useMemo(() => {
    return history.filter(h => {
      if (selectedId !== "ALL") {
        const matchId = h.equipment_id === selectedId;
        const matchName = selectedEquip && (h.master_equipment_name || "").toLowerCase().includes((selectedEquip.equipment_name || "").toLowerCase());
        if (!matchId && !matchName) return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        return [h.master_equipment_name, h.cal_certi_no, h.cal_by, h.traceability, h.remark]
          .some(v => (v ?? "").toLowerCase().includes(q));
      }
      return true;
    });
  }, [history, selectedId, selectedEquip, search]);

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
          <h1 className="text-lg font-semibold text-text-primary">Master Equipment History Card</h1>
          <p className="text-xs text-text-secondary mt-0.5">Chronological calibration &amp; traceability record per laboratory reference standard</p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
        >
          <Printer size={14} /> Print History Card
        </button>
      </div>

      <div className="print:hidden bg-white rounded-xl border border-border p-4 flex flex-wrap items-end gap-4 text-xs shadow-sm">
        <div className="min-w-[260px] flex-1">
          <label htmlFor="equip-select" className="block font-semibold text-gray-800 mb-1">Master Equipment:</label>
          <select
            id="equip-select"
            value={selectedId}
            onChange={e => setSelectedId(e.target.value)}
            className="w-full border border-gray-300 rounded-md px-3 py-2 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
          >
            <option value="ALL">All Master Equipments ({equipments.length})</option>
            {equipments.map(eq => (
              <option key={eq.id} value={eq.id}>
                {eq.equipment_name}{eq.code_no ? ` (${eq.code_no})` : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="w-64">
          <label htmlFor="hist-search" className="block font-semibold text-gray-800 mb-1">Search History:</label>
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              id="hist-search"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Cert no, agency, remark..."
              className="w-full border border-gray-300 rounded-md pl-8 pr-3 py-2 text-xs focus:outline-none focus:ring-1 focus:ring-[#e85d04]"
            />
          </div>
        </div>
      </div>

      {selectedEquip && (
        <div className="bg-white rounded-xl border border-border p-5 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div><span className="text-text-muted block">Equipment Name</span><span className="font-semibold text-text-primary">{selectedEquip.equipment_name}</span></div>
          <div><span className="text-text-muted block">Code / Identification</span><span className="font-mono font-semibold">{selectedEquip.code_no || "—"}</span></div>
          <div><span className="text-text-muted block">Serial No. / Make</span><span>{selectedEquip.serial_no || "—"} / {selectedEquip.make || "—"}</span></div>
          <div><span className="text-text-muted block">Range / Least Count</span><span>{selectedEquip.size_range || "—"} ({selectedEquip.least_count || "—"})</span></div>
          <div><span className="text-text-muted block">Calibrating Agency</span><span>{selectedEquip.cal_agency || "—"}</span></div>
          <div><span className="text-text-muted block">Frequency</span><span>{selectedEquip.periodicity_no || "—"}</span></div>
          <div><span className="text-text-muted block">Ref. Standard</span><span>{selectedEquip.reference_std || "—"}</span></div>
          <div><span className="text-text-muted block">Location</span><span>{selectedEquip.equipment_location || "—"}</span></div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="print:hidden p-3.5 border-b border-border bg-surface-subtle flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-text-secondary">{filtered.length} history record(s)</span>
          <ExportToolbar
            data={filtered.map(h => ({
              calibration_date: h.calibration_date || "",
              cal_certi_no: h.cal_certi_no || "",
              cal_by: h.cal_by || "",
              calibration_due_dt: h.calibration_due_dt || "",
              traceability: h.traceability || "",
              remark: h.remark || "",
            }))}
            columns={COLS}
            visibleColumns={visibleCols}
            onVisibilityChange={setVisibleCols}
            filename="master_equipment_history_card"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[850px]">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                <th className="px-4 py-2.5 border-r border-border">#</th>
                <th className="px-4 py-2.5 border-r border-border">MASTER EQUIPMENT</th>
                <th className="px-4 py-2.5 border-r border-border">CALIB. DATE</th>
                <th className="px-4 py-2.5 border-r border-border">CERTIFICATE NO.</th>
                <th className="px-4 py-2.5 border-r border-border">CALIBRATED BY</th>
                <th className="px-4 py-2.5 border-r border-border">DUE DATE</th>
                <th className="px-4 py-2.5 border-r border-border">TRACEABILITY</th>
                <th className="px-4 py-2.5">REMARK</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-8 text-center text-text-muted">No calibration history found for this selection.</td></tr>
              ) : (
                filtered.map((h, i) => (
                  <tr key={h.id} className="hover:bg-surface-subtle">
                    <td className="px-4 py-2.5 border-r border-border font-mono">{i + 1}</td>
                    <td className="px-4 py-2.5 border-r border-border font-medium">{h.master_equipment_name || "—"}</td>
                    <td className="px-4 py-2.5 border-r border-border font-mono">{h.calibration_date || "—"}</td>
                    <td className="px-4 py-2.5 border-r border-border font-mono text-[#e85d04] font-semibold">{h.cal_certi_no || "—"}</td>
                    <td className="px-4 py-2.5 border-r border-border">{h.cal_by || "—"}</td>
                    <td className="px-4 py-2.5 border-r border-border font-mono">{h.calibration_due_dt || "—"}</td>
                    <td className="px-4 py-2.5 border-r border-border">{h.traceability || "—"}</td>
                    <td className="px-4 py-2.5 font-semibold text-green-700">{h.remark || "OK"}</td>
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
