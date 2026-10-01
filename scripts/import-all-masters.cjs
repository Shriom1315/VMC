const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');
const { createClient } = require('@supabase/supabase-js');

const env = dotenv.parse(fs.readFileSync('.env'));
const client = createClient(
  env.VITE_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY || env.VITE_SUPABASE_ANON_KEY
);

function parseExcelDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    const d = new Date(Math.round((val - 25569) * 86400 * 1000));
    return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed || trimmed === '-' || trimmed === '--') return null;
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? null : d.toISOString().split('T')[0];
  }
  return null;
}

async function run() {
  console.log('--- STARTING BULK IMPORT OF 5 MASTER SHEETS ---');
  const dataDir = path.join(__dirname, '..', 'DataToAdd');

  // 1. Equipments (needed first so equipment_history can link)
  console.log('\n1. Processing equipmentmaster.xlsx -> equipments...');
  const eqPath = path.join(dataDir, 'equipmentmaster.xlsx');
  const eqWb = XLSX.readFile(eqPath);
  const eqRows = XLSX.utils.sheet_to_json(eqWb.Sheets[eqWb.SheetNames[0]]);
  
  // Existing equipments
  const { data: existingEq } = await client.from('equipments').select('id, code_no, equipment_name');
  const eqCodeMap = new Map();
  (existingEq || []).forEach(e => {
    if (e.code_no) eqCodeMap.set(e.code_no.trim().toLowerCase(), e.id);
  });

  const eqPayload = [];
  for (const r of eqRows) {
    const code = String(r['Code'] || '').trim();
    const name = String(r['Eq Name'] || '').trim();
    if (!name) continue;
    
    // Check if already in DB by code_no or name
    if (code && eqCodeMap.has(code.toLowerCase())) continue;

    eqPayload.push({
      equipment_name: name,
      code_no: code,
      serial_no: String(r['Sr.No.'] || '').trim(),
      cal_agency: String(r['Cal Agency'] || '').trim(),
      size_range: String(r['Range'] || '').trim(),
      periodicity_no: String(r['Periodicity'] || '').trim(),
      reference_std: '',
      least_count: '',
      make: '',
      equipment_location: '-',
      mgf_date: null,
      date_of_installation: null,
    });
  }

  if (eqPayload.length > 0) {
    const { data: insertedEq, error: eqErr } = await client.from('equipments').insert(eqPayload).select();
    if (eqErr) console.error('Error inserting equipments:', eqErr.message);
    else {
      console.log(`Inserted ${insertedEq.length} equipments.`);
      (insertedEq || []).forEach(e => {
        if (e.code_no) eqCodeMap.set(e.code_no.trim().toLowerCase(), e.id);
      });
    }
  } else {
    console.log('No new equipments to insert.');
  }

  // 2. Equipment History
  console.log('\n2. Processing equipmenthistory.xlsx -> equipment_history...');
  const ehPath = path.join(dataDir, 'equipmenthistory.xlsx');
  const ehWb = XLSX.readFile(ehPath);
  const ehRows = XLSX.utils.sheet_to_json(ehWb.Sheets[ehWb.SheetNames[0]]);

  const ehPayload = [];
  for (const r of ehRows) {
    const code = String(r['Code No'] || '').trim();
    const stdEquip = String(r['StdEquip'] || '').trim();
    if (!stdEquip && !code) continue;

    const info = String(r['Cal Certiinfo'] || '');
    const parts = info.split(',').map(s => s.trim()).filter(Boolean);
    const calCertiNo = parts[0] || '';
    const calDate = parts[1] ? parseExcelDate(parts[1]) || parts[1] : null;
    const dueDate = parseExcelDate(r['Cal Due Date']);

    const matchedEqId = code ? eqCodeMap.get(code.toLowerCase()) : null;

    ehPayload.push({
      equipment_id: matchedEqId || null,
      master_equipment_name: stdEquip,
      cal_certi_no: calCertiNo,
      calibration_date: calDate,
      calibration_due_dt: dueDate,
      remark: String(r['Remark'] || 'OK').trim(),
      cal_by: 'Mikronix Calibration Center',
      traceability: code,
      format_no: 'VMC/F/01',
    });
  }

  if (ehPayload.length > 0) {
    const { data: insertedEh, error: ehErr } = await client.from('equipment_history').insert(ehPayload).select();
    if (ehErr) console.error('Error inserting equipment_history:', ehErr.message);
    else console.log(`Inserted ${insertedEh.length} equipment history records.`);
  }

  // 3. Parties
  console.log('\n3. Processing partymastersheet.xlsx -> parties...');
  const partyPath = path.join(dataDir, 'partymastersheet.xlsx');
  const partyWb = XLSX.readFile(partyPath);
  const partyRows = XLSX.utils.sheet_to_json(partyWb.Sheets[partyWb.SheetNames[0]]);

  const { data: existingParties } = await client.from('parties').select('name, address');
  const partyKeySet = new Set((existingParties || []).map(p => `${p.name.trim().toLowerCase()}|${(p.address || '').trim().toLowerCase()}`));

  const partyPayload = [];
  for (const r of partyRows) {
    const name = String(r['Party Name'] || '').trim();
    if (!name) continue;
    const address = String(r['Address'] === '-' ? '' : (r['Address'] || '')).trim();
    const key = `${name.toLowerCase()}|${address.toLowerCase()}`;
    if (partyKeySet.has(key)) continue;
    partyKeySet.add(key);

    const contact = String(r['ContactNo'] === '-' || r['ContactNo'] === '--' ? '' : (r['ContactNo'] || '')).trim();
    const gstNo = String(r['GSTNO'] === '-' || r['GSTNO'] === '--' ? '' : (r['GSTNO'] || '')).trim();
    const email = String(r['EmailID'] === '-' || r['EmailID'] === '--' ? '' : (r['EmailID'] || '')).trim();

    partyPayload.push({
      name,
      address,
      contact,
      gst_no: gstNo,
      email,
      gst_type: 'CGST/SGST',
      other_access: 'No',
      billing_rate_type: 'Fixed Discount %',
      discount_rate: 0,
      collab_method: 'Lab Method',
      reporting_method: 'Lab Format',
      collation_method: 'By Hand',
      dispatch_method: 'By Hand',
      compliance: 'Required',
      decision_rule: 'Yes',
    });
  }

  if (partyPayload.length > 0) {
    // Insert in chunks of 100 to avoid payload size limits
    let totalInserted = 0;
    for (let i = 0; i < partyPayload.length; i += 100) {
      const chunk = partyPayload.slice(i, i + 100);
      const { data: ins, error: pErr } = await client.from('parties').insert(chunk).select();
      if (pErr) console.error('Error inserting parties chunk:', pErr.message);
      else totalInserted += (ins || []).length;
    }
    console.log(`Inserted ${totalInserted} parties.`);
  } else {
    console.log('No new parties to insert.');
  }

  // 4. Gauges
  console.log('\n4. Processing GUAGEMASTER.xlsx -> gauges...');
  const gaugePath = path.join(dataDir, 'GUAGEMASTER.xlsx');
  const gaugeWb = XLSX.readFile(gaugePath);
  const gaugeRows = XLSX.utils.sheet_to_json(gaugeWb.Sheets[gaugeWb.SheetNames[0]]);

  const { data: existingGauges } = await client.from('gauges').select('gauge_name, cert_code');
  const gaugeKeySet = new Set((existingGauges || []).map(g => `${(g.gauge_name || '').trim().toLowerCase()}|${(g.cert_code || '').trim().toLowerCase()}`));

  const gaugePayload = [];
  for (const r of gaugeRows) {
    const name = String(r['GNME'] || '').trim();
    if (!name) continue;
    const certCode = String(r['GAUGE CODE'] || '').trim();
    const key = `${name.toLowerCase()}|${certCode.toLowerCase()}`;
    if (gaugeKeySet.has(key)) continue;
    gaugeKeySet.add(key);

    const isNo = String(r['IS STD'] === '-' ? '' : (r['IS STD'] || '')).trim();
    const calMethod = String(r['CALI METHOD'] || '').trim();
    const nablNo = String(r['NABLE F NO'] || '').trim();
    const nonNablNo = String(r['NON NABLE F NO'] || '').trim();
    const dsfNo = String(r['DSFNO'] || '').trim();
    const encCond = String(r['ENC.COND.'] || '20°C ± 2°C & Humidity 40 to 60 % Rh.').trim();

    gaugePayload.push({
      gauge_name: name,
      is_no: isNo,
      cert_code: certCode,
      calibration_method: calMethod,
      nabl_no: nablNo,
      non_nabl_no: nonNablNo,
      raw_datasheet_frmt: dsfNo,
      datasheet: dsfNo,
      env_conditions: encCond,
      gauge_type: 'Plain Plug Gauge',
      certificate: certCode,
      calibration: calMethod,
    });
  }

  if (gaugePayload.length > 0) {
    const { data: insG, error: gErr } = await client.from('gauges').insert(gaugePayload).select();
    if (gErr) console.error('Error inserting gauges:', gErr.message);
    else console.log(`Inserted ${insG.length} gauges.`);
  } else {
    console.log('No new gauges to insert.');
  }

  // 5. Scopes
  console.log('\n5. Processing scopemaster.xlsx -> scopes...');
  const scopePath = path.join(dataDir, 'scopemaster.xlsx');
  const scopeWb = XLSX.readFile(scopePath);
  const scopeRows = XLSX.utils.sheet_to_json(scopeWb.Sheets[scopeWb.SheetNames[0]]);

  const { data: existingScopes } = await client.from('scopes').select('gauge_type, range_from, range_to');
  const scopeKeySet = new Set((existingScopes || []).map(s => `${(s.gauge_type || '').trim().toLowerCase()}|${(s.range_from || '').trim()}|${(s.range_to || '').trim()}`));

  const scopePayload = [];
  for (const r of scopeRows) {
    const eqType = String(r['Eq Type'] || '').trim();
    if (!eqType) continue;

    const rawRange = String(r['Range'] || '').trim();
    let rangeFrom = '';
    let rangeTo = '';
    if (rawRange.includes(' to ')) {
      const [f, t] = rawRange.split(' to ');
      rangeFrom = f.trim();
      rangeTo = t.trim();
    } else if (rawRange.includes('-')) {
      const [f, t] = rawRange.split('-');
      rangeFrom = f.trim();
      rangeTo = t.trim();
    } else {
      rangeFrom = '0';
      rangeTo = rawRange;
    }

    const key = `${eqType.toLowerCase()}|${rangeFrom}|${rangeTo}`;
    if (scopeKeySet.has(key)) continue;
    scopeKeySet.add(key);

    const validDate = parseExcelDate(r['Validity']);
    const leastCount = String(r['Last Count'] !== undefined ? r['Last Count'] : '').trim();
    const uncertainty = String(r['Uncertanty'] || '').trim();
    const location = String(r['Cal Location'] || 'Site Facility').trim();
    const remark = String(r['Remark'] === '-' ? '' : (r['Remark'] || '')).trim();

    scopePayload.push({
      gauge_type: eqType,
      range_from: rangeFrom,
      range_to: rangeTo,
      least_count: leastCount,
      uncertainty_measurement: uncertainty,
      calib_location: location,
      valid_date: validDate,
      remark: remark,
      confidance_level: '95.45%',
      is_active: true,
      effective_from: new Date().toISOString().split('T')[0],
      equipment_use_for_cali: [],
      master_equipment_list: '',
    });
  }

  if (scopePayload.length > 0) {
    const { data: insS, error: sErr } = await client.from('scopes').insert(scopePayload).select();
    if (sErr) console.error('Error inserting scopes:', sErr.message);
    else console.log(`Inserted ${insS.length} scopes.`);
  } else {
    console.log('No new scopes to insert.');
  }

  console.log('\n--- BULK IMPORT COMPLETE ---');
}

run().catch(console.error);
