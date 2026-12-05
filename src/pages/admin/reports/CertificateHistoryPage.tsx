import { motion } from "motion/react";
import { useState, useEffect } from "react";
import { Search, Printer, Download, Mail } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "../../../lib/supabase";
import SendEmailModal from "../../../components/SendEmailModal";
import { sendEmail, certificateEmailHtml, fetchPartyEmail, escapeHtml } from "../../../lib/emailService";

interface Certificate {
  id: string;
  certNo: string;
  party: string;
  instrument: string;
  serialNo: string;
  calibDate: string;
  dueDate: string;
  technician: string;
  result: "pass" | "fail" | "conditional";
}

const RESULT_COLOR = {
  pass:        "bg-green-100 text-green-700",
  fail:        "bg-red-100 text-red-700",
  conditional: "bg-amber-100 text-amber-700",
};

import { buildCalibCertPdfDoc } from "../CalibrationStatusPage";

function generateCertPDFBase64(c: Certificate): string {
  const jobObj: any = {
    labId: c.certNo,
    name: c.instrument,
    identificationNo: c.serialNo,
    specification: "-",
    manuSr: c.serialNo,
    process: "-",
    dcNo: "-",
    dcDate: "-",
    calibDate: c.calibDate,
    nextCalibDate: c.dueDate,
    certNo: c.certNo,
    certIssueDate: c.calibDate,
    ulrNo: "-",
    srNo: c.serialNo,
    make: "-",
    lc: "-",
    refIsStd: "-",
    calibMethodUse: "-",
    toleranceMethod: "-",
    standardEquipment: [],
    clientName: c.party,
    clientAddress: "",
    conditionOfGauge: "Good",
    dateReceived: c.calibDate,
    traceability: "-",
    referenceStd: "-",
    calibTemp: "20 °C ± 1 °C",
    uncertainty: "-",
    calibLocation: "In Lab",
    observation: c.result.toUpperCase(),
    conformityStatement: "Conforms to specifications",
    remark: "-",
    calibratedBy: c.technician,
    approvedBy: c.technician,
    parameters: [],
    results: [],
  };
  const doc = buildCalibCertPdfDoc(jobObj);
  const dataUri = doc.output("datauristring");
  return dataUri.split(",")[1] ?? "";
}

function downloadCertPDF(c: Certificate) {
  const jobObj: any = {
    labId: c.certNo,
    name: c.instrument,
    identificationNo: c.serialNo,
    specification: "-",
    manuSr: c.serialNo,
    process: "-",
    dcNo: "-",
    dcDate: "-",
    calibDate: c.calibDate,
    nextCalibDate: c.dueDate,
    certNo: c.certNo,
    certIssueDate: c.calibDate,
    ulrNo: "-",
    srNo: c.serialNo,
    make: "-",
    lc: "-",
    refIsStd: "-",
    calibMethodUse: "-",
    toleranceMethod: "-",
    standardEquipment: [],
    clientName: c.party,
    clientAddress: "",
    conditionOfGauge: "Good",
    dateReceived: c.calibDate,
    traceability: "-",
    referenceStd: "-",
    calibTemp: "20 °C ± 1 °C",
    uncertainty: "-",
    calibLocation: "In Lab",
    observation: c.result.toUpperCase(),
    conformityStatement: "Conforms to specifications",
    remark: "-",
    calibratedBy: c.technician,
    approvedBy: c.technician,
    parameters: [],
    results: [],
  };
  const doc = buildCalibCertPdfDoc(jobObj);
  doc.save(`Certificate_${c.certNo.replace(/\//g, "-")}.pdf`);
}

function printCert(c: Certificate) {
  const safeCertNo = escapeHtml(c.certNo);
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.write(`<!DOCTYPE html><html><head><title>Certificate ${safeCertNo}</title>
    <style>body{font-family:sans-serif;padding:30px;max-width:700px;margin:0 auto}
    h2{text-align:center}table{width:100%;border-collapse:collapse;margin-top:20px}
    td{padding:8px 12px;border:1px solid #ccc}td:first-child{font-weight:bold;width:40%}
    .result{font-weight:bold;color:${c.result === "pass" ? "green" : c.result === "fail" ? "red" : "orange"}}
    @media print{@page{margin:1cm}}</style></head><body>
    <h2>VIKRAMADITYA METROLOGY CENTRE LLP</h2>
    <p style="text-align:center;font-size:12px">Plot No. A-15/1, Near Ultratech MIDC Shiroli (P), Kolhapur 416122</p>
    <h3 style="text-align:center">Calibration Certificate: ${safeCertNo}</h3>
    <table>
      <tr><td>Party / Client</td><td>${escapeHtml(c.party)}</td></tr>
      <tr><td>Instrument</td><td>${escapeHtml(c.instrument)}</td></tr>
      <tr><td>Serial No.</td><td>${escapeHtml(c.serialNo)}</td></tr>
      <tr><td>Calibration Date</td><td>${escapeHtml(c.calibDate)}</td></tr>
      <tr><td>Next Due Date</td><td>${escapeHtml(c.dueDate)}</td></tr>
      <tr><td>Calibrated By</td><td>${escapeHtml(c.technician)}</td></tr>
      <tr><td>Result</td><td class="result">${escapeHtml(c.result.toUpperCase())}</td></tr>
    </table>
    </body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 400);
}

export default function CertificateHistoryPage() {
  const [certs,   setCerts]   = useState<Certificate[]>([]);
  const [search,  setSearch]  = useState("");
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const [emailCert, setEmailCert] = useState<Certificate | null>(null);
  const [emailPartyAddress, setEmailPartyAddress] = useState("");

  useEffect(() => {
    const fetchCerts = async () => {
      setLoading(true);
      setError(null);
      const [{ data, error: err }, { data: empData }] = await Promise.all([
        supabase.from("calib_jobs").select("*, parties(id, name, email)").eq("status", "generated"),
        supabase.from("employees").select("id, name"),
      ]);
      const empMap: Record<string, string> = {};
      (empData ?? []).forEach((e: any) => { empMap[e.id] = e.name; });

      if (err) {
        setError(err.message);
      } else {
        setCerts(
          (data ?? []).map((r: any) => {
            const rawRes = String(r.overall_result || "").toLowerCase();
            const conf = String(r.conformity_statement || "").toLowerCase();
            let result: "pass" | "fail" | "conditional" = "pass";
            if (rawRes === "fail" || conf.includes("does not conform") || conf.includes("out of specification")) {
              result = "fail";
            } else if (rawRes === "wear" || rawRes === "conditional" || conf.includes("wear")) {
              result = "conditional";
            }
            return {
              id:         String(r.id),
              certNo:     r.cert_no ?? "",
              party:      r.parties?.name ?? r.client_name ?? "",
              instrument: r.name ?? "",
              serialNo:   r.identification_no ?? "",
              calibDate:  r.calib_date ?? "",
              dueDate:    r.next_calib_date ?? "",
              technician: empMap[r.calibrated_by_id] ?? r.calibrated_by ?? "",
              result,
            };
          })
        );
      }
      setLoading(false);
    };
    fetchCerts();
  }, []);

  const handleOpenEmail = async (c: Certificate) => {
    setEmailCert(c);
    const pEmail = await fetchPartyEmail(c.party);
    setEmailPartyAddress(pEmail);
  };

  const handleSendEmail = async (targetEmail: string) => {
    if (!emailCert) return;
    const pdfBase64 = generateCertPDFBase64(emailCert);
    await sendEmail({
      to: targetEmail,
      subject: `Calibration Certificate: ${emailCert.certNo} - ${emailCert.instrument}`,
      html: certificateEmailHtml({
        clientName: emailCert.party || "Valued Client",
        gaugeName: emailCert.instrument,
        labId: emailCert.serialNo || emailCert.id,
        certNo: emailCert.certNo,
        calibDate: emailCert.calibDate,
        nextCalibDate: emailCert.dueDate,
        labName: "Vikramaditya Metrology Centre LLP",
      }),
      pdfBase64,
      pdfName: `Certificate_${emailCert.certNo.replace(/\//g, "-")}.pdf`,
    });
  };

  const filtered = certs.filter(c =>
    [c.certNo, c.party, c.instrument, c.serialNo].some(v => v.toLowerCase().includes(search.toLowerCase()))
  );

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-6 h-6 border-2 border-brand-orange border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6">

      <div>
        <h1 className="text-lg font-semibold text-text-primary">Certificate History</h1>
        <p className="text-xs text-text-secondary mt-0.5">All calibration certificates issued — searchable, printable and emailable</p>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-3 py-2.5 mb-4">{error}</div>}

      <div className="bg-white rounded-xl border border-border shadow-sm">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-text-primary">Certificates</h2>
            <p className="text-xs text-text-secondary mt-0.5">{filtered.length} records</p>
          </div>
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              className="border border-gray-300 rounded-md text-xs pl-8 pr-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-brand-orange w-44"
              placeholder="Search certificates..." />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[900px]">
            <thead className="bg-surface-muted border-b border-border">
              <tr>
                {["Cert. No.","Party","Instrument","Serial No.","Calib. Date","Next Due","Technician","Result",""].map((h, i) => (
                  <th key={i} className="px-4 py-2.5 text-xs font-medium text-text-secondary border-r border-border last:border-r-0">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map(c => (
                <tr key={c.id} className="hover:bg-surface-subtle transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-brand-orange border-r border-border">{c.certNo}</td>
                  <td className="px-4 py-3 font-medium text-text-primary border-r border-border">{c.party}</td>
                  <td className="px-4 py-3 text-text-primary border-r border-border">{c.instrument}</td>
                  <td className="px-4 py-3 font-mono text-text-secondary border-r border-border">{c.serialNo}</td>
                  <td className="px-4 py-3 text-text-secondary border-r border-border">{c.calibDate}</td>
                  <td className="px-4 py-3 text-text-secondary border-r border-border">{c.dueDate}</td>
                  <td className="px-4 py-3 text-text-secondary border-r border-border">{c.technician}</td>
                  <td className="px-4 py-3 border-r border-border">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${RESULT_COLOR[c.result]}`}>{c.result}</span>
                  </td>
                  <td className="px-4 py-3 flex items-center gap-2">
                    <button onClick={() => printCert(c)} className="text-xs text-text-secondary hover:text-brand-orange transition-colors flex items-center gap-1" title="Print">
                      <Printer size={13} /> Print
                    </button>
                    <button onClick={() => downloadCertPDF(c)} className="text-xs text-text-secondary hover:text-brand-orange transition-colors flex items-center gap-1" title="Download PDF">
                      <Download size={13} /> PDF
                    </button>
                    <button onClick={() => handleOpenEmail(c)} className="text-xs text-brand-orange hover:underline transition-colors flex items-center gap-1" title="Email Certificate">
                      <Mail size={13} /> Email
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {emailCert && (
        <SendEmailModal
          defaultEmail={emailPartyAddress}
          subject={`Calibration Certificate ${emailCert.certNo}`}
          previewName={`Certificate ${emailCert.certNo}`}
          onSend={handleSendEmail}
          onClose={() => setEmailCert(null)}
        />
      )}
    </motion.div>
  );
}
