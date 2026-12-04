# 09 — Data Flow Diagrams (Observed vs. Inferred)

---

## 1. End-to-End Metrology Lifecycle (Original Observed Flow)

```mermaid
flowchart LR
    A["1. Party Master (Observed)"] -->|getPartyData defaults| B["2. Inward Challan (Observed)"]
    B -->|openchalan + idlimit/odlimit| C["3. Inward Items + LAB ID (Observed)"]
    C -->|open_pi / Pi_con| C2["3b. OA / Proforma Invoice (Observed)"]
    C -->|NABL scope check| D["4. Calibration Certificate (Observed)"]
    D -->|Sylvac Serial + getRemark + Type A| E["5. Saved Cert, Readings & UC (Observed/Inferred DB)"]
    C -->|pending inward items| F["6. Outward Challan (Observed)"]
    E --> F
    F -->|get_guage_list_to_billi + get_partyinfo| G["7. Billing / Tax Invoice (Observed)"]
    G -->|Reports| H["Due / Inward Reg / Pending Items (Observed)"]
```

---

## 2. Calibration & Conformity Flow (Original Observed vs. New Current)

```mermaid
sequenceDiagram
    autonumber
    participant Tech as Lab Technician
    participant OrigUI as Original NABL_con
    participant NewUI as New CalibrationStatusPage
    participant DB as Database (Target/Live)

    Note over Tech,OrigUI: ORIGINAL SYSTEM (Observed)
    Tech->>OrigUI: Click NABL on Pending Item
    OrigUI->>OrigUI: Validate Gauge + Size vs Scope Master
    Tech->>OrigUI: Enter / Stream (Sylvac 4800 7E2) Readings + Type A (rd1..rd5)
    OrigUI->>OrigUI: Calc Avg (.toFixed(3/4)), Error (um), getRemark(obs +/- unc)
    Tech->>OrigUI: Submit save_certificate
    OrigUI->>DB: Persist Cert Header + Master Equipments + Readings + Type A (Inferred)

    Note over Tech,NewUI: NEW SYSTEM (Observed Code + Runtime)
    Tech->>NewUI: Click NABL (No Scope Guard)
    NewUI->>NewUI: Preload hardcoded slip gauge/surface plate & scope 13
    Tech->>NewUI: Enter Readings -> calcObservedError outputs um under (MM) header
    Tech->>NewUI: Click Save & Generate Certificate
    NewUI->>DB: Upsert calib_jobs header ONLY (obsRows & calib_job_equipments DROPPED!)
```

---

## 3. Outward & Billing Flow (Current New App Workarounds vs. Target)

```mermaid
flowchart TD
    subgraph Current_New_App["Current New App (Observed Workarounds)"]
        D1["DispatchPage.tsx"] -->|"fallbackJobId UUID + tracking_no JSON {item_ids}"| DB_D["dispatches table"]
        DB_D -->|"dc_no lookup + hardcode rate 150"| B1["SalesInvoicePage.tsx"]
        B1 -->|"items JSON packed in dc_ref"| DB_I["invoices table"]
        DB_I -->|"match invoice_ref string"| R1["ReceiptPage.tsx"]
    end

    subgraph Target_Flow["Recommended Target Flow"]
        D2["DispatchPage"] -->|"dispatch header + dispatch_items(inward_item_id)"| DB_D2["dispatches + dispatch_items"]
        DB_D2 -->|"lookup rates / custom_po_rates + party discount"| B2["SalesInvoicePage"]
        B2 -->|"CGST/SGST or IGST + invoice_items"| DB_I2["invoices + invoice_items"]
        DB_I2 -->|"FK invoice_id"| R2["ReceiptPage"]
    end
```
