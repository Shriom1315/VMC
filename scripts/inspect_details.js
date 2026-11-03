import puppeteer from 'puppeteer-core';
import fs from 'fs';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function inspectSubPages() {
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
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[name="submit"]')
    ]);

    // Go to Inward list
    await page.goto('https://vmc.godlink.in/inwardmaster', { waitUntil: 'networkidle2' });

    // Find the first "Open" link in the inward table
    const firstOpenUrl = await page.evaluate(() => {
        const rows = document.querySelectorAll('#dyntable tbody tr');
        if (rows.length > 0) {
            const firstRow = rows[0];
            const openLink = Array.from(firstRow.querySelectorAll('a')).find(a => a.innerText.trim().toLowerCase() === 'open');
            return openLink ? openLink.href : null;
        }
        return null;
    });

    console.log('First Inward Open URL:', firstOpenUrl);

    if (firstOpenUrl) {
        await page.goto(firstOpenUrl, { waitUntil: 'networkidle2' });
        await page.screenshot({ path: 'scripts/audit_output/screenshots/Inward_Details_Items.png', fullPage: true });

        const inwardDetailInfo = await page.evaluate(() => {
            const title = document.title;
            const forms = Array.from(document.querySelectorAll('form')).map(f => ({
                id: f.id,
                action: f.getAttribute('action'),
                inputs: Array.from(f.querySelectorAll('input, select, textarea')).map(i => ({
                    name: i.name,
                    id: i.id,
                    type: i.type,
                    labelContext: i.closest('p, .par, tr, td, div')?.innerText?.split('\n')[0]?.substring(0, 40)
                }))
            }));
            const tables = Array.from(document.querySelectorAll('table')).map(t => ({
                id: t.id,
                headers: Array.from(t.querySelectorAll('th')).map(th => th.innerText.trim()),
                sampleRow: Array.from(t.querySelectorAll('tbody tr td')).slice(0, 10).map(td => td.innerText.trim())
            }));
            return { title, forms, tables };
        });

        console.log('Inward Detail Info:', JSON.stringify(inwardDetailInfo, null, 2));
    }

    // Now let's inspect the Calibration Certificate creation page or flow
    // On Calibration Certificate page (NABL_con/form), let's see how a certificate is generated
    await page.goto('https://vmc.godlink.in/NABL_con/form', { waitUntil: 'networkidle2' });
    // Let's click "View" on the open certificate list or get gauge list
    const calibFormInfo = await page.evaluate(() => {
        const selects = Array.from(document.querySelectorAll('select')).map(s => ({
            name: s.name,
            id: s.id,
            optionsCount: s.options.length,
            optionsSample: Array.from(s.options).slice(0, 10).map(o => o.text.trim())
        }));
        return { selects };
    });
    console.log('Calib Form Selects:', JSON.stringify(calibFormInfo, null, 2));

    await browser.close();
}

inspectSubPages().catch(console.error);

