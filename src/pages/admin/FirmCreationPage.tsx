import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Search, Building2, Trash2, Edit2 } from "lucide-react";
import { supabase } from "../../lib/supabase";
import ExportToolbar, { ColumnDef } from "../../components/ExportToolbar";
import ComboSelect from "../../components/ComboSelect";
import { isValidEmail, isValidGstin, isValidIfsc, isValidPan, isValidPhone } from "../../lib/validators";
import { swalConfirmDelete, swalError, swalSuccess, swalToast, swalWarning } from "../../lib/sweetAlert";

interface Firm {
  id: string;
  firmName: string;
  address: string;
  phone: string;
  email: string;
  gstNo: string;
  gstType: string;
  panNo: string;
  bankName: string;
  accountNo: string;
  ifscCode: string;
  isDefault: boolean;
}

const GST_TYPES = ["CGST/SGST", "IGST", "Exempt"];

const COLUMNS: ColumnDef[] = [
  { key: "firmName",   label: "FIRM NAME"   },
  { key: "phone",      label: "PHONE"       },
  { key: "email",      label: "EMAIL"       },
  { key: "gstNo",      label: "GST NO."     },
  { key: "panNo",      label: "PAN NO."     },
  { key: "bankName",   label: "BANK NAME"   },
  { key: "isDefault",  label: "DEFAULT"     },
];

export default function FirmCreationPage() {
  const [firms,       setFirms]       = useState<Firm[]>([]);
  const [editingId,   setEditingId]   = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize,    setPageSize]    = useState(10);
  const [visibleCols, setVisibleCols] = useState(COLUMNS.map(c => c.key));
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);

  const [firmName,   setFirmName]   = useState("");
  const [address,    setAddress]    = useState("");
  const [phone,      setPhone]      = useState("");
  const [email,      setEmail]      = useState("");
  const [gstNo,      setGstNo]      = useState("");
  const [gstType,    setGstType]    = useState("CGST/SGST");
  const [panNo,      setPanNo]      = useState("");
  const [bankName,   setBankName]   = useState("");
  const [accountNo,  setAccountNo]  = useState("");
  const [ifscCode,   setIfscCode]   = useState("");
  const [isDefault,  setIsDefault]  = useState(false);

  const fetchFirms = async () => {
    setLoading(true); setError(null);
    const { data, error: err } = await supabase.from("firms").select("*").order("id");
    if (err) { setError(err.message); setFirms([]); }
    else {
      setFirms((data ?? []).map((r: any) => ({
        id:        r.id,
        firmName:  r.firm_name  ?? "",
        address:   r.address    ?? "",
        phone:     r.phone      ?? "",
        email:     r.email      ?? "",
        gstNo:     r.gst_no     ?? "",
        gstType:   r.gst_type   ?? "",
        panNo:     r.pan_no     ?? "",
        bankName:  r.bank_name  ?? "",
        accountNo: r.account_no ?? "",
        ifscCode:  r.ifsc_code  ?? "",
        isDefault: r.is_default ?? false,
      })));
    }
    setLoading(false);
  };

  useEffect(() => { fetchFirms(); }, []);

  const resetForm = () => {
    setFirmName(""); setAddress(""); setPhone(""); setEmail(""); setGstNo("");
    setGstType("CGST/SGST"); setPanNo(""); setBankName(""); setAccountNo("");
    setIfscCode(""); setIsDefault(false); setEditingId(null);
  };

  const buildPayload = () => ({
    firm_name:  firmName.trim(),
    address:    address.trim(),
    phone:      phone.trim(),
    email:      email.trim(),
    gst_no:     gstNo.trim(),
    gst_type:   gstType,
    pan_no:     panNo.trim(),
    bank_name:  bankName.trim(),
    account_no: accountNo.trim(),
    ifsc_code:  ifscCode.trim(),
    is_default: isDefault,
  });

  const validateFirm = (): string | null => {
    if (!firmName.trim()) return "Firm Name is required.";
    if (!isValidPhone(phone)) return "Please enter a valid 10–15 digit phone number.";
    if (email.trim() && !isValidEmail(email)) return "Please enter a valid email address.";
    if (!isValidGstin(gstNo)) return "GSTIN must be 15 characters (e.g. 27AABCU9603R1ZM).";
    if (!isValidPan(panNo)) return "PAN must be 10 characters (e.g. ABCDE1234F).";
    if (!isValidIfsc(ifscCode)) return "IFSC code must be 11 characters (e.g. SBIN0001234).";
    return null;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const vErr = validateFirm();
    if (vErr) { setError(vErr); swalWarning("Validation Error", vErr); return; }
    setError(null);
    const { error: err } = await supabase.from("firms").insert(buildPayload());
    if (err) { setError(err.message); swalError("Save Failed", err.message); return; }
    swalSuccess("Firm Created", `"${firmName.trim()}" added cleanly.`);
    resetForm(); fetchFirms();
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId === null) return;
    const vErr = validateFirm();
    if (vErr) { setError(vErr); swalWarning("Validation Error", vErr); return; }
    setError(null);
    const { error: err } = await supabase.from("firms").update(buildPayload()).eq("id", editingId);
    if (err) { setError(err.message); swalError("Update Failed", err.message); return; }
    swalToast("Firm details updated");
    resetForm(); fetchFirms();
  };

  const handleDelete = async (id: string, name: string) => {
    if (!(await swalConfirmDelete(`Firm "${name}"`))) return;
    const { error: err } = await supabase.from("firms").delete().eq("id", id);
    if (err) { setError(err.message); swalError("Delete Failed", err.message); return; }
    if (editingId === id) resetForm();
    swalToast(`Deleted firm "${name}"`, "info");
    fetchFirms();
  };

  const handleSelect = (f: Firm) => {
    setEditingId(f.id); setFirmName(f.firmName); setAddress(f.address);
    setPhone(f.phone); setEmail(f.email); setGstNo(f.gstNo); setGstType(f.gstType || "CGST/SGST");
    setPanNo(f.panNo); setBankName(f.bankName); setAccountNo(f.accountNo);
    setIfscCode(f.ifscCode); setIsDefault(f.isDefault);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const filtered = firms.filter(f =>
    [f.firmName, f.gstNo, f.email, f.phone, f.panNo, f.bankName].some(v =>
      v.toLowerCase().includes(searchQuery.toLowerCase())
    )
  );
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginated  = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const exportData = filtered.map(f => ({
    firmName: f.firmName, phone: f.phone, email: f.email,
    gstNo: f.gstNo, panNo: f.panNo, bankName: f.bankName,
    isDefault: f.isDefault ? "Yes" : "No",
  }));

  const inputCls = "w-full border border-gray-300 rounded px-3 py-1.5 text-xs text-gray-800 bg-white focus:outline-none focus:border-[#e85d04] transition-colors";
  const labelCls = "block text-xs font-semibold text-gray-800 mb-1";

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="w-6 h-6 border-2 border-[#e85d04] border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
      className="w-full flex flex-col gap-6">
      
      {/* Page Header: TABLES / Firm Master */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[#e85d04] bg-orange-50/50 flex items-center justify-center text-[#e85d04] shadow-sm">
          <Building2 size={22} />
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-wider text-text-muted">TABLES</span>
          <h1 className="text-xl font-bold text-text-primary tracking-tight">Firm Master</h1>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg px-4 py-3">{error}</div>}

      {/* ── CARD 1: FORM (Blue #e85d04 for New, Red #d9534f for Edit) ── */}
      <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
        <div className={`${editingId !== null ? "bg-[#d9534f]" : "bg-[#e85d04]"} text-white px-5 py-2.5 font-bold text-xs uppercase flex items-center justify-between`}>
          <span>{editingId !== null ? `Edit Firm Form` : "New Firm Form"}</span>
          {editingId !== null && (
            <button onClick={resetForm} className="text-white hover:text-white/80 text-xs font-semibold underline">
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={editingId !== null ? handleUpdate : handleSave} className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className={labelCls}>Firm Name <span className="text-red-500">*</span></label>
              <input value={firmName} onChange={e => setFirmName(e.target.value)} required className={inputCls} placeholder="Vikramaditya Metrology Center LLP" />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Address</label>
              <input value={address} onChange={e => setAddress(e.target.value)} className={inputCls} placeholder="Plot No., MIDC, Kolhapur..." />
            </div>
            <div>
              <label className={labelCls}>Phone</label>
              <input value={phone} onChange={e => setPhone(e.target.value)} className={inputCls} placeholder="9503601616" />
            </div>
            <div>
              <label className={labelCls}>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} className={inputCls} placeholder="lab@example.com" />
            </div>
            <div>
              <label className={labelCls}>GST No.</label>
              <input value={gstNo} onChange={e => setGstNo(e.target.value)} className={inputCls} placeholder="27AAACE..." />
            </div>
            <div>
              <label className={labelCls}>GST Type</label>
              <ComboSelect value={gstType} onChange={setGstType} options={GST_TYPES} />
            </div>
            <div>
              <label className={labelCls}>PAN No.</label>
              <input value={panNo} onChange={e => setPanNo(e.target.value)} className={inputCls} placeholder="AAAAA0000A" />
            </div>
            <div>
              <label className={labelCls}>Bank Name</label>
              <input value={bankName} onChange={e => setBankName(e.target.value)} className={inputCls} placeholder="State Bank of India" />
            </div>
            <div>
              <label className={labelCls}>Account No.</label>
              <input value={accountNo} onChange={e => setAccountNo(e.target.value)} className={inputCls} placeholder="0000000000" />
            </div>
            <div>
              <label className={labelCls}>IFSC Code</label>
              <input value={ifscCode} onChange={e => setIfscCode(e.target.value)} className={inputCls} placeholder="SBIN0000000" />
            </div>
            <div className="flex items-center gap-2 mt-1 md:col-span-2">
              <input type="checkbox" id="isDefault" checked={isDefault} onChange={e => setIsDefault(e.target.checked)}
                className="w-4 h-4 accent-[#e85d04] cursor-pointer" />
              <label htmlFor="isDefault" className="text-xs text-text-primary cursor-pointer select-none">Set as default billing firm</label>
            </div>
          </div>

          <div className="pt-2 flex items-center gap-2">
            {editingId !== null ? (
              <>
                <button type="submit"
                  className="px-5 py-1.5 bg-[#d9534f] hover:bg-red-700 text-white text-xs font-semibold rounded shadow-sm transition-colors">
                  Update
                </button>
                <button type="button" onClick={resetForm}
                  className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors">
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button type="submit"
                  className="px-5 py-1.5 bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold rounded shadow-sm transition-colors">
                  Save
                </button>
                <button type="button" onClick={resetForm}
                  className="px-5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded shadow-sm border border-border transition-colors">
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
              columns={COLUMNS}
              filename="firms"
              visibleColumns={visibleCols}
              onVisibilityChange={cols => {
                setVisibleCols(cols);
                setCurrentPage(1);
              }}
            />

            <div className="flex items-center gap-1.5">
              <span className="text-text-secondary">Search:</span>
              <div className="relative">
                <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="border border-gray-300 rounded text-xs pl-7 pr-3 py-1 bg-white text-text-primary focus:outline-none focus:ring-1 focus:ring-[#e85d04] w-full md:w-48"
                  placeholder=""
                />
              </div>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[900px]">
            <thead className="bg-gray-100 border-b border-border text-text-secondary font-semibold">
              <tr>
                {COLUMNS.filter(c => visibleCols.includes(c.key)).map(col => (
                  <th key={col.key} className="py-2.5 px-3 border border-border">
                    {col.label}
                  </th>
                ))}
                <th className="py-2.5 px-3 border border-border text-center w-28">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.length === 0 ? (
                <tr><td colSpan={visibleCols.length + 1} className="px-4 py-10 text-center text-text-muted">No firms registered yet.</td></tr>
              ) : paginated.map((f, i) => (
                <tr key={f.id}
                  className={`hover:bg-surface-subtle transition-colors text-[11.5px] ${editingId === f.id ? "bg-red-50/40" : i % 2 === 0 ? "bg-white" : "bg-surface-subtle/30"}`}>
                  {visibleCols.includes("firmName")  && <td className="py-2.5 px-3 font-semibold text-text-primary border-r border-border">{f.firmName}</td>}
                  {visibleCols.includes("phone")     && <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">{f.phone}</td>}
                  {visibleCols.includes("email")     && <td className="py-2.5 px-3 text-text-secondary border-r border-border">{f.email}</td>}
                  {visibleCols.includes("gstNo")     && <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">{f.gstNo}</td>}
                  {visibleCols.includes("panNo")     && <td className="py-2.5 px-3 font-mono text-text-secondary border-r border-border">{f.panNo}</td>}
                  {visibleCols.includes("bankName")  && <td className="py-2.5 px-3 text-text-secondary border-r border-border">{f.bankName}</td>}
                  {visibleCols.includes("isDefault") && (
                    <td className="py-2.5 px-3 border-r border-border">
                      {f.isDefault && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">Default</span>}
                    </td>
                  )}
                  <td className="py-2.5 px-3 text-center">
                    <div className="inline-flex items-center justify-center gap-1.5">
                      <button onClick={() => handleSelect(f)}
                        className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-[11px] font-semibold py-1 px-3 rounded transition-colors shadow-2xs">
                        Edit
                      </button>
                      <button onClick={() => handleDelete(f.id, f.firmName)}
                        className="bg-[#d9534f] hover:bg-red-700 text-white text-[11px] font-semibold py-1 px-2.5 rounded transition-colors shadow-2xs"
                        title="Delete Firm">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between text-xs text-text-secondary">
          <span>Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} entries</span>
          <div className="flex items-center gap-1">
            <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
              className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Previous</button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map(pg => (
              <button key={pg} onClick={() => setCurrentPage(pg)}
                className={`px-3 py-1 border rounded transition-colors ${currentPage === pg ? "bg-[#e85d04] text-white border-[#e85d04]" : "border-border hover:bg-surface-muted"}`}>{pg}</button>
            ))}
            <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages || totalPages === 0}
              className="px-3 py-1 border border-gray-300 rounded hover:bg-surface-muted disabled:opacity-40 transition-colors">Next</button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
