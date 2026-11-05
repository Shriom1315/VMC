import React from "react";
import { X, Printer } from "lucide-react";
import { InwardBill, InwardItem } from "./types";

interface Props {
  bill: InwardBill;
  items: InwardItem[];
  selectedItem?: InwardItem | null; // if provided, prints only this single item tag; if null, prints all items
  onClose: () => void;
}

export default function GaugeTagModal({ bill, items, selectedItem, onClose }: Props) {
  const itemsToPrint = selectedItem ? [selectedItem] : items;

  // Calculate Next Due Date from Inward Date + Frequency
  const calculateDueDate = (inwardDateStr: string, freqStr: string): string => {
    if (!inwardDateStr) return "—";
    const date = new Date(inwardDateStr);
    if (isNaN(date.getTime())) return inwardDateStr;

    const lower = (freqStr || "").toLowerCase();
    let monthsToAdd = 12; // default 1 year
    const match = lower.match(/(\d+)\s*(mon|m|yr|year)/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (match[2].startsWith("yr") || match[2].startsWith("year")) {
        monthsToAdd = val * 12;
      } else {
        monthsToAdd = val;
      }
    } else if (lower.includes("6")) {
      monthsToAdd = 6;
    } else if (lower.includes("3")) {
      monthsToAdd = 3;
    } else if (lower.includes("2")) {
      monthsToAdd = 24;
    }

    date.setMonth(date.getMonth() + monthsToAdd);
    return date.toISOString().split("T")[0].split("-").reverse().join("/");
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";
    const parts = dateStr.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dateStr;
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      {/* Dialog box */}
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full overflow-hidden border border-border flex flex-col max-h-[90vh]">
        {/* Header - Hidden in Print */}
        <div className="print:hidden px-5 py-4 border-b border-border flex items-center justify-between bg-surface-subtle">
          <div>
            <h3 className="text-sm font-bold text-text-primary">
              {selectedItem ? `Gauge Tag Sticker: ${selectedItem.labId || selectedItem.identificationNo}` : `Batch Tag Stickers (${itemsToPrint.length} Items)`}
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              Standard 2" × 1" (50mm × 25mm) thermal calibration label format
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="bg-brand-orange text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print Sticker{itemsToPrint.length > 1 ? "s" : ""}
            </button>
            <button
              onClick={onClose}
              className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-muted transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Stickers Content */}
        <div className="p-6 overflow-y-auto flex-1 bg-surface-muted/30">
          <div className="flex flex-wrap gap-4 justify-center print:block print:p-0">
            {itemsToPrint.map((item, idx) => {
              const calDate = formatDate(bill.inwardDate || new Date().toISOString().split("T")[0]);
              const dueDate = calculateDueDate(bill.inwardDate, item.calibFrequency);
              const labIdDisplay = item.labId || item.id;

              return (
                <div
                  key={item.id || idx}
                  className="bg-white border-2 border-black rounded p-2 shadow-sm print:shadow-none print:border-black print:m-0 print:mb-2 print:break-inside-avoid"
                  style={{
                    width: "240px",
                    height: "125px",
                    fontFamily: "Arial, Helvetica, sans-serif",
                    pageBreakInside: "avoid"
                  }}
                >
                  {/* Company Name */}
                  <div className="text-center font-bold text-[10px] tracking-tight border-b border-black pb-0.5 leading-tight">
                    VIKRAMADITYA METROLOGY CENTRE
                  </div>

                  {/* Body grid */}
                  <div className="mt-1 text-[9px] leading-tight space-y-0.5">
                    <div className="flex justify-between items-center bg-gray-100 px-1 py-0.5 border border-gray-300">
                      <span className="font-bold text-[10px]">LAB ID:</span>
                      <span className="font-mono font-bold text-[11px] text-black">{labIdDisplay}</span>
                    </div>

                    <div className="flex justify-between items-center px-0.5 pt-0.5">
                      <span className="font-semibold text-gray-700">ID NO:</span>
                      <span className="font-mono font-bold text-[9px] truncate max-w-[150px]">
                        {item.identificationNo || "—"}
                      </span>
                    </div>

                    <div className="flex justify-between items-center px-0.5">
                      <span className="font-semibold text-gray-700">MAKE:</span>
                      <span className="font-medium truncate max-w-[150px]">{item.make || "—"}</span>
                    </div>

                    <div className="flex justify-between items-center border-t border-dashed border-gray-400 pt-0.5 px-0.5">
                      <div>
                        <span className="font-semibold text-[8px] text-gray-600 block">CAL. DT</span>
                        <span className="font-bold text-[9px]">{calDate}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-[8px] text-gray-600 block">NEXT DUE</span>
                        <span className="font-bold text-[9px] text-blue-900">{dueDate}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer info - Hidden in Print */}
        <div className="print:hidden px-5 py-3 border-t border-border bg-white flex justify-between items-center text-xs text-text-muted">
          <span>Sticker dimensions: 50mm × 25mm</span>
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

