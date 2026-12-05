/**
 * InwardBillForm — owns its own form state internally.
 * This eliminates the focus-loss bug caused by re-creating onChange
 * on every parent render. onSave/onUpdate receive the completed data.
 */

import { useState, useEffect } from "react";
import ComboSelect from "../../components/ComboSelect";
import { InwardBill, EMPTY_BILL } from "./types";
import { isValidPhone, isDateRangeValid } from "../../lib/validators";
import { swalWarning } from "../../lib/sweetAlert";

type BillData = Omit<InwardBill, "id">;

interface Props {
  initial:          BillData;          // initial values (EMPTY_BILL for new, bill data for edit)
  editingId:        string | null;
  partyNames:       string[];
  partyDetailsMap?: Record<string, any>;
  firmNames?:       string[];
  employeeNames?:   string[];
  onSave:           (data: BillData) => void;
  onUpdate:         (data: BillData) => void;
  onDelete:         () => void;
  onCancel:         () => void;
}

const f = "w-full bg-white border border-gray-300 rounded-md px-3 py-2 text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-orange focus:border-brand-orange transition-colors";
const l = "block text-xs font-semibold text-gray-800 mb-1";

export default function InwardBillForm({
  initial, editingId, partyNames, partyDetailsMap, firmNames, employeeNames, onSave, onUpdate, onDelete, onCancel,
}: Props) {
  // ── Internal form state — no more parent-driven re-renders ──
  const [clientName,         setClientName]         = useState(initial.clientName);
  const [billingTo,          setBillingTo]          = useState(initial.billingTo);
  const [deliveryTo,         setDeliveryTo]         = useState(initial.deliveryTo);
  const [otherAccessTo,      setOtherAccessTo]      = useState(initial.otherAccessTo);
  const [clientDcNo,         setClientDcNo]         = useState(initial.clientDcNo);
  const [clientDcDate,       setClientDcDate]       = useState(initial.clientDcDate);
  const [through,            setThrough]            = useState(initial.through);
  const [inwardDate,         setInwardDate]         = useState(initial.inwardDate);
  const [receiveDate,        setReceiveDate]        = useState(initial.receiveDate);
  const [commitDate,         setCommitDate]         = useState(initial.commitDate);
  const [calibMethod,        setCalibMethod]        = useState(initial.calibMethod);
  const [methodOfReporting,  setMethodOfReporting]  = useState(initial.methodOfReporting);
  const [modeOfCollection,   setModeOfCollection]   = useState(initial.modeOfCollection);
  const [modeOfDispatch,     setModeOfDispatch]     = useState(initial.modeOfDispatch);
  const [compliance,         setCompliance]         = useState(initial.compliance);
  const [decisionRule,       setDecisionRule]       = useState(initial.decisionRule);
  const [anySpecificReq,     setAnySpecificReq]     = useState(initial.anySpecificReq);
  const [labAuthorizedPerson,setLabAuthorizedPerson]= useState(initial.labAuthorizedPerson);
  const [designation,        setDesignation]        = useState(initial.designation);
  const [customerAuthPerson, setCustomerAuthPerson] = useState(initial.customerAuthPerson);
  const [contact,            setContact]            = useState(initial.contact);
  const [billingFirm,        setBillingFirm]        = useState(initial.billingFirm);

  // Re-init when `initial` prop changes (e.g. when editing a different bill)
  useEffect(() => {
    setClientName(initial.clientName);
    setBillingTo(initial.billingTo);
    setDeliveryTo(initial.deliveryTo);
    setOtherAccessTo(initial.otherAccessTo);
    setClientDcNo(initial.clientDcNo);
    setClientDcDate(initial.clientDcDate);
    setThrough(initial.through);
    setInwardDate(initial.inwardDate);
    setReceiveDate(initial.receiveDate);
    setCommitDate(initial.commitDate);
    setCalibMethod(initial.calibMethod);
    setMethodOfReporting(initial.methodOfReporting);
    setModeOfCollection(initial.modeOfCollection);
    setModeOfDispatch(initial.modeOfDispatch);
    setCompliance(initial.compliance);
    setDecisionRule(initial.decisionRule);
    setAnySpecificReq(initial.anySpecificReq);
    setLabAuthorizedPerson(initial.labAuthorizedPerson);
    setDesignation(initial.designation);
    setCustomerAuthPerson(initial.customerAuthPerson);
    setContact(initial.contact);
    setBillingFirm(initial.billingFirm);
  }, [initial]);

  const handleClientSelect = (name: string) => {
    setClientName(name);
    if (!billingTo || billingTo === clientName) setBillingTo(name);
    if (!deliveryTo || deliveryTo === clientName) setDeliveryTo(name);
    const p = partyDetailsMap?.[name];
    if (p) {
      if (p.collab_method) setCalibMethod(p.collab_method);
      if (p.reporting_method) setMethodOfReporting(p.reporting_method);
      if (p.collation_method) setModeOfCollection(p.collation_method);
      if (p.dispatch_method) setModeOfDispatch(p.dispatch_method);
      if (p.compliance) setCompliance(p.compliance);
      if (p.decision_rule) setDecisionRule(p.decision_rule);
      if (p.billing_firm) setBillingFirm(p.billing_firm);
      if (p.other_access) setOtherAccessTo(p.other_access);
      if (p.contact_person && !customerAuthPerson) setCustomerAuthPerson(p.contact_person);
      if (p.contact && p.contact !== "-") setContact(p.contact);
    }
  };

  const collect = (): BillData => ({
    clientName, billingTo, deliveryTo, otherAccessTo,
    clientDcNo, clientDcDate, through, inwardDate,
    receiveDate, commitDate, calibMethod, methodOfReporting,
    modeOfCollection, modeOfDispatch, compliance, decisionRule,
    anySpecificReq, labAuthorizedPerson, designation,
    customerAuthPerson, contact, billingFirm,
  });

  const validateAndSubmit = (cb: (data: BillData) => void) => {
    if (!clientName.trim()) {
      swalWarning("Client Required", "Please select a Client / Party Name before creating a challan.");
      return;
    }
    if (!inwardDate) {
      swalWarning("Inward Date Required", "Please enter a valid Inward Date.");
      return;
    }
    if (!isDateRangeValid(inwardDate, commitDate)) {
      swalWarning("Invalid Commit Date", "Commitment Date cannot be earlier than Inward Date.");
      return;
    }
    if (!isValidPhone(contact)) {
      swalWarning("Invalid Contact Number", "Please enter a valid 10–15 digit Contact Number (or leave blank).");
      return;
    }
    cb(collect());
  };

  return (
    <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
      <div className="bg-[#e85d04] text-white px-4 py-2.5 font-bold text-xs uppercase flex items-center justify-between">
        <span>{editingId !== null ? `Edit Challan #${editingId}` : "Create Challan"}</span>
        {editingId !== null && (
          <button onClick={onCancel} className="text-[11px] bg-white/20 hover:bg-white/30 px-2 py-0.5 rounded text-white font-medium">✕ Cancel</button>
        )}
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

        <div className="lg:col-span-1">
          <label className={l}>Client Name:</label>
          <ComboSelect value={clientName} onChange={handleClientSelect} options={["", ...partyNames]} placeholder="Select an Option" />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Billing to:</label>
          <ComboSelect value={billingTo} onChange={setBillingTo} options={["", ...partyNames]} placeholder="Select an Option" />
        </div>
        <div className="lg:col-span-1">
          <label className={l}>Delivery to:</label>
          <ComboSelect value={deliveryTo} onChange={setDeliveryTo} options={["", ...partyNames]} placeholder="Select an Option" />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Other Access to:</label>
          <ComboSelect value={otherAccessTo} onChange={setOtherAccessTo} options={["", ...partyNames]} placeholder="Select an Option" />
        </div>

        <div>
          <label className={l}>Client DC No:</label>
          <input value={clientDcNo} onChange={e => setClientDcNo(e.target.value)} className={f} />
        </div>
        <div>
          <label className={l}>Client DC Date:</label>
          <input type="date" value={clientDcDate} onChange={e => setClientDcDate(e.target.value)} className={f} />
        </div>
        <div>
          <label className={l}>Through:</label>
          <input value={through} onChange={e => setThrough(e.target.value)} className={f} />
        </div>

        <div>
          <label className={l}>Inward Date:</label>
          <input type="date" value={inwardDate} onChange={e => setInwardDate(e.target.value)} className={f} />
        </div>
        <div>
          <label className={l}>Receive Date:</label>
          <input type="date" value={receiveDate} onChange={e => setReceiveDate(e.target.value)} className={f} />
        </div>
        <div>
          <label className={l}>Commit Date:</label>
          <input type="date" value={commitDate} onChange={e => setCommitDate(e.target.value)} className={f} />
        </div>

        <div>
          <label className={l}>Calibration Method to be used:</label>
          <ComboSelect value={calibMethod} onChange={setCalibMethod} options={["Lab Method","Customer Specified Method","IS / ISO Standard"]} />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Method of Reporting:</label>
          <ComboSelect value={methodOfReporting} onChange={setMethodOfReporting} options={["Lab Format","Customer Specified Format","NABL Format"]} />
        </div>

        <div>
          <label className={l}>Mode of Collection:</label>
          <ComboSelect value={modeOfCollection} onChange={setModeOfCollection} options={["By Hand","By Courier","Company Vehicle","Transport"]} />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Mode of Dispatch:</label>
          <ComboSelect value={modeOfDispatch} onChange={setModeOfDispatch} options={["By Hand","By Courier","Company Vehicle","Transport"]} />
        </div>

        <div>
          <label className={l}>Compliance Statement:</label>
          <ComboSelect value={compliance} onChange={setCompliance} options={["Required","Not Required"]} />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>If yes Decision Rule is discussed, understand &amp; acceptable or not:</label>
          <ComboSelect value={decisionRule} onChange={setDecisionRule} options={["Yes","No","N/A"]} />
        </div>

        <div className="md:col-span-2 lg:col-span-3">
          <label className={l}>Any Specific Requirement:</label>
          <input value={anySpecificReq} onChange={e => setAnySpecificReq(e.target.value)} className={f} />
        </div>

        <div>
          <label className={l}>Lab Authorized Person:</label>
          {employeeNames && employeeNames.length > 0 ? (
            <ComboSelect value={labAuthorizedPerson} onChange={setLabAuthorizedPerson} options={["", ...employeeNames]} placeholder="Select or type person" />
          ) : (
            <input value={labAuthorizedPerson} onChange={e => setLabAuthorizedPerson(e.target.value)} className={f} />
          )}
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Designation:</label>
          <input value={designation} onChange={e => setDesignation(e.target.value)} className={f} />
        </div>

        <div>
          <label className={l}>Customer Authorized Person:</label>
          <input value={customerAuthPerson} onChange={e => setCustomerAuthPerson(e.target.value)} className={f} />
        </div>
        <div className="lg:col-span-2">
          <label className={l}>Contact:</label>
          <input value={contact} onChange={e => setContact(e.target.value)} className={f} />
        </div>

        <div className="md:col-span-2 lg:col-span-3">
          <label className={l}>Billing Firm:</label>
          <ComboSelect value={billingFirm} onChange={setBillingFirm}
            options={firmNames && firmNames.length > 0 ? firmNames : ["Vikramaditya Metrology","Vikramaditya Enterprises","Swarup Enterprises"]} />
        </div>

      </div>

      <div className="px-5 pb-5 pt-3 border-t border-border flex items-center gap-2">
        {editingId === null ? (
          <button onClick={() => validateAndSubmit(onSave)}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded transition-colors shadow-sm">
            Create Challan
          </button>
        ) : (
          <button onClick={() => validateAndSubmit(onUpdate)}
            className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded transition-colors shadow-sm">
            Update
          </button>
        )}
        <button onClick={onCancel}
          className="bg-[#e85d04] hover:bg-[#c74e03] text-white text-xs font-semibold px-5 py-2 rounded transition-colors shadow-sm">
          Close
        </button>
        {editingId !== null && (
          <button onClick={onDelete}
            className="border border-red-200 text-red-600 text-xs font-medium px-4 py-2 rounded hover:bg-red-50 transition-colors ml-auto">
            Delete
          </button>
        )}
      </div>
    </div>
  );
}
