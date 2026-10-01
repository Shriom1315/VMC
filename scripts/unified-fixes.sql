-- ============================================================
-- Vikramaditya Metrology Center — Database Schema Synchronizer
-- Run in Supabase Dashboard → SQL Editor
-- ============================================================

-- 1. Uncertainty Records Table & Column Fixes
create table if not exists uncertainty_records (
  id                      uuid primary key default gen_random_uuid(),
  created_at              timestamptz default now()
);

alter table uncertainty_records add column if not exists master_equipment_name   text default '';
alter table uncertainty_records add column if not exists equipment_id            uuid references equipments(id);
alter table uncertainty_records alter column equipment_id drop not null;
alter table uncertainty_records add column if not exists accuracy_value          text default '';
alter table uncertainty_records add column if not exists accuracy_factor         text default '';
alter table uncertainty_records add column if not exists uncertainty_cert_value  text default '';
alter table uncertainty_records add column if not exists uncertainty_cert_factor text default '';
alter table uncertainty_records add column if not exists k_factor_value          text default '';
alter table uncertainty_records add column if not exists k_factor_factor         text default '';
alter table uncertainty_records add column if not exists list_count_iuc_value    text default '';
alter table uncertainty_records add column if not exists list_count_iuc_factor   text default '';
alter table uncertainty_records add column if not exists resolution_value        text default '';
alter table uncertainty_records add column if not exists resolution_factor       text default '';
alter table uncertainty_records add column if not exists repeatability_value     text default '';
alter table uncertainty_records add column if not exists repeatability_factor    text default '';

alter table uncertainty_records enable row level security;
drop policy if exists "auth_all_uncertainty_records" on uncertainty_records;
drop policy if exists "svc_all_uncertainty_records"  on uncertainty_records;
drop policy if exists "anon_all_uncertainty_records" on uncertainty_records;
create policy "anon_all_uncertainty_records" on uncertainty_records for all using (true) with check (true);

-- 2. Equipment History Ranges Fix
alter table equipment_history add column if not exists ranges jsonb default '[]'::jsonb;
alter table equipment_history add column if not exists master_equipment_name text default '';
alter table equipment_history alter column equipment_id drop not null;

-- 3. Custom PO Rates Party Name Fix
alter table custom_po_rates add column if not exists party_name text default '';
alter table custom_po_rates alter column party_id drop not null;

-- 4. Scope Registration Missing Fields Fix
alter table scopes add column if not exists valid_date text default '';
alter table scopes add column if not exists equipment_use_for_cali text[] default '{}';
alter table scopes add column if not exists master_equipment_list text default '';

-- 5. Open RLS for Internal Operations across custom tables
do $$
declare
  t text;
begin
  foreach t in array array[
    'uncertainty_records', 'equipment_history', 'custom_po_rates', 'scopes',
    'rates', 'firms', 'employees', 'instrument_repairs', 'taper_readings',
    'thread_specs', 'reading_masters', 'dial_table'
  ]
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "open_access_%1$s" on %1$I', t);
    execute format('create policy "open_access_%1$s" on %1$I for all using (true) with check (true)', t);
  end loop;
end $$;

-- 6. Lab ID Sequence & Auto-generation Trigger
create sequence if not exists lab_id_seq start 2;

create or replace function generate_lab_id()
returns text
language plpgsql
as $$
declare
  seq_val bigint;
begin
  select nextval('lab_id_seq') into seq_val;
  return 'VMC' || lpad(seq_val::text, 4, '0');
end;
$$;

create or replace function set_lab_id_if_empty()
returns trigger
language plpgsql
as $$
begin
  if NEW.lab_id is null or trim(NEW.lab_id) = '' then
    NEW.lab_id := generate_lab_id();
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_set_lab_id on inward_items;
create trigger trg_set_lab_id
  before insert on inward_items
  for each row
  execute function set_lab_id_if_empty();

