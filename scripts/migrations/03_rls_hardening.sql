-- ============================================================================
-- VMC Target Security Hardening — 03_rls_hardening.sql
-- Removes all permissive USING (true) anonymous policies and enforces
-- authenticated + JWT-role-based Row Level Security across all tables.
-- Run AFTER 01_target_schema.sql and 02_backfill_normalized_data.sql.
-- ============================================================================

create or replace function public.vmc_user_role()
returns text
language sql
stable
as $$
  select coalesce(auth.jwt() -> 'user_metadata' ->> 'role', 'staff');
$$;

do $$
declare
  t text;
  all_tables text[] := array[
    'firms', 'parties', 'employees', 'app_users', 'gauges', 'equipments',
    'equipment_ranges', 'equipment_history', 'uncertainty_records', 'scopes',
    'scope_equipments', 'thread_specs', 'taper_readings', 'reading_masters',
    'dial_table', 'dial_table_steps', 'instrument_repairs', 'instrument_repair_parts',
    'rates', 'custom_po_rates', 'inward_bills', 'inward_items', 'inward_item_parameters',
    'proforma_invoices', 'proforma_invoice_items', 'calib_jobs', 'calib_job_parameters',
    'calib_job_readings', 'calib_job_equipments', 'calib_type_a_readings',
    'quotations', 'quotation_items', 'purchase_orders', 'purchase_order_items',
    'dispatches', 'dispatch_items', 'invoices', 'invoice_items', 'receipts'
  ];
begin
  foreach t in array all_tables
  loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table %I enable row level security', t);

      -- Drop legacy open/inconsistent policy names
      execute format('drop policy if exists "open_access_%1$s" on %1$I', t);
      execute format('drop policy if exists "anon_all_%1$s" on %1$I', t);
      execute format('drop policy if exists "auth_all_%1$s" on %1$I', t);
      execute format('drop policy if exists "svc_all_%1$s" on %1$I', t);
      execute format('drop policy if exists "auth read %1$s" on %1$I', t);
      execute format('drop policy if exists "auth write %1$s" on %1$I', t);
      execute format('drop policy if exists "auth all %1$s" on %1$I', t);
      execute format('drop policy if exists "svc write %1$s" on %1$I', t);
      execute format('drop policy if exists "authenticated_all_%1$s" on %1$I', t);
      execute format('drop policy if exists "service_all_%1$s" on %1$I', t);
      execute format('drop policy if exists "vmc_auth_read_%1$s" on %1$I', t);
      execute format('drop policy if exists "vmc_auth_write_%1$s" on %1$I', t);
      execute format('drop policy if exists "vmc_svc_all_%1$s" on %1$I', t);

      -- Service role retains full administrative access
      execute format(
        'create policy "vmc_svc_all_%1$s" on %1$I for all using (auth.role() = ''service_role'') with check (auth.role() = ''service_role'')',
        t
      );

      -- Authenticated users can read operational records
      execute format(
        'create policy "vmc_auth_read_%1$s" on %1$I for select using (auth.role() = ''authenticated'')',
        t
      );
    end if;
  end loop;
end $$;

-- Operational write policies by role
do $$
declare
  t text;
  staff_write_tables text[] := array[
    'inward_bills', 'inward_items', 'inward_item_parameters',
    'calib_jobs', 'calib_job_parameters', 'calib_job_readings',
    'calib_job_equipments', 'calib_type_a_readings',
    'dispatches', 'dispatch_items'
  ];
  manager_write_tables text[] := array[
    'parties', 'gauges', 'equipments', 'equipment_ranges', 'equipment_history',
    'uncertainty_records', 'thread_specs', 'taper_readings', 'reading_masters',
    'dial_table', 'dial_table_steps', 'instrument_repairs', 'instrument_repair_parts',
    'rates', 'custom_po_rates', 'proforma_invoices', 'proforma_invoice_items',
    'quotations', 'quotation_items', 'purchase_orders', 'purchase_order_items',
    'invoices', 'invoice_items', 'receipts'
  ];
  admin_only_tables text[] := array[
    'firms', 'employees', 'app_users', 'scopes', 'scope_equipments'
  ];
begin
  foreach t in array staff_write_tables loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'create policy "vmc_auth_write_%1$s" on %1$I for all using (auth.role() = ''authenticated'' and public.vmc_user_role() in (''admin'',''manager'',''staff'')) with check (auth.role() = ''authenticated'' and public.vmc_user_role() in (''admin'',''manager'',''staff''))',
        t
      );
    end if;
  end loop;

  foreach t in array manager_write_tables loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'create policy "vmc_auth_write_%1$s" on %1$I for all using (auth.role() = ''authenticated'' and public.vmc_user_role() in (''admin'',''manager'')) with check (auth.role() = ''authenticated'' and public.vmc_user_role() in (''admin'',''manager''))',
        t
      );
    end if;
  end loop;

  foreach t in array admin_only_tables loop
    if to_regclass('public.' || t) is not null then
      execute format(
        'create policy "vmc_auth_write_%1$s" on %1$I for all using (auth.role() = ''authenticated'' and public.vmc_user_role() = ''admin'') with check (auth.role() = ''authenticated'' and public.vmc_user_role() = ''admin'')',
        t
      );
    end if;
  end loop;
end $$;
