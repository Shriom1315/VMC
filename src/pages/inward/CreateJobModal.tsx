import { useState, useEffect } from "react";
import { X, ClipboardCheck } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { InwardBill, InwardItem } from "./types";
import { calcPlugGauge, calcSnapGauge } from "./toleranceCalc";

interface Props {
  bill:    InwardBill;
  item:    InwardItem;
  onClose: () => void;
  onSaved: () => void;
}

const today = new Date().toISOString().split("T")[0];

export default function CreateJobModal({ bill, item, onClose, onSaved }: Props) {
  const [labId,           setLabId]           = useState(item.labId || "");
  const [calibDate,       setCalibDate]        = useState(today);
  const [nextCalibDate,   setNextCalibDate]    = useState("");
  const [certNo,          setCertNo]           = useState("");
  const [ulrNo,           setUlrNo]            = useState("");
  const [srNo,            setSrNo]             = useState(item.manuSrNo || "");
  const [make,            setMake]             = useState(item.make || "");
  const [lc,              setLc]               = useState("");
  const [calibratedBy,    setCalibratedBy]     = useState(bill.labAuthorizedPerson || "");
  const [approvedBy,      setApprovedBy]       = useState("");
  const [uncertainty,     setUncertainty]      = useState("± 1 μm.");
  const [calibTemp,       setCalibTemp]        = useState("20°C ± 2°C & Humidity 40 to 60 % Rh.");
  const [conditionOfGauge,setConditionOfGauge] = useState(item.gaugeCondition || "Visually Ok");
  const [remark,          setRemark]           = useState("");
  const [saving,          setSaving]           = useState(false);
  const [error,           setError]            = useState<string | null>(null);
  const [existingJobId,   setExistingJobId]    = useState<string | null>(null);

  // Master employees list for FK resolution
  const [employeeOptions, setEmployeeOptions] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    supabase.from("employees").select("id, name").order("name").then(({ data }) => {
      if (data) setEmployeeOptions(data.map((r: any) => ({ id: r.id, name: r.name })));
    });

    supabase.from("calib_jobs").select("*").eq("inward_item_id", item.id).maybeSingle().then(({ data }) => {
      if (data) {
        setExistingJobId(data.id);
        if (data.lab_id) setLabId(data.lab_id);
        if (data.calib_date) setCalibDate(data.calib_date);
        if (data.next_calib_date) setNextCalibDate(data.next_calib_date);
        if (data.cert_no) setCertNo(data.cert_no);
        if (data.ulr_no) setUlrNo(data.ulr_no);
        if (data.sr_no) setSrNo(data.sr_no);
        if (data.make) setMake(data.make);
        if (data.lc) setLc(data.lc);
        if (data.condition_of_gauge) setConditionOfGauge(data.condition_of_gauge);
        if (data.remark) setRemark(data.remark);
      }
    });
  }, [item.id]);

  const handleSave = async () => {
    if (!labId.trim()) { setError("Lab ID is required."); return; }
    setSaving(true); setError(null);

    const calByEmp  = employeeOptions.find(e => e.name === calibratedBy || e.id === calibratedBy);
    const appByEmp  = employeeOptions.find(e => e.name === approvedBy || e.id === approvedBy);

    let pId = bill.partyId || null;
    if (!pId && bill.clientName) {
      const { data: pData } = await supabase.from("parties").select("id").ilike("name", bill.clientName.trim()).maybeSingle();
      if (pData?.id) pId = pData.id;
    }

    const payload = {
      inward_item_id:     item.id,
      party_id:           pId,
      lab_id:             labId,
      name:               item.gaugeName,
      identification_no:  item.identificationNo || null,
      specification:      item.specification || null,
      manu_sr:            item.manuSrNo || null,
      process:            item.process || "Calibration",
      dc_no:              bill.clientDcNo || null,
      dc_date:            bill.clientDcDate || null,
      calib_date:         calibDate || null,
      next_calib_date:    nextCalibDate || null,
      cert_no:            certNo || null,
      cert_issue_date:    calibDate || null,
      ulr_no:             ulrNo || null,
      sr_no:              srNo || null,
      make:               make || null,
      lc:                 lc || null,
      ref_is_std:         "",
      calib_method_use:   item.method || "Tolerance Method",
      condition_of_gauge: conditionOfGauge || "Visually Ok",
      date_received:      bill.receiveDate || null,
      calib_temp:         calibTemp,
      uncertainty:        uncertainty,
      calib_location:     item.calibLocation || "Permanent Facility",
      remark:             remark || null,
      calibrated_by_id:   calByEmp?.id ?? null,
      approved_by_id:     appByEmp?.id ?? null,
      status:             "pending" as const,
    };

    let targetJobId = existingJobId;
    if (existingJobId) {
      const { error: err } = await supabase.from("calib_jobs").update(payload).eq("id", existingJobId);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { data: insData, error: err } = await supabase.from("calib_jobs").insert(payload).select().single();
      if (err) {
        if (err.message?.includes("unique") || err.code === "23505") {
          const { data: exJob } = await supabase.from("calib_jobs").select("id").eq("inward_item_id", item.id).single();
          if (exJob) {
            targetJobId = exJob.id;
            await supabase.from("calib_jobs").update(payload).eq("id", exJob.id);
          } else {
            setError(err.message); setSaving(false); return;
          }
        } else {
          setError(err.message); setSaving(false); return;
        }
      } else {
        targetJobId = insData?.id;
      }
    }

    // Insert parameters into calib_job_parameters if not present
    if (targetJobId) {
      const { data: exParams } = await supabase.from("calib_job_parameters").select("id").eq("job_id", targetJobId);
      if (!exParams || exParams.length === 0) {
        let paramsToInsert: { parameter: string; basicSize: string; specLimitMax: string; specLimitMin: string; wearLimit?: string | null }[] = [];
        if (Array.isArray(item.parameters) && item.parameters.length > 0) {
          paramsToInsert = item.parameters;
        } else if (item.size) {
          const s = Number(item.size);
          const ut = Number(item.upperTolerance || 0);
          const lt = Number(item.lowerTolerance || 0);
          if (!isNaN(s) && s > 0) {
            const isSnap = item.gaugeType?.toLowerCase().includes("snap");
            const calc = isSnap ? calcSnapGauge(s, ut, lt) : calcPlugGauge(s, ut, lt);
            paramsToInsert = [
              { parameter: "Go", basicSize: String(calc.go.basicSize), specLimitMax: String(calc.go.specLimitMax), specLimitMin: String(calc.go.specLimitMin), wearLimit: String(calc.go.wearLimit) },
              { parameter: "No Go", basicSize: String(calc.noGo.basicSize), specLimitMax: String(calc.noGo.specLimitMax), specLimitMin: String(calc.noGo.specLimitMin), wearLimit: null },
            ];
          }
        }
        for (let idx = 0; idx < paramsToInsert.length; idx++) {
          const p = paramsToInsert[idx];
          await supabase.from("calib_job_parameters").insert({
            job_id: targetJobId,
            parameter_name: p.parameter,
            nominal_value: p.basicSize,
            spec_limit_max: p.specLimitMax,
            spec_limit_min: p.specLimitMin,
            wear_limit: p.wearLimit && p.wearLimit !== "-" ? p.wearLimit : null,
            unit: item.unit || "mm",
            display_order: idx + 1,
          });
        }
      }
    }

    setSaving(false);
    onSaved();
    onClose();
  };

  const f = "w-full border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary bg-white focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
  const l = "block text-xs font-semibold text-gray-800 mb-1";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-end bg-black/40" onClick={onClose}>
      <div
        className="h-full w-full max-w-lg bg-white shadow-2xl overflow-y-auto flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border flex items-center justify-between bg-white sticky top-0 z-10">
          <div className="flex items-center gap-2">
            <ClipboardCheck size={16} className="text-brand-orange" />
            <span className="text-sm font-semibold text-text-primary">Create Job Card</span>
          </div>
          <button onClick={onClose} className="text-text-muted hover:text-text-primary transition-colors">
            <X size={18} />
          </button>
        </div>

        {/* Pre-filled info banner */}
        <div className="px-5 py-3 bg-orange-50 border-b border-orange-100">
          <p className="text-xs font-medium text-[#c74e03]">Pre-filled from inward item</p>
          <p className="text-xs text-[#e85d04] mt-0.5">
            <strong>{item.gaugeName}</strong> · {item.identificationNo} · {bill.clientName}
          </p>
        </div>

        <div className="p-5 flex flex-col gap-4 flex-1">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2">{error}</div>
          )}

          {/* Read-only pre-filled fields */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={l}>Gauge Name</label>
              <input value={item.gaugeName} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
            <div>
              <label className={l}>Identification No.</label>
              <input value={item.identificationNo} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
            <div>
              <label className={l}>Client Name</label>
              <input value={bill.clientName} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
            <div>
              <label className={l}>DC No.</label>
              <input value={bill.clientDcNo} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
            <div>
              <label className={l}>Process</label>
              <input value={item.process} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
            <div>
              <label className={l}>Specification</label>
              <input value={item.specification} readOnly className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm bg-surface-muted text-text-secondary cursor-not-allowed" />
            </div>
          </div>

          <hr className="border-border" />

          {/* Editable job fields */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={l}>Lab ID <span className="text-red-500">*</span></label>
              <input value={labId} onChange={e => setLabId(e.target.value)} className={f} placeholder="VMC-2026-0001" />
            </div>
            <div>
              <label className={l}>Calibration Date</label>
              <input type="date" value={calibDate} onChange={e => setCalibDate(e.target.value)} className={f} />
            </div>
            <div>
              <label className={l}>Next Calib. Date</label>
              <input type="date" value={nextCalibDate} onChange={e => setNextCalibDate(e.target.value)} className={f} />
            </div>
            <div>
              <label className={l}>Certificate No.</label>
              <input value={certNo} onChange={e => setCertNo(e.target.value)} className={f} placeholder="VMC/2026/001" />
            </div>
            <div>
              <label className={l}>ULR No.</label>
              <input value={ulrNo} onChange={e => setUlrNo(e.target.value)} className={f} placeholder="C-0057..." />
            </div>
            <div>
              <label className={l}>Sr. No.</label>
              <input value={srNo} onChange={e => setSrNo(e.target.value)} className={f} />
            </div>
            <div>
              <label className={l}>Make</label>
              <input value={make} onChange={e => setMake(e.target.value)} className={f} />
            </div>
            <div>
              <label className={l}>Least Count (LC)</label>
              <input value={lc} onChange={e => setLc(e.target.value)} className={f} placeholder="0.001 mm" />
            </div>
            <div>
              <label className={l}>Calibrated By</label>
              <input value={calibratedBy} onChange={e => setCalibratedBy(e.target.value)} className={f} />
            </div>
            <div>
              <label className={l}>Approved By</label>
              <input value={approvedBy} onChange={e => setApprovedBy(e.target.value)} className={f} />
            </div>
          </div>

          <div>
            <label className={l}>Uncertainty (at 95.45%, k=2)</label>
            <input value={uncertainty} onChange={e => setUncertainty(e.target.value)} className={f} />
          </div>
          <div>
            <label className={l}>Calibration Temperature</label>
            <input value={calibTemp} onChange={e => setCalibTemp(e.target.value)} className={f} />
          </div>
          <div>
            <label className={l}>Condition of Gauge</label>
            <input value={conditionOfGauge} onChange={e => setConditionOfGauge(e.target.value)} className={f} />
          </div>
          <div>
            <label className={l}>Remark</label>
            <input value={remark} onChange={e => setRemark(e.target.value)} className={f} />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-6 pt-4 border-t border-border flex items-center gap-2 bg-white sticky bottom-0">
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-brand-orange text-white text-xs font-medium px-5 py-2 rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-1"
          >
            {saving ? "Saving..." : existingJobId ? "Update Job Card" : "Create Job Card"}
          </button>
          <button
            onClick={onClose}
            className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
