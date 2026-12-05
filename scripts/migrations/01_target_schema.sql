-- ============================================================================
-- VMC Target Schema Migration — 01_target_schema.sql
-- Safe, additive, idempotent DDL (PostgreSQL / Supabase)
-- Run in Supabase Dashboard -> SQL Editor AFTER taking a database backup.
-- ============================================================================

create extension if not exists "uuid-ossp";

-- 1. Firms: statutory, NABL, and tax metadata
alter table if exists firms
  add column if not exists sac_code        text default '998346',
  add column if not exists state_code      text default '27',
  add column if not exists nabl_cert_no    text default '',
  add column if not exists nabl_valid_upto date,
  add column if not exists cst_no          text default '',
  add column if not exists sst_no          text default '',
  add column if not exists updated_at      timestamptz default now();

-- 2. Parties: contact person, linked party defaults, and soft-delete flag
alter table if exists parties
  add column if not exists contact_person    text default '',
  add column if not exists billing_party_id  uuid references parties(id),
  add column if not exists delivery_party_id uuid references parties(id),
  add column if not exists access_party_id   uuid references parties(id),
  add column if not exists is_active         boolean not null default true,
  add column if not exists updated_at        timestamptz default now();

-- 3. Inward Bills: billing/delivery/access party FKs & lab person designation
alter table if exists inward_bills
  add column if not exists billing_party_id       uuid references parties(id),
  add column if not exists delivery_party_id      uuid references parties(id),
  add column if not exists access_party_id        uuid references parties(id),
  add column if not exists lab_person_designation text default '',
  add column if not exists updated_at             timestamptz default now();

-- 4. Inward Item Parameters (normalized Go/No-Go/Thread/Taper/Range limits)
create table if not exists inward_item_parameters (
  id              uuid primary key default gen_random_uuid(),
  inward_item_id  uuid not null references inward_items(id) on delete cascade,
  parameter_name  text not null,
  basic_size      numeric(12,4),
  spec_limit_max  numeric(12,4),
  spec_limit_min  numeric(12,4),
  wear_limit      numeric(12,4),
  unit            text default 'mm',
  display_order   integer not null default 1,
  created_at      timestamptz default now()
);
create index if not exists idx_inward_item_params_item on inward_item_parameters(inward_item_id);

-- 5. Proforma Invoices / Order Acceptance (OA)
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
  id              uuid primary key default gen_random_uuid(),
  pi_id           uuid not null references proforma_invoices(id) on delete cascade,
  inward_item_id  uuid references inward_items(id) on delete set null,
  description     text not null,
  specification   text default '',
  identification  text default '',
  calib_rate      numeric(12,2) default 0,
  repair_rate     numeric(12,2) default 0,
  line_total      numeric(12,2) default 0
);

-- 6. Calibration Jobs: scope link, NABL flag, Type-A repeatability & history FK
alter table if exists calib_jobs
  add column if not exists scope_id        uuid references scopes(id),
  add column if not exists is_nabl         boolean not null default true,
  add column if not exists cal_type        text default 'Fully' check (cal_type in ('Fully','Partially')),
  add column if not exists overall_result  text default 'pending' check (overall_result in ('pending','pass','wear','fail')),
  add column if not exists expanded_unc_mm numeric(10,5),
  add column if not exists updated_at      timestamptz default now();

alter table if exists calib_job_equipments
  add column if not exists equipment_history_id uuid references equipment_history(id);

create table if not exists calib_type_a_readings (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references calib_jobs(id) on delete cascade,
  reading_no   smallint not null check (reading_no between 1 and 10),
  reading_val  numeric(12,5) not null,
  mean_val     numeric(12,5),
  std_dev_um   numeric(12,5),
  type_a_unc   numeric(12,5),
  created_at   timestamptz default now(),
  unique (job_id, reading_no)
);

-- 7. Outward / Dispatch Normalization
alter table if exists dispatches
  alter column job_id drop not null;

create table if not exists dispatch_items (
  id              uuid primary key default gen_random_uuid(),
  dispatch_id     uuid not null references dispatches(id) on delete cascade,
  inward_item_id  uuid not null references inward_items(id) on delete restrict,
  calib_job_id    uuid references calib_jobs(id) on delete set null,
  qty             integer not null default 1,
  created_at      timestamptz default now(),
  unique (inward_item_id)
);
create index if not exists idx_dispatch_items_dispatch on dispatch_items(dispatch_id);

-- 8. Billing / Invoices Normalization
alter table if exists invoices
  add column if not exists billing_firm_id     uuid references firms(id),
  add column if not exists dispatch_id         uuid references dispatches(id),
  add column if not exists gst_type            text default 'CGST/SGST' check (gst_type in ('CGST/SGST','IGST')),
  add column if not exists order_no            text default '',
  add column if not exists order_date          date,
  add column if not exists calib_discount_pct  numeric(5,2) default 0,
  add column if not exists repair_discount_pct numeric(5,2) default 0,
  add column if not exists pf_pct              numeric(5,2) default 0,
  add column if not exists pf_amount           numeric(12,2) default 0,
  add column if not exists courier_charge      numeric(12,2) default 0,
  add column if not exists cgst_amount         numeric(12,2) default 0,
  add column if not exists sgst_amount         numeric(12,2) default 0,
  add column if not exists igst_amount         numeric(12,2) default 0,
  add column if not exists round_off           numeric(6,2) default 0,
  add column if not exists updated_at          timestamptz default now();

create table if not exists invoice_items (
  id              uuid primary key default gen_random_uuid(),
  invoice_id      uuid not null references invoices(id) on delete cascade,
  inward_item_id  uuid references inward_items(id) on delete set null,
  dispatch_id     uuid references dispatches(id) on delete set null,
  gauge_name      text not null,
  specification   text default '',
  identification  text default '',
  dc_no           text default '',
  hsn_code        text default '998346',
  qty             integer not null default 1,
  calib_rate      numeric(12,2) not null default 0,
  repair_rate     numeric(12,2) not null default 0,
  line_total      numeric(12,2) not null default 0
);
create index if not exists idx_invoice_items_invoice on invoice_items(invoice_id);

-- 9. Rates & Custom PO Rates: Range-based pricing + FK link
alter table if exists rates
  add column if not exists range_from numeric(12,4),
  add column if not exists range_to   numeric(12,4);

alter table if exists custom_po_rates
  add column if not exists rate_id    uuid references rates(id) on delete set null,
  add column if not exists range_from numeric(12,4),
  add column if not exists range_to   numeric(12,4),
  add column if not exists po_rate    numeric(12,2) default 0;

-- 10. Dial Table Steps & Instrument Repair Parts
create table if not exists dial_table_steps (
  id              uuid primary key default gen_random_uuid(),
  dial_table_id   uuid not null references dial_table(id) on delete cascade,
  turn_no         integer not null default 0,
  range_label     text default '',
  nominal_val     numeric(12,4) not null,
  is_reading_pt   boolean not null default true,
  display_order   integer not null default 1
);
create index if not exists idx_dial_table_steps_parent on dial_table_steps(dial_table_id);

create table if not exists instrument_repair_parts (
  id              uuid primary key default gen_random_uuid(),
  repair_id       uuid not null references instrument_repairs(id) on delete cascade,
  part_desc       text not null,
  rate            numeric(12,2) not null default 0,
  make_or_other   text default 'Original'
);
create index if not exists idx_repair_parts_parent on instrument_repair_parts(repair_id);

-- 11. Thread Specs & Taper Readings: Explicit Typed Limit Columns
alter table if exists thread_specs
  add column if not exists go_wear_max   numeric(12,4),
  add column if not exists go_wear_min   numeric(12,4),
  add column if not exists go_wear_lmt   numeric(12,4),
  add column if not exists nogo_wear_max numeric(12,4),
  add column if not exists nogo_wear_min numeric(12,4),
  add column if not exists nogo_wear_lmt numeric(12,4);

alter table if exists taper_readings
  add column if not exists plane_type     text default 'Gauge Plane',
  add column if not exists pitch_dia_max  numeric(12,4),
  add column if not exists pitch_dia_min  numeric(12,4),
  add column if not exists max_step       numeric(12,4),
  add column if not exists basic_step     numeric(12,4),
  add column if not exists min_step       numeric(12,4),
  add column if not exists total_length   numeric(12,4);

-- 12. Performance Indexes & Uniqueness Guards
create unique index if not exists uq_inward_items_lab_id on inward_items(lab_id);
create index if not exists idx_inward_items_bill   on inward_items(inward_bill_id);
create index if not exists idx_calib_jobs_item     on calib_jobs(inward_item_id);
create index if not exists idx_calib_jobs_party    on calib_jobs(party_id);
create index if not exists idx_invoices_party      on invoices(party_id);
create index if not exists idx_receipts_invoice    on receipts(invoice_id);
create index if not exists idx_equip_hist_equip    on equipment_history(equipment_id);
