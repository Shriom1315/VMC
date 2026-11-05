import React from "react";
import { X, Printer } from "lucide-react";
import { InwardBill, InwardItem } from "./types";
import CalibDatasheet from "../admin/calib/CalibDatasheet";
import { CalibJob } from "../admin/CalibrationStatusPage";

interface Props {
  bill: InwardBill;
  item: InwardItem;
  clientAddress?: string;
  onClose: () => void;
}

export default function InwardDatasheetModal({ bill, item, clientAddress = "", onClose }: Props) {
  // Construct a CalibJob from InwardBill + InwardItem
  const job: CalibJob = {
    labId: item.labId || item.id,
    name: item.gaugeName || "Gauge",
    identificationNo: item.identificationNo || "—",
    specification: item.specification || (item.size ? `${item.size} mm` : "—"),
    manuSr: item.manuSrNo || "—",
    process: item.process || "Calibration",
    dcNo: bill.clientDcNo || "—",
    dcDate: bill.clientDcDate || "—",
    calibDate: bill.inwardDate || new Date().toISOString().split("T")[0],
    nextCalibDate: "—",
    certNo: `VMC-${item.labId || item.id}`,
    certIssueDate: "",
    ulrNo: "—",
    srNo: item.manuSrNo || "—",
    make: item.make || "—",
    lc: item.unit === "mm" ? "0.001 mm" : "0.0001 in",
    refIsStd: "IS-3455",
    calibMethodUse: item.method || "VMC/P/09",
    toleranceMethod: item.method || "Tolerance Method",
    standardEquipment: ["SLIP GAUGE BOX", "LONG SLIP GAUGE BOX", "CALIPER CHECKER"],
    clientName: bill.clientName || "—",
    clientAddress: clientAddress || bill.deliveryTo || "MIDC Shiroli, Kolhapur",
    conditionOfGauge: item.gaugeCondition || "Visually Ok",
    dateReceived: bill.receiveDate || bill.inwardDate,
    traceability: "Traceable to National Standards through NABL Lab",
    referenceStd: "IS-3455",
    calibTemp: "20°C ± 2°C & Humidity 40 to 60 % Rh.",
    uncertainty: "± 1 μm.",
    calibLocation: item.calibLocation || "Permanent Facility",
    observation: "All size in mm",
    conformityStatement: "Within specified limit",
    remark: "Calibration observation recording sheet",
    calibratedBy: bill.labAuthorizedPerson || "Lab Technician",
    approvedBy: "Quality Manager",
    parameters: (item.parameters || []).map(p => ({
      parameter: p.parameter,
      basicSize: parseFloat(p.basicSize) || 0,
      specLimitMax: parseFloat(p.specLimitMax) || 0,
      specLimitMin: parseFloat(p.specLimitMin) || 0,
      wearLimit: p.wearLimit ? parseFloat(p.wearLimit) : null,
    })),
    results: [
      { parameter: "Go", row: "A", x1: 0, x2: 0, x3: 0, avg: 0 },
      { parameter: "Go", row: "B", x1: 0, x2: 0, x3: 0, avg: 0 },
      { parameter: "No Go", row: "A", x1: 0, x2: 0, x3: 0, avg: 0 },
      { parameter: "No Go", row: "B", x1: 0, x2: 0, x3: 0, avg: 0 },
    ],
    typeAReadings: { x1: 0, x2: 0, x3: 0, avg: 0, stdDev: 0 },
    stdDevNote: "Std. dev. readings At (No Go - B)",
    status: "pending",
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full overflow-hidden border border-border flex flex-col max-h-[92vh]">
        {/* Header - Hidden in Print */}
        <div className="print:hidden px-6 py-4 border-b border-border flex items-center justify-between bg-surface-subtle">
          <div>
            <h3 className="text-base font-bold text-text-primary">
              Observation Data Sheet — Lab ID: {item.labId || item.id}
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Printable workbench datasheet for calibration observations
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="bg-brand-orange text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print Datasheet
            </button>
            <button
              onClick={onClose}
              className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-muted transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Datasheet Document Content */}
        <div className="p-6 overflow-y-auto flex-1 bg-surface-muted/20 print:p-0 print:bg-white">
          <div className="bg-white p-4 shadow-sm border border-gray-200 rounded-lg print:border-none print:shadow-none print:p-0">
            <CalibDatasheet job={job} />
          </div>
        </div>

        {/* Footer info - Hidden in Print */}
        <div className="print:hidden px-6 py-3 border-t border-border bg-white flex justify-between items-center text-xs text-text-muted">
          <span>Vikramaditya Metrology Centre Calibration Observation Sheet</span>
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

