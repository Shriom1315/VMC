import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUTPUT_DIR = path.resolve('scripts/audit_output');

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}
const SCREENSHOT_DIR = path.join(OUTPUT_DIR, 'screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
}

const PAGES_TO_VISIT = [
    { name: 'Dashboard', url: 'https://vmc.godlink.in/' },
    { name: 'Inward_List', url: 'https://vmc.godlink.in/inwardmaster' },
    { name: 'Calibration_Certificate', url: 'https://vmc.godlink.in/NABL_con/form' },
    { name: 'Outward', url: 'https://vmc.godlink.in/Gauge_outward_con/new_data' },
    { name: 'Billing', url: 'https://vmc.godlink.in/Billing_con/new_data' },
    { name: 'Party_Master', url: 'https://vmc.godlink.in/party' },
    { name: 'Gauges_Master', url: 'https://vmc.godlink.in/Gaugemaster' },
    { name: 'New_Master_Equi', url: 'https://vmc.godlink.in/equipment' },
    { name: 'Equipment_History', url: 'https://vmc.godlink.in/equipmenthistory' },
    { name: 'Uncertainty_Master', url: 'https://vmc.godlink.in/Ml1_con/new_data' },
    { name: 'Scope_Master', url: 'https://vmc.godlink.in/scopmaster' },
    { name: 'Thread_Ring_Plug_Spec', url: 'https://vmc.godlink.in/Thread_plug_and_ring_master_con/new_data' },
    { name: 'Taper_Thread_Readings', url: 'https://vmc.godlink.in/Taper_thread_pg_reading_con/new_data' },
    { name: 'Readings_Master', url: 'https://vmc.godlink.in/Reading_master_con/new_data' },
    { name: 'Instru_Repair_Master', url: 'https://vmc.godlink.in/Repair_con/new_data' },
    { name: 'Dial_Table_Master', url: 'https://vmc.godlink.in/Dial_table_master_con/new_data' },
    { name: 'Rate_Master', url: 'https://vmc.godlink.in/Rate_master_con/new_data' },
    { name: 'Custom_PO_Rate_Master', url: 'https://vmc.godlink.in/Rate_master_con/ponew_data' },
    { name: 'Master_Equi_History_Card', url: 'https://vmc.godlink.in/Equi_history_con/historyCardForm' },
    { name: 'Cust_Certi_Due_Report', url: 'https://vmc.godlink.in/Report_con/dueReportForm' },
    { name: 'LAB_Inward_Register', url: 'https://vmc.godlink.in/Report_con/inward_cal_ReportForm' },
    { name: 'Pending_Items', url: 'https://vmc.godlink.in/Report_con/pending_gauges_ReportForm' },
    { name: 'Account_Setting', url: 'https://vmc.godlink.in/accountsetting' }
];

async function run() {
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors', '--window-size=1600,1000']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    console.log('Logging in...');
    await page.goto('https://vmc.godlink.in/', { waitUntil: 'networkidle2' });
    await page.type('#uid', 'Kiran Patil');
    await page.type('#password', 'kp86');
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(e => console.log('Login nav:', e.message)),
        page.click('button[name="submit"]')
    ]);

    console.log('Login complete. Starting deep page crawl...');

    const auditResults = [];

    for (const item of PAGES_TO_VISIT) {
        console.log(`Processing ${item.name} (${item.url})...`);
        try {
            await page.goto(item.url, { waitUntil: 'networkidle2', timeout: 30000 });
            await new Promise(r => setTimeout(r, 1000)); // give 1 sec for scripts

            // Screenshot
            const ssPath = path.join(SCREENSHOT_DIR, `${item.name}.png`);
            await page.screenshot({ path: ssPath, fullPage: true });

            // Extract page structure details
            const pageData = await page.evaluate((itemName) => {
                const title = document.title;
                const h1s = Array.from(document.querySelectorAll('h1, h2, h3, .pagetitle h1')).map(h => h.innerText.trim());
                
                // Extract forms
                const forms = Array.from(document.querySelectorAll('form')).map((f, idx) => {
                    const action = f.getAttribute('action') || '';
                    const method = f.getAttribute('method') || 'GET';
                    const id = f.id || `form_${idx}`;
                    
                    const inputs = Array.from(f.querySelectorAll('input, select, textarea, button')).map(el => {
                        const tag = el.tagName.toLowerCase();
                        const type = el.getAttribute('type') || (tag === 'select' ? 'select' : tag === 'textarea' ? 'textarea' : 'text');
                        const name = el.getAttribute('name') || '';
                        const id = el.id || '';
                        const placeholder = el.getAttribute('placeholder') || '';
                        const value = el.value || '';
                        const isRequired = el.hasAttribute('required');
                        
                        let options = [];
                        if (tag === 'select') {
                            options = Array.from(el.querySelectorAll('option')).slice(0, 30).map(o => ({
                                value: o.value,
                                text: o.innerText.trim()
                            }));
                        }

                        // find associated label
                        let labelText = '';
                        const parent = el.closest('p, .par, tr, .control-group, .form-group, div');
                        if (parent) {
                            // try to get immediate text
                            labelText = parent.innerText.split('\n')[0].substring(0, 50).trim();
                        }

                        return { tag, type, name, id, placeholder, isRequired, sampleValue: value.substring(0, 50), labelContext: labelText, optionsCount: tag === 'select' ? el.querySelectorAll('option').length : undefined, sampleOptions: options };
                    });

                    return { formId: id, action, method, inputs };
                });

                // Extract tables
                const tables = Array.from(document.querySelectorAll('table')).map((t, idx) => {
                    const tableId = t.id || `table_${idx}`;
                    const headers = Array.from(t.querySelectorAll('th')).map(th => th.innerText.trim()).filter(Boolean);
                    const rowCount = t.querySelectorAll('tbody tr').length;
                    const sampleRows = Array.from(t.querySelectorAll('tbody tr')).slice(0, 3).map(tr => {
                        return Array.from(tr.querySelectorAll('td')).map(td => td.innerText.trim().substring(0, 80));
                    });
                    return { tableId, headers, rowCount, sampleRows };
                });

                // Extract action buttons or interactive elements outside forms
                const actionButtons = Array.from(document.querySelectorAll('a.btn, button.btn, .btn-primary, .btn-warning, .btn-danger, .btn-success, #newbtn')).map(b => ({
                    text: b.innerText.trim(),
                    href: b.getAttribute('href') || '',
                    onclick: b.getAttribute('onclick') || '',
                    id: b.id || ''
                }));

                // Extract sub-links or tabs
                const sublinks = Array.from(document.querySelectorAll('.maincontentinner a')).slice(0, 20).map(a => ({
                    text: a.innerText.trim(),
                    href: a.getAttribute('href') || ''
                })).filter(a => a.href && !a.href.startsWith('javascript:'));

                return {
                    name: itemName,
                    title,
                    headings: h1s,
                    forms,
                    tables,
                    actionButtons,
                    sublinks
                };
            }, item.name);

            pageData.screenshot = ssPath;
            auditResults.push(pageData);
            console.log(`✓ Completed ${item.name}`);
        } catch (err) {
            console.error(`✗ Error processing ${item.name}:`, err.message);
            auditResults.push({ name: item.name, url: item.url, error: err.message });
        }
    }

    fs.writeFileSync(path.join(OUTPUT_DIR, 'audit_report.json'), JSON.stringify(auditResults, null, 2));
    console.log(`Deep crawl completed! Results saved to ${path.join(OUTPUT_DIR, 'audit_report.json')}`);

    await browser.close();
}

run().catch(console.error);

