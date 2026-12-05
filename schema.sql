-- ============================================================================
-- Vikramaditya Metrology Center — Authoritative Target Database Schema
-- Synchronized with live 31-table UUID schema + normalized target extensions.
-- Paste into Supabase Dashboard -> SQL Editor for fresh provisioning, or run
-- scripts/migrations/01..03 sequentially on an existing environment.
-- ============================================================================

create extension if not exists "uuid-ossp";

create table if not exists firms (
  id              uuid primary key default uuid_generate_v4(),
  firm_name       text not null,
  address         text default '',
  phone           text default '',
  email           text default '',
  gst_no          text default '',
  gst_type        text default 'CGST/SGST',
  pan_no          text default '',
  bank_name       text default '',
  account_no      text default '',
  ifsc_code       text default '',
  sac_code        text default '998346',
  state_code      text default '27',
  nabl_cert_no    text default '',
  nabl_valid_upto date,
  cst_no          text default '',
  sst_no          text default '',
  is_default      boolean default false,
  created_at      timestamptz default now(),
  updated_at      timestamptz default now()
);

create table if not exists parties (
  id                uuid primary key default uuid_generate_v4(),
  name              text not null,
  contact_person    text default '',
  address           text default '',
  contact           text default '-',
  gst_no            text default '-',
  email             text default '-',
  gst_type          text default 'CGST/SGST',
  other_access      text default 'No',
  billing_rate_type text default 'Fixed Discount %',
  discount_rate     numeric default 0,
  collab_method     text default 'Lab Method',
  reporting_method  text default 'Lab Format',
  collation_method  text default 'By Hand',
  dispatch_method   text default 'By Hand',
  compliance        text default 'Required',
  decision_rule     text default 'Yes',
  billing_firm_id   uuid references firms(id),
  billing_party_id  uuid references parties(id),
  delivery_party_id uuid references parties(id),
  access_party_id   uuid references parties(id),
  is_active         boolean not null default true,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

create table if not exists employees (
  id                  uuid primary key default uuid_generate_v4(),
  name                text not null,
  designation         text default '',
  department          text default '',
  employee_code       text default '',
  phone               text default '',
  email               text default '',
  join_date           date,
  is_active           boolean default true,
  signature_authority boolean default false,
  remark              text default '',
  created_at          timestamptz default now()
);

create table if not exists app_users (
  id          uuid primary key default uuid_generate_v4(),
  employee_id uuid references employees(id),
  name        text not null,
  email       text unique not null,
  role        text not null check (role in ('admin','manager','staff')),
  status      text not null default 'active' check (status in ('active','inactive')),
  last_login  timestamptz,
  created_by  text default 'admin',
  created_at  timestamptz default now()
);

create table if not exists gauges (
  id                 uuid primary key default uuid_generate_v4(),
  gauge_name         text not null,
  is_no              text default '',
  non_nabl_no        text default '',
  nabl_no            text default '',
  raw_datasheet_frmt text default '',
  cert_code          text default '',
  calibration_method text default '',
  gauge_type         text default 'OD Limit Gauge',
  env_conditions     text default '20°C ± 2°C & Humidity 40 to 60 % Rh.',
  datasheet          text default '',
  certificate        text default '',
  calibration        text default '',
  created_at         timestamptz default now()
);

create table if not exists equipments (
  id                   uuid primary key default uuid_generate_v4(),
  equipment_name       text not null,
  code_no              text default '',
  serial_no            text default '',
  mgf_date             text default '',
  date_of_installation text default '',
  reference_std        text default '',
  least_count          text default '',
  cal_agency           text default '',
  make                 text default '',
  size_range           text default '',
  periodicity_no       text default '',
  equipment_location   text default '',
  created_at           timestamptz default now()
);

create table if not exists equipment_ranges (
  id           uuid primary key default uuid_generate_v4(),
  equipment_id uuid not null references equipments(id) on delete cascade,
  range_from   text default '',
  range_to     text default '',
  unit         text default 'mm',
  accuracy     text default '',
  created_at   timestamptz default now()
);

create table if not exists equipment_history (
  id                    uuid primary key default uuid_generate_v4(),
  equipment_id          uuid references equipments(id) on delete cascade,
  master_equipment_name text default '',
  cal_by                text default '',
  calibration_date      date,
  calibration_due_dt    date,
  format_no             text default '',
  cal_certi_no          text default '',
  traceability          text default '',
  remark                text default '',
  ranges                jsonb default '[]'::jsonb,
  created_at            timestamptz default now()
);

create table if not exists uncertainty_records (
  id                      uuid primary key default gen_random_uuid(),
  equipment_id            uuid references equipments(id) on delete cascade,
  master_equipment_name   text default '',
  accuracy_value          text default '',
  accuracy_factor         text default '',
  uncertainty_cert_value  text default '',
  uncertainty_cert_factor text default '',
  k_factor_value          text default '',
  k_factor_factor         text default '',
  list_count_iuc_value    text default '',
  list_count_iuc_factor   text default '',
  resolution_value        text default '',
  resolution_factor       text default '',
  repeatability_value     text default '',
  repeatability_factor    text default '',
  created_at              timestamptz default now()
);

create table if not exists scopes (
  id                      uuid primary key default uuid_generate_v4(),
  gauge_id                uuid references gauges(id) on delete set null,
  gauge_type              text not null,
  least_count             text default '',
  range_from              text default '',
  range_to                text default '',
  unit                    text default 'mm',
  uncertainty_measurement text default '',
  confidance_level        text default '95.45%',
  calib_location          text default 'Site Facility',
  remark                  text default '',
  valid_date              text default '',
  effective_from          date default current_date,
  is_active               boolean default true,
  equipment_use_for_cali  text[] default '{}',
  master_equipment_list   text default '',
  created_at              timestamptz default now()
);

create table if not exists scope_equipments (
  scope_id     uuid not null references scopes(id) on delete cascade,
  equipment_id uuid not null references equipments(id) on delete cascade,
  primary key (scope_id, equipment_id)
);

create table if not exists thread_specs (
  id              uuid primary key default uuid_generate_v4(),
  gauge_id        uuid references gauges(id),
  gauge_type      text not null default 'Thread Limit Gauge',
  designation     text not null,
  pitch           text default '',
  major_dia_min   text default '',
  major_dia_max   text default '',
  pitch_dia_min   text default '',
  pitch_dia_max   text default '',
  minor_dia_min   text default '',
  minor_dia_max   text default '',
  go_wear_max     numeric(12,4),
  go_wear_min     numeric(12,4),
  go_wear_lmt     numeric(12,4),
  nogo_wear_max   numeric(12,4),
  nogo_wear_min   numeric(12,4),
  nogo_wear_lmt   numeric(12,4),
  tolerance_class text default '6H',
  is_std          text default '',
  remark          text default '',
  created_at      timestamptz default now()
);

create table if not exists taper_readings (
  id            uuid primary key default uuid_generate_v4(),
  gauge_id      uuid references gauges(id),
  gauge_type    text not null default 'Taper Gauge',
  designation   text not null,
  plane_type    text default 'Gauge Plane',
  taper_ratio   text default '',
  small_end_dia text default '',
  large_end_dia text default '',
  gauge_length  text default '',
  standoff      text default '',
  pitch_dia_max numeric(12,4),
  pitch_dia_min numeric(12,4),
  max_step      numeric(12,4),
  basic_step    numeric(12,4),
  min_step      numeric(12,4),
  total_length  numeric(12,4),
  is_std        text default '',
  remark        text default '',
  created_at    timestamptz default now()
);

create table if not exists reading_masters (
  id             uuid primary key default uuid_generate_v4(),
  gauge_id       uuid references gauges(id),
  gauge_type     text not null,
  parameter_name text not null,
  nominal_value  text default '',
  upper_limit    text default '',
  lower_limit    text default '',
  unit           text default 'mm',
  calib_method   text default 'Tolerance Method',
  remark         text default '',
  created_at     timestamptz default now()
);

create table if not exists dial_table (
  id             uuid primary key default uuid_generate_v4(),
  gauge_id       uuid references gauges(id),
  gauge_type     text not null default 'Dial Indicator',
  range_from     text default '',
  range_to       text default '',
  least_count    text default '',
  dial_divisions text default '',
  multiplier     text default '',
  calib_value    text default '',
  unit           text default 'mm',
  remark         text default '',
  created_at     timestamptz default now()
);

create table if not exists dial_table_steps (
  id            uuid primary key default gen_random_uuid(),
  dial_table_id uuid not null references dial_table(id) on delete cascade,
  turn_no       integer not null default 0,
  range_label   text default '',
  nominal_val   numeric(12,4) not null,
  is_reading_pt boolean not null default true,
  display_order integer not null default 1
);

create table if not exists instrument_repairs (
  id                uuid primary key default uuid_generate_v4(),
  equipment_id      uuid references equipments(id),
  equipment_name    text not null,
  code_no           text default '',
  fault_description text default '',
  repair_action     text default '',
  repair_date       date,
  repaired_by       text default '',
  cost              numeric default 0,
  status            text default 'Pending',
  remark            text default '',
  created_at        timestamptz default now()
);

create table if not exists instrument_repair_parts (
  id            uuid primary key default gen_random_uuid(),
  repair_id     uuid not null references instrument_repairs(id) on delete cascade,
  part_desc     text not null,
  rate          numeric(12,2) not null default 0,
  make_or_other text default 'Original'
);

create table if not exists rates (
  id           uuid primary key default uuid_generate_v4(),
  gauge_id     uuid references gauges(id),
  gauge_type   text not null,
  process_type text default 'Calibration',
  calib_type   text default 'NABL',
  range_from   numeric(12,4),
  range_to     numeric(12,4),
  repair_rate  numeric default 0,
  calib_rate   numeric default 0,
  unit         text default 'Per Instrument',
  remark       text default '',
  created_at   timestamptz default now()
);

create table if not exists custom_po_rates (
  id               uuid primary key default uuid_generate_v4(),
  party_id         uuid references parties(id),
  party_name       text default '',
  gauge_id         uuid references gauges(id),
  rate_id          uuid references rates(id) on delete set null,
  gauge_type       text not null,
  process_type     text default 'Calibration',
  calib_type       text default 'NABL',
  range_from       numeric(12,4),
  range_to         numeric(12,4),
  po_rate          numeric(12,2) default 0,
  repair_rate      numeric default 0,
  calib_rate       numeric default 0,
  discount_percent numeric default 0,
  effective_from   date,
  remark           text default '',
  created_at       timestamptz default now()
);

create table if not exists inward_bills (
  id                       uuid primary key default uuid_generate_v4(),
  inward_no                text,
  party_id                 uuid not null references parties(id),
  billing_party_id         uuid references parties(id),
  delivery_party_id        uuid references parties(id),
  access_party_id          uuid references parties(id),
  billing_firm_id          uuid references firms(id),
  client_dc_no             text default '',
  client_dc_date           date,
  through                  text default '',
  inward_date              date default current_date,
  receive_date             date default current_date,
  commit_date              date default current_date,
  calib_method             text default 'Lab Method',
  method_of_reporting      text default 'Lab Format',
  mode_of_collection       text default 'By Hand',
  mode_of_dispatch         text default 'By Hand',
  compliance               text default 'Required',
  decision_rule            text default 'Yes',
  any_specific_req         text default '',
  lab_authorized_person_id uuid references employees(id),
  lab_person_designation   text default '',
  customer_auth_person     text default '',
  contact                  text default '',
  created_at               timestamptz default now(),
  updated_at               timestamptz default now()
);

create table if not exists inward_items (
  id                uuid primary key default uuid_generate_v4(),
  inward_bill_id    uuid not null references inward_bills(id) on delete cascade,
  gauge_id          uuid references gauges(id),
  lab_id            text unique not null,
  gauge_name        text not null,
  class             text default 'No Type',
  gauge_type        text default 'OD Limit Gauge',
  identification_no text default '',
  calib_frequency   text default '1 Year',
  make              text default '',
  manu_sr_no        text default '',
  process           text default 'Calibration',
  unit              text default 'mm',
  calib_location    text default 'Permanent Facility',
  calib_under       text default 'NABL',
  gauge_condition   text default 'Visually Ok',
  method            text default 'Tolerance Method',
  size              text default '',
  upper_tolerance   text default '',
  lower_tolerance   text default '',
  specification     text default '',
  created_at        timestamptz default now()
);

create table if not exists inward_item_parameters (
  id             uuid primary key default gen_random_uuid(),
  inward_item_id uuid not null references inward_items(id) on delete cascade,
  parameter_name text not null,
  basic_size     numeric(12,4),
  spec_limit_max numeric(12,4),
  spec_limit_min numeric(12,4),
  wear_limit     numeric(12,4),
  unit           text default 'mm',
  display_order  integer not null default 1,
  created_at     timestamptz default now()
);

create table if not exists proforma_invoices (
  id                  uuid primary key default gen_random_uuid(),
  pi_no               text unique not null,
  inward_bill_id      uuid not null references inward_bills(id) on delete restrict,
  party_id            uuid not null references parties(id) on delete restrict,
  pi_date             date not null default current_date,
  calib_discount_pct  numeric(5,2) default 0,
  repair_discount_pct numeric(5,2) default 0,
  pf_pct              numeric(5,2) default 0,
  courier_charge      numeric(12,2) default 0,
  gst_pct             numeric(5,2) default 18,
  net_amount          numeric(12,2) default 0,
  gross_amount        numeric(12,2) default 0,
  created_by          uuid references employees(id),
  created_at          timestamptz default now()
);

create table if not exists proforma_invoice_items (
  id             uuid primary key default gen_random_uuid(),
  pi_id          uuid not null references proforma_invoices(id) on delete cascade,
  inward_item_id uuid references inward_items(id) on delete set null,
  description    text not null,
  specification  text default '',
  identification text default '',
  calib_rate     numeric(12,2) default 0,
  repair_rate    numeric(12,2) default 0,
  line_total     numeric(12,2) default 0
);

create table if not exists calib_jobs (
  id                   uuid primary key default uuid_generate_v4(),
  inward_item_id       uuid references inward_items(id) on delete set null,
  scope_id             uuid references scopes(id),
  is_nabl              boolean not null default true,
  cal_type             text default 'Fully' check (cal_type in ('Fully','Partially')),
  overall_result       text default 'pending' check (overall_result in ('pending','pass','wear','fail')),
  expanded_unc_mm      numeric(10,5),
  lab_id               text not null,
  name                 text not null,
  identification_no    text default '',
  specification        text default '',
  manu_sr              text default '',
  process              text default 'Calibration',
  dc_no                text default '',
  dc_date              date,
  calib_date           date,
  next_calib_date      date,
  cert_no              text default '',
  cert_issue_date      date,
  ulr_no               text default '',
  sr_no                text default '',
  make                 text default '',
  lc                   text default '',
  ref_is_std           text default '',
  calib_method_use     text default 'Tolerance Method',
  party_id             uuid references parties(id),
  condition_of_gauge   text default 'Visually Ok',
  date_received        date,
  calib_temp           text default '20°C ± 2°C & Humidity 40 to 60 % Rh.',
  uncertainty          text default '± 1 μm.',
  calib_location       text default 'Permanent Facility',
  remark               text default '',
  observation          text default '',
  conformity_statement text default '',
  calibrated_by_id     uuid references employees(id),
  approved_by_id       uuid references employees(id),
  status               text not null default 'pending' check (status in ('pending','generated')),
  created_at           timestamptz default now(),
  updated_at           timestamptz default now()
);

create table if not exists calib_job_parameters (
  id             uuid primary key default uuid_generate_v4(),
  job_id         uuid not null references calib_jobs(id) on delete cascade,
  parameter_name text not null,
  nominal_value  text default '',
  spec_limit_max text default '',
  spec_limit_min text default '',
  wear_limit     text default '',
  unit           text default 'mm',
  display_order  integer default 1
);

create table if not exists calib_job_readings (
  id            uuid primary key default uuid_generate_v4(),
  parameter_id  uuid not null references calib_job_parameters(id) on delete cascade,
  location_name text default 'Position 1',
  observed_x1   text default '',
  observed_x2   text default '',
  observed_x3   text default '',
  average_val   text default '',
  error_val     text default '',
  status        text default 'OK'
);

create table if not exists calib_job_equipments (
  job_id               uuid not null references calib_jobs(id) on delete cascade,
  equipment_id         uuid not null references equipments(id) on delete cascade,
  equipment_history_id uuid references equipment_history(id),
  primary key (job_id, equipment_id)
);

create table if not exists calib_type_a_readings (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references calib_jobs(id) on delete cascade,
  reading_no  smallint not null check (reading_no between 1 and 10),
  reading_val numeric(12,5) not null,
  mean_val    numeric(12,5),
  std_dev_um  numeric(12,5),
  type_a_unc  numeric(12,5),
  created_at  timestamptz default now(),
  unique (job_id, reading_no)
);

create table if not exists quotations (
  id               uuid primary key default uuid_generate_v4(),
  quotation_no     text unique not null,
  date             date default current_date,
  party_id         uuid not null references parties(id),
  kind_attn        text default '',
  client_dc_no     text default '',
  client_dc_date   date,
  po_no            text default '',
  discount_percent numeric default 0,
  base_total       numeric default 0,
  discount_amount  numeric default 0,
  net_total        numeric default 0,
  rounded_total    numeric default 0,
  created_by       text default '',
  created_at       timestamptz default now()
);

create table if not exists quotation_items (
  id           uuid primary key default uuid_generate_v4(),
  quotation_id uuid not null references quotations(id) on delete cascade,
  gauge_id     uuid references gauges(id),
  description  text not null,
  qty          integer default 1,
  unit_rate    numeric default 0,
  total_amount numeric default 0
);

create table if not exists purchase_orders (
  id           uuid primary key default uuid_generate_v4(),
  po_number    text unique not null,
  po_date      date default current_date,
  party_id     uuid not null references parties(id),
  total_qty    integer default 0,
  total_amount numeric default 0,
  created_by   text default '',
  created_at   timestamptz default now()
);

create table if not exists purchase_order_items (
  id           uuid primary key default uuid_generate_v4(),
  po_id        uuid not null references purchase_orders(id) on delete cascade,
  gauge_id     uuid references gauges(id),
  description  text not null,
  qty          integer default 1,
  unit_rate    numeric default 0,
  total_amount numeric default 0
);

create table if not exists dispatches (
  id            uuid primary key default uuid_generate_v4(),
  job_id        uuid references calib_jobs(id),
  party_id      uuid not null references parties(id),
  instruments   text default '',
  dc_no         text default '',
  dispatch_date date default current_date,
  courier       text default 'By Hand',
  tracking_no   text default '',
  received_by   text default '',
  status        text default 'dispatched',
  created_at    timestamptz default now()
);

create table if not exists dispatch_items (
  id             uuid primary key default gen_random_uuid(),
  dispatch_id    uuid not null references dispatches(id) on delete cascade,
  inward_item_id uuid not null references inward_items(id) on delete restrict,
  calib_job_id   uuid references calib_jobs(id) on delete set null,
  qty            integer not null default 1,
  created_at     timestamptz default now(),
  unique (inward_item_id)
);

create table if not exists invoices (
  id                  uuid primary key default uuid_generate_v4(),
  invoice_no          text unique not null,
  party_id            uuid not null references parties(id),
  inward_bill_id      uuid references inward_bills(id),
  billing_firm_id     uuid references firms(id),
  dispatch_id         uuid references dispatches(id),
  gst_type            text default 'CGST/SGST' check (gst_type in ('CGST/SGST','IGST')),
  order_no            text default '',
  order_date          date,
  calib_discount_pct  numeric(5,2) default 0,
  repair_discount_pct numeric(5,2) default 0,
  pf_pct              numeric(5,2) default 0,
  pf_amount           numeric(12,2) default 0,
  courier_charge      numeric(12,2) default 0,
  cgst_amount         numeric(12,2) default 0,
  sgst_amount         numeric(12,2) default 0,
  igst_amount         numeric(12,2) default 0,
  round_off           numeric(6,2) default 0,
  dc_ref              text default '',
  invoice_date        date default current_date,
  amount              numeric default 0,
  gst_amount          numeric default 0,
  total               numeric default 0,
  status              text default 'draft',
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

create table if not exists invoice_items (
  id             uuid primary key default gen_random_uuid(),
  invoice_id     uuid not null references invoices(id) on delete cascade,
  inward_item_id uuid references inward_items(id) on delete set null,
  dispatch_id    uuid references dispatches(id) on delete set null,
  gauge_name     text not null,
  specification  text default '',
  identification text default '',
  dc_no          text default '',
  hsn_code       text default '998346',
  qty            integer not null default 1,
  calib_rate     numeric(12,2) not null default 0,
  repair_rate    numeric(12,2) not null default 0,
  line_total     numeric(12,2) not null default 0
);

create table if not exists receipts (
  id           uuid primary key default uuid_generate_v4(),
  receipt_no   text unique not null,
  party_id     uuid not null references parties(id),
  invoice_id   uuid not null references invoices(id),
  invoice_ref  text default '',
  receipt_date date default current_date,
  amount       numeric default 0,
  mode         text default 'cash',
  reference    text default '',
  created_at   timestamptz default now()
);
