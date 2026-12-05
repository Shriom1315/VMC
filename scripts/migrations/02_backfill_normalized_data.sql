-- ============================================================================
-- VMC Target Schema Migration — 02_backfill_normalized_data.sql
-- Idempotent backfill migrating legacy JSON-in-text blobs & repurposed columns
-- Run AFTER 01_target_schema.sql in Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Backfill dispatch_items from dispatches.tracking_no JSON { item_ids: [...] }
do $$
declare
  rec record;
  elem text;
  item_uuid uuid;
begin
  for rec in
    select id, tracking_no, job_id
    from dispatches
    where tracking_no is not null and tracking_no like '{%'
  loop
    begin
      for elem in
        select jsonb_array_elements_text((rec.tracking_no::jsonb)->'item_ids')
      loop
        begin
          item_uuid := elem::uuid;
          insert into dispatch_items (dispatch_id, inward_item_id, calib_job_id, qty)
          select rec.id, ii.id, cj.id, 1
          from inward_items ii
          left join calib_jobs cj on cj.inward_item_id = ii.id
          where ii.id = item_uuid
          on conflict (inward_item_id) do nothing;
        exception when others then
          -- Skip non-UUID entries safely
          null;
        end;
      end loop;
    exception when others then
      null;
    end;
  end loop;
end $$;

-- 2. Backfill invoice_items & structured billing metadata from invoices.dc_ref JSON
do $$
declare
  rec record;
  meta jsonb;
  it jsonb;
  firm_uuid uuid;
  party_gst text;
begin
  for rec in
    select i.id, i.party_id, i.dc_ref, i.gst_amount, p.gst_type
    from invoices i
    left join parties p on p.id = i.party_id
  loop
    meta := null;
    if rec.dc_ref is not null and rec.dc_ref like '{%' then
      begin
        meta := rec.dc_ref::jsonb;
      exception when others then
        meta := null;
      end;
    end if;

    party_gst := coalesce(rec.gst_type, 'CGST/SGST');

    if meta is not null then
      select id into firm_uuid
      from firms
      where lower(firm_name) = lower(coalesce(meta->>'billing_firm', ''))
      limit 1;

      update invoices set
        billing_firm_id     = coalesce(billing_firm_id, firm_uuid),
        gst_type            = party_gst,
        order_no            = coalesce(nullif(order_no, ''), coalesce(meta->>'order_no', '')),
        order_date          = coalesce(order_date, nullif(meta->>'order_date', '')::date),
        calib_discount_pct  = coalesce(nullif(meta->>'discount_calib_pct', '')::numeric, calib_discount_pct, 0),
        repair_discount_pct = coalesce(nullif(meta->>'discount_repair_pct', '')::numeric, repair_discount_pct, 0),
        pf_pct              = coalesce(nullif(meta->>'pf_pct', '')::numeric, pf_pct, 0),
        pf_amount           = coalesce(nullif(meta->>'pf_amount', '')::numeric, pf_amount, 0),
        courier_charge      = coalesce(nullif(meta->>'courier_ch', '')::numeric, courier_charge, 0),
        cgst_amount         = case when party_gst = 'IGST' then 0 else round(coalesce(rec.gst_amount, 0) / 2.0, 2) end,
        sgst_amount         = case when party_gst = 'IGST' then 0 else round(coalesce(rec.gst_amount, 0) / 2.0, 2) end,
        igst_amount         = case when party_gst = 'IGST' then coalesce(rec.gst_amount, 0) else 0 end
      where id = rec.id;

      if not exists (select 1 from invoice_items where invoice_id = rec.id)
         and jsonb_typeof(meta->'items') = 'array' then
        for it in select jsonb_array_elements(meta->'items')
        loop
          insert into invoice_items (
            invoice_id, gauge_name, specification, identification, dc_no,
            hsn_code, qty, calib_rate, repair_rate, line_total
          ) values (
            rec.id,
            coalesce(it->>'gauge_name', ''),
            coalesce(it->>'specification', ''),
            coalesce(it->>'identification', ''),
            coalesce(it->>'dc_no', ''),
            coalesce(it->>'hsn', '998346'),
            greatest(1, coalesce(nullif(it->>'qty', '')::integer, 1)),
            coalesce(nullif(it->>'calib_rate', '')::numeric, 0),
            coalesce(nullif(it->>'repair_rate', '')::numeric, 0),
            coalesce(nullif(it->>'amount', '')::numeric, 0)
          );
        end loop;
      end if;
    else
      update invoices set
        gst_type    = party_gst,
        cgst_amount = case when party_gst = 'IGST' then 0 else round(coalesce(rec.gst_amount, 0) / 2.0, 2) end,
        sgst_amount = case when party_gst = 'IGST' then 0 else round(coalesce(rec.gst_amount, 0) / 2.0, 2) end,
        igst_amount = case when party_gst = 'IGST' then coalesce(rec.gst_amount, 0) else 0 end
      where id = rec.id;
    end if;
  end loop;
end $$;

-- 3. Backfill scope_equipments from scopes.equipment_use_for_cali[] text array
do $$
declare
  s record;
  entry text;
  eq_name text;
  eq_code text;
  eq_uuid uuid;
begin
  for s in select id, equipment_use_for_cali from scopes where equipment_use_for_cali is not null
  loop
    foreach entry in array s.equipment_use_for_cali
    loop
      -- Format: "1. NAME || CODE || RANGE" or plain name
      eq_name := trim(regexp_replace(split_part(entry, '||', 1), '^\d+\.\s*', ''));
      eq_code := trim(split_part(entry, '||', 2));
      select id into eq_uuid from equipments
      where (eq_code <> '' and lower(code_no) = lower(eq_code))
         or lower(equipment_name) = lower(eq_name)
      limit 1;
      if eq_uuid is not null then
        insert into scope_equipments (scope_id, equipment_id)
        values (s.id, eq_uuid)
        on conflict do nothing;
      end if;
    end loop;
  end loop;
end $$;

-- 4. Backfill dial_table_steps from dial_table.remark JSON
do $$
declare
  d record;
  meta jsonb;
  st jsonb;
  idx integer;
begin
  for d in select id, remark from dial_table where remark is not null and remark like '{%'
  loop
    begin
      meta := d.remark::jsonb;
      if jsonb_typeof(meta->'steps') = 'array'
         and not exists (select 1 from dial_table_steps where dial_table_id = d.id) then
        idx := 1;
        for st in select jsonb_array_elements(meta->'steps')
        loop
          insert into dial_table_steps (
            dial_table_id, turn_no, range_label, nominal_val, is_reading_pt, display_order
          ) values (
            d.id,
            coalesce(nullif(st->>'turn', '')::integer, 0),
            coalesce(st->>'range', ''),
            coalesce(nullif(st->>'value', '')::numeric, 0),
            coalesce((st->>'reading')::boolean, true),
            idx
          );
          idx := idx + 1;
        end loop;
      end if;
    exception when others then
      null;
    end;
  end loop;
end $$;

-- 5. Backfill instrument_repair_parts from instrument_repairs.repair_action JSON
do $$
declare
  r record;
  parts jsonb;
  p jsonb;
begin
  for r in select id, repair_action from instrument_repairs where repair_action is not null and repair_action like '[%'
  loop
    begin
      parts := r.repair_action::jsonb;
      if jsonb_typeof(parts) = 'array'
         and not exists (select 1 from instrument_repair_parts where repair_id = r.id) then
        for p in select jsonb_array_elements(parts)
        loop
          insert into instrument_repair_parts (repair_id, part_desc, rate, make_or_other)
          values (
            r.id,
            coalesce(p->>'desc', p->>'description', ''),
            coalesce(nullif(p->>'rate', '')::numeric, 0),
            coalesce(p->>'makeOther', p->>'make', 'Original')
          );
        end loop;
      end if;
    exception when others then
      null;
    end;
  end loop;
end $$;

-- 6. Backfill typed numeric columns in thread_specs and taper_readings
update thread_specs set
  go_wear_max   = coalesce(go_wear_max,   nullif(regexp_replace(major_dia_max, '[^0-9.\-]', '', 'g'), '')::numeric),
  go_wear_min   = coalesce(go_wear_min,   nullif(regexp_replace(major_dia_min, '[^0-9.\-]', '', 'g'), '')::numeric),
  go_wear_lmt   = coalesce(go_wear_lmt,   nullif(regexp_replace(pitch_dia_max, '[^0-9.\-]', '', 'g'), '')::numeric),
  nogo_wear_max = coalesce(nogo_wear_max, nullif(regexp_replace(pitch_dia_min, '[^0-9.\-]', '', 'g'), '')::numeric),
  nogo_wear_min = coalesce(nogo_wear_min, nullif(regexp_replace(minor_dia_min, '[^0-9.\-]', '', 'g'), '')::numeric),
  nogo_wear_lmt = coalesce(nogo_wear_lmt, nullif(regexp_replace(minor_dia_max, '[^0-9.\-]', '', 'g'), '')::numeric);

update taper_readings set
  plane_type    = coalesce(nullif(plane_type, ''), nullif(taper_ratio, ''), 'Gauge Plane'),
  pitch_dia_max = coalesce(pitch_dia_max, nullif(regexp_replace(small_end_dia, '[^0-9.\-]', '', 'g'), '')::numeric),
  pitch_dia_min = coalesce(pitch_dia_min, nullif(regexp_replace(large_end_dia, '[^0-9.\-]', '', 'g'), '')::numeric),
  max_step      = coalesce(max_step,      nullif(regexp_replace(gauge_length,  '[^0-9.\-]', '', 'g'), '')::numeric),
  basic_step    = coalesce(basic_step,    nullif(regexp_replace(standoff,      '[^0-9.\-]', '', 'g'), '')::numeric),
  min_step      = coalesce(min_step,      nullif(regexp_replace(is_std,        '[^0-9.\-]', '', 'g'), '')::numeric),
  total_length  = coalesce(total_length,  nullif(regexp_replace(remark,        '[^0-9.\-]', '', 'g'), '')::numeric);
