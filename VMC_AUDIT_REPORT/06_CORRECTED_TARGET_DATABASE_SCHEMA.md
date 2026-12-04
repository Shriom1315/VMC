# 06 — Corrected Target Database Schema & Migration Strategy

> [!IMPORTANT]
> Per audit instructions, **NO SQL has been executed** against Supabase. This document defines the recommended PostgreSQL target schema and a zero-data-loss migration plan for approval.

---

## 1. Target Schema Architecture Principles

1. **Preserve all 31 existing UUID-keyed tables** while adding missing normalized child tables (`inward_item_parameters`, `dispatch_items`, `invoice_items`, `proforma_invoices`, `proforma_invoice_items`, `calib_type_a_readings`, `dial_table_steps`, `instrument_repair_parts`).
2. **Eliminate all JSON-in-text packing** (`dispatches.tracking_no`, `invoices.dc_ref`, `dial_table.remark`, `instrument_repairs.fault_description`/`repair_action`, `scopes.equipment_use_for_cali`).
3. **Use strict `numeric(12,4)` / `numeric(12,2)` / `date` types** for metrological limits, readings, uncertainties, rates, and dates.
4. **Enforce ISO 17025 traceability:** Every `calib_job` links to `inward_item_id`, `scope_id`, `calibrated_by_id`, `approved_by_id`, `calib_job_equipments` (referencing `equipment_history.id` so certificate history preserves which master calibration certificate was valid at calibration time!), `calib_job_parameters`, `calib_job_readings`, and `calib_type_a_readings`.
5. **Lock down Row Level Security (RLS):** Remove all `USING (true)` policies; enforce `auth.role() = 'authenticated'` + role claims (`admin`, `manager`, `staff`).

---

## 2. Target PostgreSQL DDL (New Tables & Schema Corrections)

```sql
-- ============================================================================
-- VMC Target Schema Extensions & Normalization DDL (PostgreSQL / Supabase)
-- DO NOT EXECUTE WITHOUT BACKUP & APPROVAL
-- ============================================================================

-- 1. Firms: add statutory, NABL, and tax metadata
ALTER TABLE firms
  ADD COLUMN IF NOT EXISTS sac_code        text DEFAULT '998346',
  ADD COLUMN IF NOT EXISTS state_code      text DEFAULT '27',
  ADD COLUMN IF NOT EXISTS nabl_cert_no    text DEFAULT '',
  ADD COLUMN IF NOT EXISTS nabl_valid_upto date,
  ADD COLUMN IF NOT EXISTS cst_no          text DEFAULT '',
  ADD COLUMN IF NOT EXISTS sst_no          text DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at      timestamptz DEFAULT now();

-- 2. Parties: add contact person, related party defaults, and soft-delete
ALTER TABLE parties
  ADD COLUMN IF NOT EXISTS contact_person    text DEFAULT '',
  ADD COLUMN IF NOT EXISTS billing_party_id  uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS delivery_party_id uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS access_party_id   uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS is_active         boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at        timestamptz DEFAULT now();

-- 3. Inward Bills: add billing/delivery/access party FKs & designation
ALTER TABLE inward_bills
  ADD COLUMN IF NOT EXISTS billing_party_id       uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS delivery_party_id      uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS access_party_id        uuid REFERENCES parties(id),
  ADD COLUMN IF NOT EXISTS lab_person_designation text DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at             timestamptz DEFAULT now();

-- 4. Inward Item Parameters (replaces missing inward_items.parameters)
CREATE TABLE IF NOT EXISTS inward_item_parameters (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inward_item_id  uuid NOT NULL REFERENCES inward_items(id) ON DELETE CASCADE,
  parameter_name  text NOT NULL, -- 'Go', 'No Go', 'Major Dia', etc.
  basic_size      numeric(12,4),
  spec_limit_max  numeric(12,4),
  spec_limit_min  numeric(12,4),
  wear_limit      numeric(12,4),
  unit            text DEFAULT 'mm',
  display_order   integer NOT NULL DEFAULT 1,
  created_at      timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_inward_item_params_item ON inward_item_parameters(inward_item_id);

-- 5. Proforma Invoices / Order Acceptance (Original open_pi / Pi_con)
CREATE TABLE IF NOT EXISTS proforma_invoices (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pi_no               text UNIQUE NOT NULL,
  inward_bill_id      uuid NOT NULL REFERENCES inward_bills(id) ON DELETE RESTRICT,
  party_id            uuid NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
  pi_date             date NOT NULL DEFAULT CURRENT_DATE,
  calib_discount_pct  numeric(5,2) DEFAULT 0,
  repair_discount_pct numeric(5,2) DEFAULT 0,
  pf_pct              numeric(5,2) DEFAULT 0,
  courier_charge      numeric(12,2) DEFAULT 0,
  gst_pct             numeric(5,2) DEFAULT 18,
  net_amount          numeric(12,2) DEFAULT 0,
  gross_amount        numeric(12,2) DEFAULT 0,
  created_by          uuid REFERENCES employees(id),
  created_at          timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS proforma_invoice_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pi_id           uuid NOT NULL REFERENCES proforma_invoices(id) ON DELETE CASCADE,
  inward_item_id  uuid REFERENCES inward_items(id) ON DELETE SET NULL,
  description     text NOT NULL,
  specification   text DEFAULT '',
  identification  text DEFAULT '',
  calib_rate      numeric(12,2) DEFAULT 0,
  repair_rate     numeric(12,2) DEFAULT 0,
  line_total      numeric(12,2) DEFAULT 0
);

-- 6. Calibration Jobs: link scope, NABL flag, Type-A, and master cert history
ALTER TABLE calib_jobs
  ADD COLUMN IF NOT EXISTS scope_id              uuid REFERENCES scopes(id),
  ADD COLUMN IF NOT EXISTS is_nabl               boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cal_type              text DEFAULT 'Fully' CHECK (cal_type IN ('Fully','Partially')),
  ADD COLUMN IF NOT EXISTS overall_result        text DEFAULT 'pending' CHECK (overall_result IN ('pending','pass','wear','fail')),
  ADD COLUMN IF NOT EXISTS expanded_unc_mm       numeric(10,5),
  ADD COLUMN IF NOT EXISTS updated_at            timestamptz DEFAULT now();

ALTER TABLE calib_job_equipments
  ADD COLUMN IF NOT EXISTS equipment_history_id  uuid REFERENCES equipment_history(id);

CREATE TABLE IF NOT EXISTS calib_type_a_readings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       uuid NOT NULL REFERENCES calib_jobs(id) ON DELETE CASCADE,
  reading_no   smallint NOT NULL CHECK (reading_no BETWEEN 1 AND 10),
  reading_val  numeric(12,5) NOT NULL,
  mean_val     numeric(12,5),
  std_dev_um   numeric(12,5),
  type_a_unc   numeric(12,5),
  created_at   timestamptz DEFAULT now(),
  UNIQUE (job_id, reading_no)
);

-- 7. Outward / Dispatch Normalization (replaces tracking_no JSON & fallback job_id)
ALTER TABLE dispatches
  ALTER COLUMN job_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS dispatch_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_id     uuid NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
  inward_item_id  uuid NOT NULL REFERENCES inward_items(id) ON DELETE RESTRICT,
  calib_job_id    uuid REFERENCES calib_jobs(id) ON DELETE SET NULL,
  qty             integer NOT NULL DEFAULT 1,
  created_at      timestamptz DEFAULT now(),
  UNIQUE (inward_item_id) -- prevents double-dispatching the same inward item
);
CREATE INDEX IF NOT EXISTS idx_dispatch_items_dispatch ON dispatch_items(dispatch_id);

-- 8. Billing / Invoices Normalization (replaces dc_ref JSON packing & adds GST split)
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS billing_firm_id     uuid REFERENCES firms(id),
  ADD COLUMN IF NOT EXISTS dispatch_id         uuid REFERENCES dispatches(id),
  ADD COLUMN IF NOT EXISTS gst_type            text DEFAULT 'CGST/SGST' CHECK (gst_type IN ('CGST/SGST','IGST')),
  ADD COLUMN IF NOT EXISTS order_no            text DEFAULT '',
  ADD COLUMN IF NOT EXISTS order_date          date,
  ADD COLUMN IF NOT EXISTS calib_discount_pct  numeric(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS repair_discount_pct numeric(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pf_pct              numeric(5,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pf_amount           numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS courier_charge      numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_amount         numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount         numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount         numeric(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS round_off           numeric(6,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_at          timestamptz DEFAULT now();

CREATE TABLE IF NOT EXISTS invoice_items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id      uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  inward_item_id  uuid REFERENCES inward_items(id) ON DELETE SET NULL,
  dispatch_id     uuid REFERENCES dispatches(id) ON DELETE SET NULL,
  gauge_name      text NOT NULL,
  specification   text DEFAULT '',
  identification  text DEFAULT '',
  dc_no           text DEFAULT '',
  hsn_code        text DEFAULT '998346',
  qty             integer NOT NULL DEFAULT 1,
  calib_rate      numeric(12,2) NOT NULL DEFAULT 0,
  repair_rate     numeric(12,2) NOT NULL DEFAULT 0,
  line_total      numeric(12,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON invoice_items(invoice_id);

-- 9. Rates & Custom PO Rates: Range-based pricing + FK link
ALTER TABLE rates
  ADD COLUMN IF NOT EXISTS range_from numeric(12,4),
  ADD COLUMN IF NOT EXISTS range_to   numeric(12,4);

ALTER TABLE custom_po_rates
  ADD COLUMN IF NOT EXISTS rate_id    uuid REFERENCES rates(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS range_from numeric(12,4),
  ADD COLUMN IF NOT EXISTS range_to   numeric(12,4),
  ADD COLUMN IF NOT EXISTS po_rate    numeric(12,2) DEFAULT 0;

-- 10. Dial Table Steps & Instrument Repair Parts Normalization
CREATE TABLE IF NOT EXISTS dial_table_steps (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dial_table_id   uuid NOT NULL REFERENCES dial_table(id) ON DELETE CASCADE,
  turn_no         integer NOT NULL DEFAULT 0,
  range_label     text DEFAULT '',
  nominal_val     numeric(12,4) NOT NULL,
  is_reading_pt   boolean NOT NULL DEFAULT true,
  display_order   integer NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS instrument_repair_parts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  repair_id       uuid NOT NULL REFERENCES instrument_repairs(id) ON DELETE CASCADE,
  part_desc       text NOT NULL,
  rate            numeric(12,2) NOT NULL DEFAULT 0,
  make_or_other   text DEFAULT 'Original'
);

-- 11. Thread Specs & Taper Readings: Explicit Limit Columns
ALTER TABLE thread_specs
  ADD COLUMN IF NOT EXISTS go_wear_max   numeric(12,4),
  ADD COLUMN IF NOT EXISTS go_wear_min   numeric(12,4),
  ADD COLUMN IF NOT EXISTS go_wear_lmt   numeric(12,4),
  ADD COLUMN IF NOT EXISTS nogo_wear_max numeric(12,4),
  ADD COLUMN IF NOT EXISTS nogo_wear_min numeric(12,4),
  ADD COLUMN IF NOT EXISTS nogo_wear_lmt numeric(12,4);

ALTER TABLE taper_readings
  ADD COLUMN IF NOT EXISTS plane_type     text DEFAULT 'Gauge Plane',
  ADD COLUMN IF NOT EXISTS pitch_dia_max  numeric(12,4),
  ADD COLUMN IF NOT EXISTS pitch_dia_min  numeric(12,4),
  ADD COLUMN IF NOT EXISTS max_step       numeric(12,4),
  ADD COLUMN IF NOT EXISTS basic_step     numeric(12,4),
  ADD COLUMN IF NOT EXISTS min_step       numeric(12,4),
  ADD COLUMN IF NOT EXISTS total_length   numeric(12,4);

-- 12. Performance Indexes & Uniqueness Guards
CREATE UNIQUE INDEX IF NOT EXISTS uq_inward_items_lab_id ON inward_items(lab_id);
CREATE INDEX IF NOT EXISTS idx_inward_items_bill   ON inward_items(inward_bill_id);
CREATE INDEX IF NOT EXISTS idx_calib_jobs_item     ON calib_jobs(inward_item_id);
CREATE INDEX IF NOT EXISTS idx_calib_jobs_party    ON calib_jobs(party_id);
CREATE INDEX IF NOT EXISTS idx_invoices_party      ON invoices(party_id);
CREATE INDEX IF NOT EXISTS idx_receipts_invoice    ON receipts(invoice_id);
CREATE INDEX IF NOT EXISTS idx_equip_hist_equip    ON equipment_history(equipment_id);
```

---

## 3. Safe Zero-Data-Loss Migration Strategy

1. **Pre-Migration Backup:** Export all 31 live tables via `pg_dump --schema-only` and `pg_dump --data-only` before running any DDL.
2. **Additive Schema Phase:** Run `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` and `CREATE TABLE IF NOT EXISTS` statements above (non-breaking to existing queries).
3. **Data Backfill Scripts (Idempotent SQL / TS):**
   - **Outward (`dispatches` -> `dispatch_items`):** Parse valid JSON from `dispatches.tracking_no` (`item_ids[]`) and insert `(dispatch_id, inward_item_id)` into `dispatch_items` with `ON CONFLICT DO NOTHING`.
   - **Invoices (`invoices` -> `invoice_items` & GST columns):** Parse valid JSON from `invoices.dc_ref` (`items[]`, `pf_pct`, `pf_amount`, `courier_ch`, `order_no`, `order_date`, `billing_firm`), match `billing_firm` to `firms.id`, populate `invoice_items`, and backfill `cgst_amount = gst_amount/2`, `sgst_amount = gst_amount/2` (or `igst_amount` if `party.gst_type = 'IGST'`).
   - **Scopes (`scopes.equipment_use_for_cali[]` -> `scope_equipments`):** Parse `"name || code || range"` entries, match to `equipments.id`, and insert into `scope_equipments`.
   - **Dial Table & Repairs:** Parse JSON from `dial_table.remark` and `instrument_repairs.repair_action` into `dial_table_steps` and `instrument_repair_parts`.
   - **Thread & Taper:** Copy repurposed text fields (`major_dia_max`, etc.) into typed `numeric(12,4)` columns using safe `NULLIF(trim(col), '')::numeric` casts.
4. **Application Cutover & RLS Hardening:** Deploy updated frontend reading/writing the new normalized tables; drop `open_access_*` `USING (true)` policies; enforce authenticated + role-based RLS policies; regenerate/sync `schema.sql`.
