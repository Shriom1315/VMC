# 07 — Database Entity Relationship Diagrams (ERD)

---

## 1. Current Live Supabase Schema (31 Tables — Observed via OpenAPI)

```mermaid
erDiagram
    firms ||--o{ parties : "billing_firm_id"
    firms ||--o{ inward_bills : "billing_firm_id"
    employees ||--o{ app_users : "employee_id"
    employees ||--o{ inward_bills : "lab_authorized_person_id"
    employees ||--o{ calib_jobs : "calibrated_by_id / approved_by_id"

    parties ||--o{ inward_bills : "party_id"
    parties ||--o{ calib_jobs : "party_id"
    parties ||--o{ dispatches : "party_id"
    parties ||--o{ invoices : "party_id"
    parties ||--o{ receipts : "party_id"
    parties ||--o{ quotations : "party_id"
    parties ||--o{ purchase_orders : "party_id"
    parties ||--o{ custom_po_rates : "party_id"

    gauges ||--o{ inward_items : "gauge_id"
    gauges ||--o{ scopes : "gauge_id"
    gauges ||--o{ thread_specs : "gauge_id"
    gauges ||--o{ taper_readings : "gauge_id"
    gauges ||--o{ reading_masters : "gauge_id"
    gauges ||--o{ dial_table : "gauge_id"
    gauges ||--o{ rates : "gauge_id"
    gauges ||--o{ custom_po_rates : "gauge_id"
    gauges ||--o{ quotation_items : "gauge_id"
    gauges ||--o{ purchase_order_items : "gauge_id"

    equipments ||--o{ equipment_ranges : "equipment_id"
    equipments ||--o{ equipment_history : "equipment_id"
    equipments ||--o{ uncertainty_records : "equipment_id"
    equipments ||--o{ instrument_repairs : "equipment_id"
    equipments ||--o{ scope_equipments : "equipment_id (unused)"
    scopes ||--o{ scope_equipments : "scope_id (unused)"

    inward_bills ||--o{ inward_items : "inward_bill_id"
    inward_bills ||--o{ invoices : "inward_bill_id"
    inward_items ||--o{ calib_jobs : "inward_item_id"
    calib_jobs ||--o{ calib_job_parameters : "job_id (unused)"
    calib_job_parameters ||--o{ calib_job_readings : "parameter_id (unused)"
    calib_jobs ||--o{ calib_job_equipments : "job_id (unused)"
    equipments ||--o{ calib_job_equipments : "equipment_id (unused)"

    calib_jobs ||--o{ dispatches : "job_id (forced fallback UUID)"
    invoices ||--o{ receipts : "invoice_id"
    quotations ||--o{ quotation_items : "quotation_id"
    purchase_orders ||--o{ purchase_order_items : "po_id"
```

---

## 2. Recommended Target Database Schema (Normalized & ISO 17025 Traceable)

```mermaid
erDiagram
    firms ||--o{ parties : "billing_firm_id"
    firms ||--o{ inward_bills : "billing_firm_id"
    firms ||--o{ invoices : "billing_firm_id"

    parties ||--o{ inward_bills : "party / billing / delivery / access"
    parties ||--o{ proforma_invoices : "party_id"
    parties ||--o{ calib_jobs : "party_id"
    parties ||--o{ dispatches : "party_id"
    parties ||--o{ invoices : "party_id"
    parties ||--o{ receipts : "party_id"
    parties ||--o{ custom_po_rates : "party_id"

    gauges ||--o{ scopes : "gauge_id"
    gauges ||--o{ rates : "gauge_id"
    rates ||--o{ custom_po_rates : "rate_id"
    gauges ||--o{ inward_items : "gauge_id"
    gauges ||--o{ dial_table : "gauge_id"
    dial_table ||--o{ dial_table_steps : "dial_table_id"
    equipments ||--o{ instrument_repairs : "equipment_id"
    instrument_repairs ||--o{ instrument_repair_parts : "repair_id"

    equipments ||--o{ equipment_ranges : "equipment_id"
    equipments ||--o{ equipment_history : "equipment_id"
    equipments ||--o{ uncertainty_records : "equipment_id"
    scopes ||--o{ scope_equipments : "scope_id"
    equipments ||--o{ scope_equipments : "equipment_id"

    inward_bills ||--o{ inward_items : "inward_bill_id"
    inward_bills ||--o{ proforma_invoices : "inward_bill_id"
    proforma_invoices ||--o{ proforma_invoice_items : "pi_id"
    inward_items ||--o{ inward_item_parameters : "inward_item_id"
    inward_items ||--o{ calib_jobs : "inward_item_id"

    scopes ||--o{ calib_jobs : "scope_id"
    employees ||--o{ calib_jobs : "calibrated_by / approved_by"
    calib_jobs ||--o{ calib_job_parameters : "job_id"
    calib_job_parameters ||--o{ calib_job_readings : "parameter_id"
    calib_jobs ||--o{ calib_type_a_readings : "job_id"
    calib_jobs ||--o{ calib_job_equipments : "job_id"
    equipment_history ||--o{ calib_job_equipments : "equipment_history_id"

    dispatches ||--o{ dispatch_items : "dispatch_id"
    inward_items ||--o| dispatch_items : "inward_item_id"
    calib_jobs ||--o{ dispatch_items : "calib_job_id"

    invoices ||--o{ invoice_items : "invoice_id"
    dispatches ||--o{ invoices : "dispatch_id"
    inward_items ||--o{ invoice_items : "inward_item_id"
    invoices ||--o{ receipts : "invoice_id"
```
