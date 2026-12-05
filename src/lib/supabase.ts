import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
// Using service role key / anon key — internal admin app
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env");
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    autoRefreshToken: true,
    persistSession:   true,
    detectSessionInUrl: false,
  },
});

/** Detects PostgREST missing-table / missing-column errors so UI can fall back gracefully prior to DDL execution. */
export function isMissingSchemaError(err: any): boolean {
  const code = String(err?.code || "");
  const msg = String(err?.message || "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "PGRST204" ||
    code === "42P01" ||
    code === "42703" ||
    msg.includes("could not find the table") ||
    msg.includes("could not find the") ||
    msg.includes("does not exist")
  );
}

// ─── 3NF Normalized Database Types ───────────────────────────────────────────

export interface DbFirm {
  id: string;
  firm_name: string;
  address?: string;
  contact?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  gst_no?: string;
  gst_type?: string;
  pan_no?: string;
  cst_tin?: string;
  sst_tin?: string;
  ecc_no?: string;
  bank_name?: string;
  account_no?: string;
  ifsc_code?: string;
  is_default?: boolean;
  created_at?: string;
}

export interface DbParty {
  id: string;
  name: string;
  address?: string;
  contact?: string;
  gst_no?: string;
  email?: string;
  gst_type?: string;
  other_access?: string;
  billing_rate_type?: string;
  discount_rate?: number | string;
  collab_method?: string;
  reporting_method?: string;
  collation_method?: string;
  dispatch_method?: string;
  compliance?: string;
  decision_rule?: string;
  billing_firm_id?: string | null;
  created_at?: string;
  billing_firm?: DbFirm;
}

export interface DbEmployee {
  id: string;
  name: string;
  designation?: string;
  department?: string;
  employee_code?: string;
  phone?: string;
  email?: string;
  join_date?: string;
  is_active?: boolean;
  signature_authority?: boolean;
  remark?: string;
  created_at?: string;
}

export interface DbUser {
  id: string;
  employee_id?: string | null;
  name: string;
  email: string;
  role: "admin" | "manager" | "staff";
  status: "active" | "inactive";
  last_login?: string;
  created_by?: string;
  created_at?: string;
  employee?: DbEmployee;
}

export interface DbGauge {
  id: string;
  gauge_name: string;
  is_no?: string;
  non_nabl_no?: string;
  nabl_no?: string;
  raw_datasheet_frmt?: string;
  cert_code?: string;
  calibration_method?: string;
  gauge_type?: string;
  env_conditions?: string;
  datasheet?: string;
  certificate?: string;
  calibration?: string;
  created_at?: string;
}

export interface DbThreadSpec {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  designation: string;
  pitch?: string;
  major_dia_min?: string;
  major_dia_max?: string;
  pitch_dia_min?: string;
  pitch_dia_max?: string;
  minor_dia_min?: string;
  minor_dia_max?: string;
  go_wear_max?: string | number | null;
  go_wear_min?: string | number | null;
  go_wear_lmt?: string | number | null;
  nogo_wear_max?: string | number | null;
  nogo_wear_min?: string | number | null;
  nogo_wear_lmt?: string | number | null;
  tolerance_class?: string;
  is_std?: string;
  remark?: string;
  created_at?: string;
}

export interface DbTaperReading {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  designation: string;
  taper_ratio?: string;
  small_end_dia?: string;
  large_end_dia?: string;
  gauge_length?: string;
  standoff?: string;
  pitch_dia_max?: string | number | null;
  pitch_dia_min?: string | number | null;
  max_step?: string | number | null;
  basic_step?: string | number | null;
  min_step?: string | number | null;
  total_length?: string | number | null;
  is_std?: string;
  remark?: string;
  created_at?: string;
}

export interface DbReadingMaster {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  parameter_name: string;
  nominal_value?: string;
  upper_limit?: string;
  lower_limit?: string;
  unit?: string;
  calib_method?: string;
  remark?: string;
  created_at?: string;
}

export interface DbDialTable {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  range_from?: string;
  range_to?: string;
  least_count?: string;
  dial_divisions?: string;
  multiplier?: string;
  calib_value?: string;
  unit?: string;
  remark?: string;
  created_at?: string;
}

export interface DbEquipmentRange {
  id: string;
  equipment_id: string;
  range_from?: string;
  range_to?: string;
  unit?: string;
  accuracy?: string;
  created_at?: string;
}

export interface DbEquipment {
  id: string;
  equipment_name: string;
  code_no?: string;
  serial_no?: string;
  mgf_date?: string;
  date_of_installation?: string;
  reference_std?: string;
  least_count?: string;
  cal_agency?: string;
  make?: string;
  size_range?: string;
  periodicity_no?: string;
  equipment_location?: string;
  created_at?: string;
  ranges?: DbEquipmentRange[];
}

export interface DbEquipmentHistory {
  id: string;
  equipment_id: string;
  cal_by?: string;
  calibration_date?: string;
  calibration_due_dt?: string;
  format_no?: string;
  cal_certi_no?: string;
  traceability?: string;
  remark?: string;
  created_at?: string;
  equipment?: DbEquipment;
}

export interface DbUncertaintyRecord {
  id: string;
  equipment_id: string;
  accuracy_value?: string;
  accuracy_factor?: string;
  uncertainty_cert_value?: string;
  uncertainty_cert_factor?: string;
  k_factor_value?: string;
  k_factor_factor?: string;
  list_count_iuc_value?: string;
  list_count_iuc_factor?: string;
  resolution_value?: string;
  resolution_factor?: string;
  repeatability_value?: string;
  repeatability_factor?: string;
  created_at?: string;
  equipment?: DbEquipment;
}

export interface DbScope {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  least_count?: string;
  range_from?: string;
  range_to?: string;
  unit?: string;
  uncertainty_measurement?: string;
  confidance_level?: string;
  calib_location?: string;
  remark?: string;
  effective_from?: string;
  is_active?: boolean;
  created_at?: string;
  gauge?: DbGauge;
  equipments?: DbEquipment[];
}

export interface DbScopeEquipment {
  scope_id: string;
  equipment_id: string;
}

export interface DbInstrumentRepair {
  id: string;
  equipment_id?: string | null;
  equipment_name: string;
  code_no?: string;
  fault_description?: string;
  repair_action?: string;
  repair_date?: string;
  repaired_by?: string;
  cost?: number;
  status?: string;
  remark?: string;
  created_at?: string;
  equipment?: DbEquipment;
}

export interface DbInwardBill {
  id: string;
  inward_no?: string;
  party_id: string;
  billing_firm_id?: string | null;
  client_dc_no?: string;
  client_dc_date?: string;
  through?: string;
  inward_date?: string;
  receive_date?: string;
  commit_date?: string;
  calib_method?: string;
  method_of_reporting?: string;
  mode_of_collection?: string;
  mode_of_dispatch?: string;
  compliance?: string;
  decision_rule?: string;
  any_specific_req?: string;
  lab_authorized_person_id?: string | null;
  customer_auth_person?: string;
  contact?: string;
  created_at?: string;

  // Joined relations
  party?: DbParty;
  billing_firm?: DbFirm;
  lab_authorized_person?: DbEmployee;
  items?: DbInwardItem[];
}

export interface DbInwardItem {
  id: string;
  inward_bill_id: string;
  gauge_id?: string | null;
  lab_id: string;
  gauge_name: string;
  class?: string;
  gauge_type?: string;
  identification_no?: string;
  calib_frequency?: string;
  make?: string;
  manu_sr_no?: string;
  process?: string;
  unit?: string;
  calib_location?: string;
  calib_under?: string;
  gauge_condition?: string;
  method?: string;
  size?: string;
  upper_tolerance?: string;
  lower_tolerance?: string;
  specification?: string;
  created_at?: string;

  // Joined relations
  inward_bill?: DbInwardBill;
  gauge?: DbGauge;
}

export interface DbCalibJobParameter {
  id: string;
  job_id: string;
  parameter_name: string;
  nominal_value?: string;
  spec_limit_max?: string;
  spec_limit_min?: string;
  wear_limit?: string;
  unit?: string;
  display_order?: number;
  readings?: DbCalibJobReading[];
}

export interface DbCalibJobReading {
  id: string;
  parameter_id: string;
  location_name?: string;
  observed_x1?: string;
  observed_x2?: string;
  observed_x3?: string;
  average_val?: string;
  error_val?: string;
  status?: string;
}

export interface DbCalibJobEquipment {
  job_id: string;
  equipment_id: string;
  equipment?: DbEquipment;
}

export interface DbCalibJob {
  id: string;
  inward_item_id?: string | null;
  lab_id: string;
  name: string;
  identification_no?: string;
  specification?: string;
  manu_sr?: string;
  process?: string;
  dc_no?: string;
  dc_date?: string;
  calib_date?: string;
  next_calib_date?: string;
  cert_no?: string;
  cert_issue_date?: string;
  ulr_no?: string;
  sr_no?: string;
  make?: string;
  lc?: string;
  ref_is_std?: string;
  calib_method_use?: string;
  party_id?: string | null;
  condition_of_gauge?: string;
  date_received?: string;
  calib_temp?: string;
  uncertainty?: string;
  calib_location?: string;
  remark?: string;
  observation?: string;
  conformity_statement?: string;
  calibrated_by_id?: string | null;
  approved_by_id?: string | null;
  status: "pending" | "generated";
  created_at?: string;

  // Legacy transition fields (optional):
  client_name?: string;
  client_address?: string;
  calibrated_by?: string;
  approved_by?: string;
  standard_equipment?: string[];
  parameters?: any;
  results?: any;

  // Joined relations:
  inward_item?: DbInwardItem;
  party?: DbParty;
  calibrated_by_employee?: DbEmployee;
  approved_by_employee?: DbEmployee;
  job_equipments?: DbEquipment[];
  job_parameters?: DbCalibJobParameter[];
}

export interface DbRate {
  id: string;
  gauge_id?: string | null;
  gauge_type: string;
  process_type?: string;
  calib_type?: string;
  repair_rate?: number;
  calib_rate?: number;
  unit?: string;
  remark?: string;
  created_at?: string;
  gauge?: DbGauge;
}

export interface DbCustomPoRate {
  id: string;
  party_id: string;
  gauge_id?: string | null;
  gauge_type: string;
  process_type?: string;
  calib_type?: string;
  repair_rate?: number;
  calib_rate?: number;
  discount_percent?: number;
  effective_from?: string;
  remark?: string;
  created_at?: string;
  party?: DbParty;
  gauge?: DbGauge;
}

export interface DbQuotationItem {
  id: string;
  quotation_id: string;
  gauge_id?: string | null;
  description: string;
  qty?: number;
  unit_rate?: number;
  total_amount?: number;
  gauge?: DbGauge;
}

export interface DbQuotation {
  id: string;
  quotation_no: string;
  date?: string;
  party_id: string;
  kind_attn?: string;
  client_dc_no?: string;
  client_dc_date?: string;
  po_no?: string;
  discount_percent?: number;
  base_total?: number;
  discount_amount?: number;
  net_total?: number;
  rounded_total?: number;
  created_by?: string;
  created_at?: string;
  party?: DbParty;
  items?: DbQuotationItem[];
}

export interface DbPurchaseOrderItem {
  id: string;
  po_id: string;
  gauge_id?: string | null;
  description: string;
  qty?: number;
  unit_rate?: number;
  total_amount?: number;
  gauge?: DbGauge;
}

export interface DbPurchaseOrder {
  id: string;
  po_number: string;
  po_date?: string;
  party_id: string;
  total_qty?: number;
  total_amount?: number;
  created_by?: string;
  created_at?: string;
  party?: DbParty;
  items?: DbPurchaseOrderItem[];
}

export interface DbDispatch {
  id: string;
  job_id: string;
  party_id: string;
  instruments?: string;
  dc_no?: string;
  dispatch_date?: string;
  courier?: string;
  tracking_no?: string;
  received_by?: string;
  status?: "pending" | "dispatched" | "delivered";
  created_at?: string;

  // Relations & backward compatibility
  party?: string | DbParty;
  job?: DbCalibJob;
}

export interface DbInvoice {
  id: string;
  invoice_no: string;
  party_id: string;
  inward_bill_id?: string | null;
  dc_ref?: string;
  invoice_date?: string;
  amount?: number;
  gst_amount?: number;
  total?: number;
  status?: "draft" | "issued" | "paid" | "overdue";
  created_at?: string;

  // Relations & backward compatibility
  party?: string | DbParty;
  inward_bill?: DbInwardBill;
}

export interface DbReceipt {
  id: string;
  receipt_no: string;
  party_id: string;
  invoice_id: string;
  invoice_ref?: string;
  receipt_date?: string;
  amount?: number;
  mode?: "cash" | "cheque" | "upi" | "neft" | "rtgs";
  reference?: string;
  created_at?: string;

  // Relations & backward compatibility
  party?: string | DbParty;
  invoice?: DbInvoice;
}

export interface DbInwardItemParameter {
  id: string;
  inward_item_id: string;
  parameter_name: string;
  basic_size?: number | null;
  spec_limit_max?: number | null;
  spec_limit_min?: number | null;
  wear_limit?: number | null;
  unit?: string;
  display_order?: number;
}

export interface DbProformaInvoice {
  id: string;
  pi_no: string;
  inward_bill_id: string;
  party_id: string;
  pi_date: string;
  calib_discount_pct?: number;
  repair_discount_pct?: number;
  pf_pct?: number;
  courier_charge?: number;
  gst_pct?: number;
  net_amount?: number;
  gross_amount?: number;
}

export interface DbCalibTypeAReading {
  id: string;
  job_id: string;
  reading_no: number;
  reading_val: number;
  mean_val?: number;
  std_dev_um?: number;
  type_a_unc?: number;
}

export interface DbDispatchItem {
  id: string;
  dispatch_id: string;
  inward_item_id: string;
  calib_job_id?: string | null;
  qty?: number;
}

export interface DbInvoiceItem {
  id: string;
  invoice_id: string;
  inward_item_id?: string | null;
  dispatch_id?: string | null;
  gauge_name: string;
  specification?: string;
  identification?: string;
  dc_no?: string;
  hsn_code?: string;
  qty: number;
  calib_rate: number;
  repair_rate: number;
  line_total: number;
}

export interface DbDialTableStep {
  id: string;
  dial_table_id: string;
  turn_no: number;
  range_label?: string;
  nominal_val: number;
  is_reading_pt: boolean;
  display_order: number;
}

export interface DbInstrumentRepairPart {
  id: string;
  repair_id: string;
  part_desc: string;
  rate: number;
  make_or_other?: string;
}
