import puppeteer from 'puppeteer-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function inspectCalibrationFlow() {
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors', '--window-size=1600,1000']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1000 });

    await page.goto('https://vmc.godlink.in/', { waitUntil: 'networkidle2' });
    await page.type('#uid', 'Kiran Patil');
    await page.type('#password', 'kp86');
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[name="submit"]')
    ]);

    // Let's go to Calibration Certificate page: https://vmc.godlink.in/NABL_con/form
    await page.goto('https://vmc.godlink.in/NABL_con/form', { waitUntil: 'networkidle2' });

    // In openchalan we saw Lab ID: 26103384
    // Let's test searching by Cali_lab_id: '26103384' or clicking View
    console.log('Searching for Lab ID 26103384...');
    await page.type('input[name="Cali_lab_id"]', '26103384');
    
    // There are two forms with "View", let's submit the labid_open_form_submit
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 }).catch(e => console.log('Nav err:', e.message)),
        page.evaluate(() => {
            document.querySelector('#labid_open_form_submit').submit();
        })
    ]);

    console.log('URL after search:', page.url());
    await page.screenshot({ path: 'scripts/audit_output/screenshots/Calib_Search_Result.png', fullPage: true });

    const searchResults = await page.evaluate(() => {
        return {
            title: document.title,
            tables: Array.from(document.querySelectorAll('table')).map(t => ({
                id: t.id,
                headers: Array.from(t.querySelectorAll('th')).map(th => th.innerText.trim()),
                rows: Array.from(t.querySelectorAll('tbody tr')).map(tr => 
                    Array.from(tr.querySelectorAll('td')).map(td => ({
                        text: td.innerText.trim(),
                        links: Array.from(td.querySelectorAll('a')).map(a => ({ text: a.innerText.trim(), href: a.href }))
                    }))
                )
            }))
        };
    });

    console.log('Search Results:', JSON.stringify(searchResults, null, 2));

    await browser.close();
}

inspectCalibrationFlow().catch(console.error);

