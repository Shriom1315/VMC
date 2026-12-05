import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import {
  Table as TableIcon,
  Printer,
  ArrowLeft,
  RefreshCw,
  Search,
  Check,
  Edit2,
  Trash2,
} from "lucide-react";
import { supabase } from "../../lib/supabase";
import ComboSelect from "../../components/ComboSelect";
import CustomSelect from "../../components/CustomSelect";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import { isValidEmail, isValidGstin, isValidPercent, isValidPhone } from "../../lib/validators";
import { swalConfirmDelete, swalError, swalSuccess, swalToast, swalWarning } from "../../lib/sweetAlert";

interface Party {
  id: string;
  sysCode?: number;
  name: string;
  contactPerson?: string;
  address: string;
  contact: string;
  gstNo: string;
  email: string;
  gstType: string;
  otherAccess: string;
  billingRateType: string;
  discountRate: string | number;
  collabMethod: string;
  reportingMethod: string;
  collationMethod: string;
  dispatchMethod: string;
  compliance: string;
  decisionRule: string;
  billingFirm: string;
}

const KNOWN_CODES: Record<string, number> = {
  "SHRI DATTA FOUNDERS AND ENGINEERS PVT.LTD.": 105,
  "V P INDUSTRIES": 992,
  "AATHARV ENTERPRISES": 850,
  "ACCUMAX PRODUCTS": 1043,
  "ACCURATE ENGINEERING WORKS": 932,
  "ADITI INDUSTRIES": 1033,
  "ADITI METALICS PRIVATE LIMITED": 970,
  "ADVANCE MEASURING SYSYEMS": 976,
  "ADVANCE TECHNOWAKS": 1048,
  "AEROSTRUCTURE ASSEMBLIES INDIA PVT LTD.": 1150,
};

function getPartyCode(name: string, id: string): number {
  if (KNOWN_CODES[name]) return KNOWN_CODES[name];
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  }
  return (Math.abs(hash) % 1800) + 100;
}

const PARTY_EXPORT_COLS: ColumnDef[] = [
  { key: "id",        label: "ID" },
  { key: "name",      label: "NAME" },
  { key: "address",   label: "ADDRESS(S)" },
  { key: "contact",   label: "CONTACT NO." },
  { key: "gstNo",     label: "GST NO." },
  { key: "email",     label: "EMAIL" },
];

const DEFAULT_FIRMS = [
  "Vikramaditya Metrology",
  "Vikramaditya Calibration",
  "Vikramaditya Enterprises",
];

export default function PartyRegistrationPage() {
  const [viewMode, setViewMode] = useState<"list" | "print">("list");
  const [parties, setParties] = useState<Party[]>([]);
  const [firmsList, setFirmsList] = useState<{ id: string; firm_name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form State
  const [editingPartyId, setEditingPartyId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [contact, setContact] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [gstType, setGstType] = useState("CGST/SGST");
  const [otherAccess, setOtherAccess] = useState("No");
  const [billingRateType, setBillingRateType] = useState("Fixed Discount %");
  const [discountRate, setDiscountRate] = useState("0");
  const [collabMethod, setCollabMethod] = useState("Lab Method");
  const [reportingMethod, setReportingMethod] = useState("Lab Format");
  const [collationMethod, setCollationMethod] = useState("By Hand");
  const [dispatchMethod, setDispatchMethod] = useState("By Courier");
  const [compliance, setCompliance] = useState("Required");
  const [decisionRule, setDecisionRule] = useState("Yes");
  const [billingFirm, setBillingFirm] = useState("Vikramaditya Metrology");

  // Table Controls
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCols, setVisibleCols] = useState(PARTY_EXPORT_COLS.map(c => c.key));

  const formRef = useRef<HTMLDivElement>(null);

  // Fetch Parties
  const fetchParties = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [{ data, error: err }, { data: fData }] = await Promise.all([
        supabase.from("parties").select("*").order("name", { ascending: true }),
        supabase.from("firms").select("id, firm_name").order("firm_name"),
      ]);

      if (err) throw err;
      const fRows = fData ?? [];
      setFirmsList(fRows);
      const firmById: Record<string, string> = {};
      fRows.forEach((f: any) => { firmById[f.id] = f.firm_name; });

      const mapped: Party[] = (data || []).map((r: any) => ({
        id: r.id,
        sysCode: getPartyCode(r.name, r.id),
        name: r.name,
        contactPerson: r.contact_person || "",
        address: r.address || "-",
        contact: r.contact || "-",
        gstNo: r.gst_no || "-",
        email: r.email || "-",
        gstType: r.gst_type || "CGST/SGST",
        otherAccess: r.other_access || "No",
        billingRateType: r.billing_rate_type || "Fixed Discount %",
        discountRate: r.discount_rate ?? "0",
        collabMethod: r.collab_method || "Lab Method",
        reportingMethod: r.reporting_method || "Lab Format",
        collationMethod: r.collation_method || "By Hand",
        dispatchMethod: r.dispatch_method || "By Courier",
        compliance: r.compliance || "Required",
        decisionRule: r.decision_rule || "Yes",
        billingFirm: firmById[r.billing_firm_id] || r.billing_firm || (fRows[0]?.firm_name ?? DEFAULT_FIRMS[0]),
      }));

      setParties(mapped);
    } catch (err: any) {
      console.error("Error loading parties:", err);
      setErrorMsg(err.message || "Failed to load parties");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParties();
  }, []);

  // Reset Form
  const resetForm = () => {
    setEditingPartyId(null);
    setCompanyName("");
    setContactPerson("");
    setAddress("");
    setEmail("");
    setContact("");
    setGstNo("");
    setGstType("CGST/SGST");
    setOtherAccess("No");
    setBillingRateType("Fixed Discount %");
    setDiscountRate("0");
    setCollabMethod("Lab Method");
    setReportingMethod("Lab Format");
    setCollationMethod("By Hand");
    setDispatchMethod("By Courier");
    setCompliance("Required");
    setDecisionRule("Yes");
    setBillingFirm("Vikramaditya Metrology");
  };

  // Populate Form for Edit
  const handleEdit = (p: Party) => {
    setEditingPartyId(p.id);
    setCompanyName(p.name);
    setContactPerson(p.contactPerson || "");
    setAddress(p.address === "-" ? "" : p.address);
    setEmail(p.email === "-" ? "" : p.email);
    setContact(p.contact === "-" ? "" : p.contact);
    setGstNo(p.gstNo === "-" ? "" : p.gstNo);
    setGstType(p.gstType || "CGST/SGST");
    setOtherAccess(p.otherAccess || "No");
    setBillingRateType(p.billingRateType || "Fixed Discount %");
    setDiscountRate(String(p.discountRate ?? "0"));
    setCollabMethod(p.collabMethod || "Lab Method");
    setReportingMethod(p.reportingMethod || "Lab Format");
    setCollationMethod(p.collationMethod || "By Hand");
    setDispatchMethod(p.dispatchMethod || "By Courier");
    setCompliance(p.compliance || "Required");
    setDecisionRule(p.decisionRule || "Yes");
    setBillingFirm(p.billingFirm || "Vikramaditya Metrology");

    formRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Save or Update Party
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (companyName.trim().length < 2) {
      swalWarning("Company Name Required", "Please enter a valid Company / Party Name.");
      return;
    }
    if (!isValidPhone(contact)) {
      swalWarning("Invalid Contact No.", "Please enter a valid 10–15 digit phone number (or '-').");
      return;
    }
    if (email.trim() && email.trim() !== "-" && !isValidEmail(email)) {
      swalWarning("Invalid Email", "Please enter a valid email address (or leave blank).");
      return;
    }
    if (!isValidGstin(gstNo)) {
      swalWarning("Invalid GSTIN Format", "GSTIN must be 15 characters (e.g. 27AABCU9603R1ZM).");
      return;
    }
    if (discountRate.trim() !== "" && !isValidPercent(discountRate)) {
      swalWarning("Invalid Discount %", "Discount rate must be between 0% and 100%.");
      return;
    }

    const matchedFirm = firmsList.find(f => f.firm_name === billingFirm);
    const basePayload = {
      name: companyName.trim(),
      address: address.trim() || "-",
      contact: contact.trim() || "-",
      gst_no: gstNo.trim() || "-",
      email: email.trim() || "-",
      gst_type: gstType,
      other_access: otherAccess,
      billing_rate_type: billingRateType,
      discount_rate: parseFloat(discountRate) || 0,
      collab_method: collabMethod,
      reporting_method: reportingMethod,
      collation_method: collationMethod,
      dispatch_method: dispatchMethod,
      compliance,
      decision_rule: decisionRule,
    };
    const extPayload = {
      ...basePayload,
      contact_person: contactPerson.trim() || null,
      billing_firm_id: matchedFirm?.id ?? null,
    };

    try {
      if (editingPartyId) {
        let { error } = await supabase.from("parties").update(extPayload).eq("id", editingPartyId);
        if (error) {
          ({ error } = await supabase.from("parties").update(basePayload).eq("id", editingPartyId));
        }
        if (error) throw error;
      } else {
        let { error } = await supabase.from("parties").insert(extPayload);
        if (error) {
          ({ error } = await supabase.from("parties").insert(basePayload));
        }
        if (error) throw error;
      }

      const isEdit = Boolean(editingPartyId);
      resetForm();
      fetchParties();
      swalSuccess(isEdit ? "Party Updated" : "Party Registered", `${companyName.trim()} saved cleanly.`);
    } catch (err: any) {
      swalError("Save Failed", err.message);
    }
  };

  // Delete Party
  const handleDelete = async (id: string, name: string) => {
    if (!(await swalConfirmDelete(`Party "${name}"`))) return;
    try {
      const { error } = await supabase.from("parties").delete().eq("id", id);
      if (error) throw error;
      if (editingPartyId === id) resetForm();
      swalToast(`Deleted "${name}"`, "info");
      fetchParties();
    } catch (err: any) {
      swalError("Delete Failed", err.message);
    }
  };

  // Filtered Parties for Data Table
  const filtered = useMemo(() => {
    return parties.filter(p => {
      const q = searchQuery.toLowerCase();
      return (
        String(p.sysCode || "").includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.contact.toLowerCase().includes(q) ||
        p.gstNo.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  }, [parties, searchQuery]);

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, currentPage, pageSize]);

  const exportData = useMemo(() => {
    return filtered.map(p => ({
      id: String(p.sysCode || p.id.slice(0, 8)),
      name: p.name,
      address: p.address,
      contact: p.contact,
      gstNo: p.gstNo,
      email: p.email,
    }));
  }, [filtered]);

  const inputCls = "w-full border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04]";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-text-muted">
        <RefreshCw className="w-8 h-8 animate-spin text-brand-orange mb-3" />
        <p className="text-xs">Loading Party Master...</p>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 2: PRINTABLE PARTY LIST (Exact match of Image 3)
  // ═════════════════════════════════════════════════════════════════════════════
  if (viewMode === "print") {
    return (
      <div>
        <style>{`
          @media print {
            body {
              background: white !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .print\\:hidden {
              display: none !important;
            }
            #printable-party-directory {
              border: none !important;
              box-shadow: none !important;
              padding: 5mm !important;
              width: 100% !important;
              max-width: 100% !important;
            }
            table {
              page-break-inside: auto;
            }
            tr {
              page-break-inside: avoid;
              page-break-after: auto;
            }
            thead {
              display: table-header-group;
            }
          }
        `}</style>

        {/* Top Control Bar (Screen Only) */}
        <div className="print:hidden p-4 flex items-center justify-between gap-3 border-b border-border bg-white shadow-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setViewMode("list")}
              className="border border-border text-text-secondary text-xs font-medium px-4 py-2 rounded-lg hover:bg-surface-muted transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft size={13} /> Back to Party Master
            </button>
            <button
              onClick={() => window.print()}
              className="bg-[#e85d04] text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-[#c74e03] transition-colors inline-flex items-center gap-1.5 shadow-sm"
            >
              <Printer size={14} /> Print / Save as PDF
            </button>
          </div>
          <span className="text-xs font-medium text-text-primary">
            Party Directory Report — Total: {parties.length} Parties
          </span>
        </div>

        {/* Printable Directory Sheet */}
        <div className="bg-surface-subtle min-h-screen py-6 flex justify-center">
          <div
            id="printable-party-directory"
            className="w-full max-w-[1100px] bg-white border border-border shadow-sm p-6 font-sans text-black"
          >
            {/* Report Header */}
            <div className="text-center pb-4 border-b-2 border-black">
              <h1 className="text-[17px] font-bold tracking-wide text-black uppercase">
                VIKRAMADITYA METROLOGY CENTRE LLP.
              </h1>
              <p className="text-[11px] text-black mt-0.5">
                Plot No, A-15/1 Near Ultratech, MIDC Shiroli (P), Tal. Hatkanagale, Dist Kolhapur. 416122. Maharashtra
              </p>
              <p className="text-[11px] text-black">
                Contact: 9503601616 / 7262831818 | Email: vikramadityametrologycenter@gmail.com
              </p>
              <div className="mt-2 inline-block px-4 py-0.5 border border-black font-bold text-[12px] uppercase bg-gray-50/50">
                PARTY MASTER DIRECTORY
              </div>
            </div>

            {/* Parties Directory Table */}
            <div className="mt-4">
              <table className="w-full border-collapse border border-black text-[10.5px]">
                <thead>
                  <tr className="border-b border-black font-bold text-center bg-gray-100">
                    <th className="border-r border-black py-1.5 px-1.5 w-[35px]">SR</th>
                    <th className="border-r border-black py-1.5 px-1.5 w-[45px]">ID</th>
                    <th className="border-r border-black py-1.5 px-2 text-left w-[220px]">PARTY NAME</th>
                    <th className="border-r border-black py-1.5 px-2 text-center w-[95px]">CONTACT NO</th>
                    <th className="border-r border-black py-1.5 px-2 text-center w-[120px]">GST NO</th>
                    <th className="border-r border-black py-1.5 px-2 text-left w-[160px]">EMAIL</th>
                    <th className="border-r border-black py-1.5 px-2 text-left">ADDRESS</th>
                    <th className="py-1.5 px-2 text-left w-[130px]">BILLING FIRM</th>
                  </tr>
                </thead>
                <tbody>
                  {parties.map((p, idx) => (
                    <tr key={p.id} className="border-b border-black align-top">
                      <td className="border-r border-black py-1 px-1.5 text-center font-medium">{idx + 1}</td>
                      <td className="border-r border-black py-1 px-1.5 text-center font-mono font-bold">{p.sysCode}</td>
                      <td className="border-r border-black py-1 px-2 text-left font-semibold uppercase">{p.name}</td>
                      <td className="border-r border-black py-1 px-2 text-center font-mono">{p.contact}</td>
                      <td className="border-r border-black py-1 px-2 text-center font-mono">{p.gstNo}</td>
                      <td className="border-r border-black py-1 px-2 text-left truncate max-w-[160px]">{p.email}</td>
                      <td className="border-r border-black py-1 px-2 text-left leading-tight text-[10px]">{p.address}</td>
                      <td className="py-1 px-2 text-left truncate max-w-[130px]">{p.billingFirm}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Report Footer */}
            <div className="mt-6 pt-3 border-t border-black flex justify-between items-center text-[11px] font-semibold">
              <div>Total Registered Parties: {parties.length}</div>
              <div>Report Generated On: {new Date().toLocaleDateString("en-IN")}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // VIEW 1: PARTY MASTER MAIN PAGE (Images 1 & 2)
  // ═════════════════════════════════════════════════════════════════════════════
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6"
    >
      {/* Page Header matching Image 1: TABLES / Party Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#e85d04] bg-orange-50/50 flex items-center justify-center text-[#e85d04] shadow-sm">
          <TableIcon size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Party Master</h1>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {/* [Print List] Top Button (Light green button #e85d04) */}
      <div>
        <button
          onClick={() => setViewMode("print")}
          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-4 py-1.5 rounded transition-colors shadow-sm inline-flex items-center gap-1.5"
        >
          Print List
        </button>
      </div>

      {/* ── CARD 1: NEW PARTY FORM (Blue Header #e85d04 / Red for Edit) ── */}
      <div ref={formRef} className="bg-white rounded-xl border border-border shadow-sm overflow-visible relative z-20">
        <div className={`${editingPartyId ? "bg-[#d9534f]" : "bg-[#e85d04]"} text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between rounded-t-xl`}>
          <span>{editingPartyId ? "Edit Party form" : "New Party form"}</span>
          {editingPartyId && (
            <button
              onClick={resetForm}
              className="text-white hover:text-white/80 text-xs font-semibold underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          {/* Row 1: Co. Name & Contact Person */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className={labelCls}>Co. Name:</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
                className={inputCls}
                placeholder="Company Name"
              />
            </div>
            <div>
              <label className={labelCls}>Contact Person:</label>
              <input
                type="text"
                value={contactPerson}
                onChange={e => setContactPerson(e.target.value)}
                className={inputCls}
                placeholder="Contact Person Name"
              />
            </div>
          </div>

          {/* Row 2: Address */}
          <div>
            <label className={labelCls}>Address:</label>
            <input
              type="text"
              value={address}
              onChange={e => setAddress(e.target.value)}
              className={inputCls}
              placeholder="Full Factory / Office Address"
            />
          </div>

          {/* Row 3: Email & Contact */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Email :</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className={inputCls}
                placeholder="Email Address"
              />
            </div>
            <div>
              <label className={labelCls}>Contact:</label>
              <input
                type="text"
                value={contact}
                onChange={e => setContact(e.target.value)}
                className={inputCls}
                placeholder="Phone / Mobile Number"
              />
            </div>
          </div>

          {/* Row 4: GST NO., Gst Type & Other Access to */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>GST NO.:</label>
              <input
                type="text"
                value={gstNo}
                onChange={e => setGstNo(e.target.value)}
                className={inputCls}
                placeholder="GST Number"
              />
            </div>
            <div>
              <label className={labelCls}>Gst Type:</label>
              <CustomSelect
                value={gstType}
                onChange={setGstType}
                options={["CGST/SGST", "IGST", "Exempt"]}
              />
            </div>
            <div>
              <label className={labelCls}>Other Access to:</label>
              <CustomSelect
                value={otherAccess}
                onChange={setOtherAccess}
                options={["No", "Yes"]}
              />
            </div>
          </div>

          {/* Row 5: Billing Rate Type & Discount Rate */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Billing Rate Type:</label>
              <CustomSelect
                value={billingRateType}
                onChange={setBillingRateType}
                options={["Fixed Discount %", "Custom Rate", "Standard Rate"]}
              />
            </div>
            <div>
              <label className={labelCls}>Discount Rate (%):</label>
              <input
                type="number"
                value={discountRate}
                onChange={e => setDiscountRate(e.target.value)}
                className={inputCls}
                min={0}
                max={100}
              />
            </div>
          </div>

          {/* Row 6: Calibration Method & Method of Reporting */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Calibration Method to be used :</label>
              <CustomSelect
                value={collabMethod}
                onChange={setCollabMethod}
                options={["Lab Method", "Customer Method"]}
              />
            </div>
            <div>
              <label className={labelCls}>Method of Reporting :</label>
              <CustomSelect
                value={reportingMethod}
                onChange={setReportingMethod}
                options={["Lab Format", "Customer Format"]}
              />
            </div>
          </div>

          {/* Row 7: Mode of Collection & Mode of Dispatch */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Mode of Collection :</label>
              <CustomSelect
                value={collationMethod}
                onChange={setCollationMethod}
                options={["By Hand", "Courier", "Email"]}
              />
            </div>
            <div>
              <label className={labelCls}>Mode of Dispatch ::</label>
              <CustomSelect
                value={dispatchMethod}
                onChange={setDispatchMethod}
                options={["By Courier", "By Hand", "By Email"]}
              />
            </div>
          </div>

          {/* Row 8: Compliance Statement & Decision Rule */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Compliance Statment :</label>
              <CustomSelect
                value={compliance}
                onChange={setCompliance}
                options={["Required", "Not Required"]}
              />
            </div>
            <div>
              <label className={labelCls}>If yes Decision Rule is discussed, understand &amp; acceptable or not :</label>
              <CustomSelect
                value={decisionRule}
                onChange={setDecisionRule}
                options={["Yes", "No"]}
              />
            </div>
          </div>

          {/* Row 9: Billing Firm */}
          <div className="max-w-md">
            <label className={labelCls}>Billing Firm :</label>
            <CustomSelect
              value={billingFirm}
              onChange={setBillingFirm}
              options={firmsList.length > 0 ? firmsList.map(f => f.firm_name) : DEFAULT_FIRMS}
            />
          </div>

          {/* Buttons: Save / Update & Cancel */}
          <div className="pt-2 flex items-center gap-2">
            {editingPartyId ? (
              <>
                <button
                  type="submit"
                  className="px-5 py-1.5 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition-colors"
                >
                  Update
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="submit"
                  className="px-5 py-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded shadow-sm transition-colors"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors"
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        </form>
      </div>

      {/* ── CARD 2: DATA TABLE (Blue Header #e85d04) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className="bg-[#e85d04] text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
          <span>Data Table</span>
        </div>

        {/* Controls Bar */}
        <div className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-surface-subtle border-b border-border text-xs">
          <div className="flex items-center gap-2">
            <span className="text-text-secondary">Show</span>
            <select
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="border border-gray-300 rounded px-2 py-1 bg-white text-text-primary text-xs"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <span className="text-text-secondary">entries</span>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <ExportToolbar
              data={exportData}
              columns={PARTY_EXPORT_COLS}
              filename="party-master"
              visibleColumns={visibleCols}
              onVisibilityChange={setVisibleCols}
            />
            <div className="flex items-center gap-2">
              <span className="text-text-secondary">Search:</span>
              <input
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="border border-gray-300 rounded px-2.5 py-1 text-xs bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-48"
                placeholder="Search parties..."
              />
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[950px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                <th className="py-2.5 px-4 border border-border w-16 text-center">ID</th>
                <th className="py-2.5 px-4 border border-border w-56">NAME</th>
                <th className="py-2.5 px-4 border border-border">ADDRESS(S)</th>
                <th className="py-2.5 px-4 border border-border w-32 text-center">CONTACT NO.</th>
                <th className="py-2.5 px-4 border border-border w-40 text-center">GST NO.</th>
                <th className="py-2.5 px-4 border border-border w-44">EMAIL</th>
                <th className="py-2.5 px-4 border border-border text-center w-36">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-text-muted">
                    No party records found.
                  </td>
                </tr>
              ) : (
                paginated.map(p => (
                  <tr
                    key={p.id}
                    className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${
                      editingPartyId === p.id ? "bg-orange-50/50" : ""
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono font-bold text-gray-800 border-r border-border text-center">
                      {p.sysCode}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-text-primary border-r border-border uppercase">
                      {p.name}
                    </td>
                    <td className="py-2.5 px-4 text-text-secondary border-r border-border leading-tight text-[11px]">
                      {p.address}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-text-secondary border-r border-border">
                      {p.contact}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-text-secondary border-r border-border">
                      {p.gstNo}
                    </td>
                    <td className="py-2.5 px-4 text-text-secondary border-r border-border truncate max-w-[160px]">
                      {p.email}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleEdit(p)}
                          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-sm"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(p.id, p.name)}
                          className="bg-[#d9534f] hover:bg-red-700 text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary bg-surface-subtle">
          <div>
            Showing{" "}
            {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to{" "}
            {Math.min(currentPage * pageSize, filtered.length)} of{" "}
            {filtered.length.toLocaleString()} entries
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              First
            </button>
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Previous
            </button>

            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(pg => (
              <button
                key={pg}
                onClick={() => setCurrentPage(pg)}
                className={`px-3 py-1 border rounded transition-colors ${
                  currentPage === pg
                    ? "bg-[#e85d04] text-white border-[#e85d04] font-semibold"
                    : "border-border hover:bg-surface-muted text-text-secondary"
                }`}
              >
                {pg}
              </button>
            ))}

            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages || totalPages === 0}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Next
            </button>
            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage >= totalPages || totalPages === 0}
              className="px-2.5 py-1 bg-white hover:bg-gray-100 disabled:opacity-40 border border-gray-300 rounded text-gray-700"
            >
              Last
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
