# 05 — Complete Database Schema Audit

**Important Distinction:**
1. **Original System (`https://vmc.godlink.in/`):** Underlying MySQL/SQL schema is **not directly accessible**. Observed entities, field names, and relationships are inferred strictly from UI forms, network payloads, and print outputs (explicitly labeled as *Inferred from Original UI/Network*).
2. **Checked-in Local SQL (`schema.sql` & `scripts/*.sql`):** Legacy `integer`/`serial` DDL that omits 7 normalized tables and UUID foreign keys.
3. **Current Live Implemented Schema (Supabase PostgreSQL):** Verified directly via PostgREST OpenAPI metadata (`/rest/v1/`) — **31 live tables** using `uuid` primary and foreign keys.

---

## 1. Current Live Database Inventory (31 Tables, Verified via Live Supabase OpenAPI)

| Table | Column | Type | Nullable | Default | Primary Key | Foreign Key |
|---|---|---|---|---|---|---|
| `firms` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `firms` | `firm_name` | `text` | NO | `null` | — | — |
| `firms` | `address` | `text` | YES | `''` | — | — |
| `firms` | `phone` | `text` | YES | `''` | — | — |
| `firms` | `email` | `text` | YES | `''` | — | — |
| `firms` | `gst_no` | `text` | YES | `''` | — | — |
| `firms` | `gst_type` | `text` | YES | `'CGST/SGST'` | — | — |
| `firms` | `pan_no` | `text` | YES | `''` | — | — |
| `firms` | `bank_name` | `text` | YES | `''` | — | — |
| `firms` | `account_no` | `text` | YES | `''` | — | — |
| `firms` | `ifsc_code` | `text` | YES | `''` | — | — |
| `firms` | `is_default` | `boolean` | YES | `false` | — | — |
| `firms` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `parties` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `parties` | `name` | `text` | NO | `null` | — | — |
| `parties` | `address`, `contact`, `gst_no`, `email` | `text` | YES | `''` / `'-'` | — | — |
| `parties` | `gst_type` | `text` | YES | `'CGST/SGST'` | — | — |
| `parties` | `other_access` | `text` | YES | `'No'` | — | — |
| `parties` | `billing_rate_type` | `text` | YES | `'Fixed Discount %'` | — | — |
| `parties` | `discount_rate` | `numeric` | YES | `0` | — | — |
| `parties` | `collab_method`, `reporting_method`, `collation_method`, `dispatch_method`, `compliance`, `decision_rule` | `text` | YES | Lab defaults | — | — |
| `parties` | `billing_firm_id` | `uuid` | YES | `null` | — | `firms.id` |
| `parties` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `employees` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `employees` | `name` | `text` | NO | `null` | — | — |
| `employees` | `designation`, `department`, `employee_code`, `phone`, `email`, `remark` | `text` | YES | `''` | — | — |
| `employees` | `join_date` | `date` | YES | `null` | — | — |
| `employees` | `is_active` | `boolean` | YES | `true` | — | — |
| `employees` | `signature_authority` | `boolean` | YES | `false` | — | — |
| `employees` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `app_users` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `app_users` | `employee_id` | `uuid` | YES | `null` | — | `employees.id` |
| `app_users` | `name`, `email`, `role` | `text` | NO | `null` | — | — |
| `app_users` | `status` | `text` | NO | `'active'` | — | — |
| `app_users` | `last_login` | `timestamptz` | YES | `null` | — | — |
| `app_users` | `created_by` | `text` | YES | `'admin'` | — | — |
| `app_users` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `gauges` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `gauges` | `gauge_name` | `text` | NO | `null` | — | — |
| `gauges` | `is_no`, `non_nabl_no`, `nabl_no`, `raw_datasheet_frmt`, `cert_code`, `calibration_method`, `datasheet`, `certificate`, `calibration` | `text` | YES | `''` | — | — |
| `gauges` | `gauge_type` | `text` | YES | `'OD Limit Gauge'` | — | — |
| `gauges` | `env_conditions` | `text` | YES | `'20°C ± 2°C & Humidity 40 to 60 % Rh.'` | — | — |
| `gauges` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `equipments` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `equipments` | `equipment_name` | `text` | NO | `null` | — | — |
| `equipments` | `code_no`, `serial_no`, `mgf_date`, `date_of_installation`, `reference_std`, `least_count`, `cal_agency`, `make`, `size_range`, `periodicity_no`, `equipment_location` | `text` | YES | `''` | — | — |
| `equipments` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `equipment_ranges` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `equipment_ranges` | `equipment_id` | `uuid` | NO | `null` | — | `equipments.id` |
| `equipment_ranges` | `range_from`, `range_to`, `accuracy` | `text` | YES | `''` | — | — |
| `equipment_ranges` | `unit` | `text` | YES | `'mm'` | — | — |
| `equipment_ranges` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `equipment_history` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `equipment_history` | `equipment_id` | `uuid` | YES | `null` | — | `equipments.id` |
| `equipment_history` | `cal_by`, `format_no`, `cal_certi_no`, `traceability`, `remark`, `master_equipment_name` | `text` | YES | `''` | — | — |
| `equipment_history` | `calibration_date`, `calibration_due_dt` | `date` | YES | `null` | — | — |
| `equipment_history` | `ranges` | `jsonb` | YES | `null` | — | — |
| `equipment_history` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `uncertainty_records` | `id` | `uuid` | NO | `gen_random_uuid()` | PK | — |
| `uncertainty_records` | `equipment_id` | `uuid` | YES | `null` | — | `equipments.id` |
| `uncertainty_records` | `master_equipment_name`, `accuracy_value`, `accuracy_factor`, `uncertainty_cert_value`, `uncertainty_cert_factor`, `k_factor_value`, `k_factor_factor`, `list_count_iuc_value`, `list_count_iuc_factor`, `resolution_value`, `resolution_factor`, `repeatability_value`, `repeatability_factor` | `text` | YES | `''` | — | — |
| `uncertainty_records` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `scopes` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `scopes` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `scopes` | `gauge_type` | `text` | NO | `null` | — | — |
| `scopes` | `least_count`, `range_from`, `range_to`, `uncertainty_measurement`, `remark`, `valid_date`, `master_equipment_list` | `text` | YES | `''` | — | — |
| `scopes` | `unit` | `text` | YES | `'mm'` | — | — |
| `scopes` | `confidance_level` | `text` | YES | `'95.45%'` | — | — |
| `scopes` | `calib_location` | `text` | YES | `'Site Facility'` | — | — |
| `scopes` | `effective_from` | `date` | YES | `CURRENT_DATE` | — | — |
| `scopes` | `is_active` | `boolean` | YES | `true` | — | — |
| `scopes` | `equipment_use_for_cali` | `text[]` | YES | `null` | — | — |
| `scopes` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `scope_equipments` | `scope_id`, `equipment_id` | `uuid` | NO | `null` | Composite PK | `scopes.id`, `equipments.id` |
| `thread_specs` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `thread_specs` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `thread_specs` | `gauge_type`, `designation` | `text` | NO | `'Thread Limit Gauge'` / `null` | — | — |
| `thread_specs` | `pitch`, `major_dia_min`, `major_dia_max`, `pitch_dia_min`, `pitch_dia_max`, `minor_dia_min`, `minor_dia_max`, `tolerance_class`, `is_std`, `remark` | `text` | YES | `''` / `'6H'` | — | — |
| `thread_specs` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `taper_readings` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `taper_readings` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `taper_readings` | `gauge_type`, `designation` | `text` | NO | `'Taper Gauge'` / `null` | — | — |
| `taper_readings` | `taper_ratio`, `small_end_dia`, `large_end_dia`, `gauge_length`, `standoff`, `is_std`, `remark` | `text` | YES | `''` | — | — |
| `taper_readings` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `reading_masters` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `reading_masters` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `reading_masters` | `gauge_type`, `parameter_name` | `text` | NO | `null` | — | — |
| `reading_masters` | `nominal_value`, `upper_limit`, `lower_limit`, `unit`, `calib_method`, `remark` | `text` | YES | `''` / `'mm'` | — | — |
| `reading_masters` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `dial_table` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `dial_table` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `dial_table` | `gauge_type` | `text` | NO | `'Dial Indicator'` | — | — |
| `dial_table` | `range_from`, `range_to`, `least_count`, `dial_divisions`, `multiplier`, `calib_value`, `unit`, `remark` | `text` | YES | `''` / `'mm'` | — | — |
| `dial_table` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `instrument_repairs` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `instrument_repairs` | `equipment_id` | `uuid` | YES | `null` | — | `equipments.id` |
| `instrument_repairs` | `equipment_name` | `text` | NO | `null` | — | — |
| `instrument_repairs` | `code_no`, `fault_description`, `repair_action`, `repaired_by`, `status`, `remark` | `text` | YES | `''` / `'Pending'` | — | — |
| `instrument_repairs` | `repair_date` | `date` | YES | `null` | — | — |
| `instrument_repairs` | `cost` | `numeric` | YES | `0` | — | — |
| `instrument_repairs` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `rates` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `rates` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `rates` | `gauge_type` | `text` | NO | `null` | — | — |
| `rates` | `process_type`, `calib_type`, `unit`, `remark` | `text` | YES | Defaults | — | — |
| `rates` | `repair_rate`, `calib_rate` | `numeric` | YES | `0` | — | — |
| `rates` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `custom_po_rates` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `custom_po_rates` | `party_id` | `uuid` | YES | `null` | — | `parties.id` |
| `custom_po_rates` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `custom_po_rates` | `gauge_type` | `text` | NO | `null` | — | — |
| `custom_po_rates` | `process_type`, `calib_type`, `remark`, `party_name` | `text` | YES | Defaults | — | — |
| `custom_po_rates` | `repair_rate`, `calib_rate`, `discount_percent` | `numeric` | YES | `0` | — | — |
| `custom_po_rates` | `effective_from` | `date` | YES | `null` | — | — |
| `custom_po_rates` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `inward_bills` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `inward_bills` | `inward_no` | `text` | YES | `null` | — | — |
| `inward_bills` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `inward_bills` | `billing_firm_id` | `uuid` | YES | `null` | — | `firms.id` |
| `inward_bills` | `lab_authorized_person_id` | `uuid` | YES | `null` | — | `employees.id` |
| `inward_bills` | `client_dc_no`, `through`, `calib_method`, `method_of_reporting`, `mode_of_collection`, `mode_of_dispatch`, `compliance`, `decision_rule`, `any_specific_req`, `customer_auth_person`, `contact` | `text` | YES | Defaults | — | — |
| `inward_bills` | `client_dc_date`, `inward_date`, `receive_date`, `commit_date` | `date` | YES | `CURRENT_DATE` / `null` | — | — |
| `inward_bills` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `inward_items` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `inward_items` | `inward_bill_id` | `uuid` | NO | `null` | — | `inward_bills.id` |
| `inward_items` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `inward_items` | `lab_id`, `gauge_name` | `text` | NO | `null` | — | — |
| `inward_items` | `class`, `gauge_type`, `identification_no`, `calib_frequency`, `make`, `manu_sr_no`, `process`, `unit`, `calib_location`, `calib_under`, `gauge_condition`, `method`, `size`, `upper_tolerance`, `lower_tolerance`, `specification` | `text` | YES | Defaults | — | — |
| `inward_items` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `calib_jobs` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `calib_jobs` | `inward_item_id` | `uuid` | YES | `null` | — | `inward_items.id` |
| `calib_jobs` | `party_id` | `uuid` | YES | `null` | — | `parties.id` |
| `calib_jobs` | `calibrated_by_id`, `approved_by_id` | `uuid` | YES | `null` | — | `employees.id` |
| `calib_jobs` | `lab_id`, `name`, `status` | `text` | NO | `'pending'` (status) | — | — |
| `calib_jobs` | `identification_no`, `specification`, `manu_sr`, `process`, `dc_no`, `cert_no`, `ulr_no`, `sr_no`, `make`, `lc`, `ref_is_std`, `calib_method_use`, `condition_of_gauge`, `calib_temp`, `uncertainty`, `calib_location`, `remark`, `observation`, `conformity_statement` | `text` | YES | Defaults | — | — |
| `calib_jobs` | `dc_date`, `calib_date`, `next_calib_date`, `cert_issue_date`, `date_received` | `date` | YES | `null` | — | — |
| `calib_jobs` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `calib_job_parameters` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `calib_job_parameters` | `job_id` | `uuid` | NO | `null` | — | `calib_jobs.id` |
| `calib_job_parameters` | `parameter_name` | `text` | NO | `null` | — | — |
| `calib_job_parameters` | `nominal_value`, `spec_limit_max`, `spec_limit_min`, `wear_limit`, `unit` | `text` | YES | `''` / `'mm'` | — | — |
| `calib_job_parameters` | `display_order` | `int32` | YES | `1` | — | — |
| `calib_job_readings` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `calib_job_readings` | `parameter_id` | `uuid` | NO | `null` | — | `calib_job_parameters.id` |
| `calib_job_readings` | `location_name`, `observed_x1`, `observed_x2`, `observed_x3`, `average_val`, `error_val`, `status` | `text` | YES | Defaults | — | — |
| `calib_job_equipments` | `job_id`, `equipment_id` | `uuid` | NO | `null` | Composite PK | `calib_jobs.id`, `equipments.id` |
| `quotations` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `quotations` | `quotation_no` | `text` | NO | `null` | — | — |
| `quotations` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `quotations` | `date`, `client_dc_date` | `date` | YES | `CURRENT_DATE` / `null` | — | — |
| `quotations` | `kind_attn`, `client_dc_no`, `po_no`, `created_by` | `text` | YES | `''` | — | — |
| `quotations` | `discount_percent`, `base_total`, `discount_amount`, `net_total`, `rounded_total` | `numeric` | YES | `0` | — | — |
| `quotations` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `quotation_items` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `quotation_items` | `quotation_id` | `uuid` | NO | `null` | — | `quotations.id` |
| `quotation_items` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `quotation_items` | `description` | `text` | NO | `null` | — | — |
| `quotation_items` | `qty` | `int32` | YES | `1` | — | — |
| `quotation_items` | `unit_rate`, `total_amount` | `numeric` | YES | `0` | — | — |
| `purchase_orders` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `purchase_orders` | `po_number` | `text` | NO | `null` | — | — |
| `purchase_orders` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `purchase_orders` | `po_date` | `date` | YES | `CURRENT_DATE` | — | — |
| `purchase_orders` | `total_qty` | `int32` | YES | `0` | — | — |
| `purchase_orders` | `total_amount` | `numeric` | YES | `0` | — | — |
| `purchase_orders` | `created_by` | `text` | YES | `''` | — | — |
| `purchase_orders` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `purchase_order_items` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `purchase_order_items` | `po_id` | `uuid` | NO | `null` | — | `purchase_orders.id` |
| `purchase_order_items` | `gauge_id` | `uuid` | YES | `null` | — | `gauges.id` |
| `purchase_order_items` | `description` | `text` | NO | `null` | — | — |
| `purchase_order_items` | `qty` | `int32` | YES | `1` | — | — |
| `purchase_order_items` | `unit_rate`, `total_amount` | `numeric` | YES | `0` | — | — |
| `dispatches` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `dispatches` | `job_id` | `uuid` | NO | `null` | — | `calib_jobs.id` |
| `dispatches` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `dispatches` | `instruments`, `dc_no`, `courier`, `tracking_no`, `received_by`, `status` | `text` | YES | Defaults | — | — |
| `dispatches` | `dispatch_date` | `date` | YES | `CURRENT_DATE` | — | — |
| `dispatches` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `invoices` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `invoices` | `invoice_no` | `text` | NO | `null` | — | — |
| `invoices` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `invoices` | `inward_bill_id` | `uuid` | YES | `null` | — | `inward_bills.id` |
| `invoices` | `dc_ref`, `status` | `text` | YES | `''` / `'draft'` | — | — |
| `invoices` | `invoice_date` | `date` | YES | `CURRENT_DATE` | — | — |
| `invoices` | `amount`, `gst_amount`, `total` | `numeric` | YES | `0` | — | — |
| `invoices` | `created_at` | `timestamptz` | YES | `now()` | — | — |
| `receipts` | `id` | `uuid` | NO | `uuid_generate_v4()` | PK | — |
| `receipts` | `receipt_no` | `text` | NO | `null` | — | — |
| `receipts` | `party_id` | `uuid` | NO | `null` | — | `parties.id` |
| `receipts` | `invoice_id` | `uuid` | NO | `null` | — | `invoices.id` |
| `receipts` | `invoice_ref`, `mode`, `reference` | `text` | YES | Defaults | — | — |
| `receipts` | `receipt_date` | `date` | YES | `CURRENT_DATE` | — | — |
| `receipts` | `amount` | `numeric` | YES | `0` | — | — |
| `receipts` | `created_at` | `timestamptz` | YES | `now()` | — | — |

---

## 2. Schema Correctness & Normalization Audit

### 2.1 Checked-in SQL vs. Live Supabase Drift
- [schema.sql](file:///c:/Users/shrio/Downloads/VMC/schema.sql) and `scripts/*.sql` declare `integer`/`serial` PKs for `parties`, `gauges`, `inward_bills`, `inward_items`, `equipments`, `scopes`, `rates`, etc., whereas the live database uses `uuid` PKs/FKs across all 31 tables and includes 7 child/junction tables (`quotation_items`, `purchase_order_items`, `equipment_ranges`, `scope_equipments`, `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`) not present in the checked-in SQL files.
- Rebuilding a fresh environment from `schema.sql` + `scripts/*.sql` will fail against the current frontend (`src/lib/supabase.ts` & pages).

### 2.2 Critical Structural & Relational Defects in the Live Schema

1. **Missing Normalized Child Tables (JSON-in-Text Anti-Patterns):**
   - `dispatches` requires a single `job_id` (`NOT NULL`), so `DispatchPage` stores `{ item_ids: [...] }` JSON inside `tracking_no` and uses a hardcoded fallback UUID. Missing `dispatch_items` junction table.
   - `invoices` lacks `invoice_items`, forcing `SalesInvoicePage` to pack line items, firm, P&F, courier, discounts, and order metadata as JSON inside `dc_ref`.
   - `inward_items` dropped `parameters` completely; there is no `inward_item_parameters` table to persist IS 3455 Go/No-Go limits calculated at inward.
   - `dial_table` lacks `dial_table_steps`, forcing `DialTablePage` to serialize steps inside `remark`.
   - `instrument_repairs` lacks `repair_parts`, forcing `InstrumentRepairPage` to pack JSON into `fault_description` and `repair_action`.
2. **Orphan / Unused Normalized Tables:**
   - `calib_job_parameters`, `calib_job_readings`, `calib_job_equipments`, and `scope_equipments` exist in the live database, but `CalibrationStatusPage` and `ScopeRegistrationPage` do not write to them (`ScopeRegistrationPage` writes strings to `scopes.equipment_use_for_cali text[]` and `master_equipment_list` instead).
3. **Missing Original Business Columns & Entities:**
   - **Proforma Invoices / OA (`proforma_invoices` + `proforma_invoice_items`):** Missing completely (`open_pi` in original).
   - **Type-A Repeatability & Uncertainty (`calib_type_a_readings`):** Missing (`printliveuc` 5-reading stats).
   - **Scope Link & Equipment Calibration History Link on `calib_jobs`:** `calib_jobs` lacks `scope_id` FK (`scopes.id`), `is_nabl` boolean, `cal_type` (`Fully`/`Partially`), `type_a_readings`, `calibrated_by_name` snapshot.
   - **`parties`:** Missing `contact_person`, `billing_party_id`, `delivery_party_id`, `access_party_id`, `is_active` (soft-delete).
   - **`inward_bills`:** Missing `billing_party_id`, `delivery_party_id`, `access_party_id`, `lab_person_designation`, `sys_id` / numeric `inward_seq`.
   - **`rates` & `custom_po_rates`:** Missing `range_from`, `range_to` (`numeric`), and `custom_po_rates.rate_id` (`FK -> rates.id`).
   - **`invoices`:** Missing `billing_firm_id`, `gst_type` (`CGST/SGST` vs `IGST`), `cgst_amount`, `sgst_amount`, `igst_amount`, `pf_percent`, `pf_amount`, `courier_charge`, `calib_discount_pct`, `repair_discount_pct`, `round_off`, `order_no`, `order_date`.
   - **`firms`:** Missing `sac_code`, `nabl_cert_no`, `nabl_valid_upto`, `cst_no`, `sst_no`, `state_code`.
   - **`thread_specs` & `taper_readings`:** Column names (`major_dia_*`, `small_end_dia`) do not match Go/No-Go wear limits and taper step limits used in UI, causing semantic column hijacking.
4. **Weak Data Typing:**
   - Numeric/date values stored as `text` across `equipments` (`mgf_date`, `date_of_installation`, `periodicity_no`), `scopes` (`valid_date`, `range_from`, `range_to`), `calib_job_readings` (`observed_x1..3`, `average_val`, `error_val`), and `uncertainty_records`.
5. **Missing Unique Constraints, Indexes & Audit Trail:**
   - No documented `UNIQUE` constraints on `parties.name` / `inward_items.lab_id` / `calib_jobs.cert_no` in checked-in DDL; missing FK indexes (`inward_items(inward_bill_id)`, `calib_jobs(inward_item_id)`, `invoices(party_id)`, etc.); missing `updated_at` and soft-delete/audit logging.
6. **Dangerous RLS Policies:**
   - [unified-fixes.sql](file:///c:/Users/shrio/Downloads/VMC/scripts/unified-fixes.sql#L48-L63) sets `FOR ALL USING (true) WITH CHECK (true)` on 12 tables, granting full unauthenticated CRUD via the public anon key.
