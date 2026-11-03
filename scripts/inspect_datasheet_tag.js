import puppeteer from 'puppeteer-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
    });
    const page = await browser.newPage();
    await page.goto('https://vmc.godlink.in/', { waitUntil: 'networkidle2' });
    await page.type('#uid', 'Kiran Patil');
    await page.type('#password', 'kp86');
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2' }),
        page.click('button[name="submit"]')
    ]);

    await page.goto('https://vmc.godlink.in/printdatasheet/193724/2/19518/36', { waitUntil: 'networkidle2' });
    await page.screenshot({ path: 'scripts/audit_output/screenshots/Sample_Datasheet.png', fullPage: true });

    const content = await page.evaluate(() => {
        return {
            title: document.title,
            bodySnippet: document.body.innerText.substring(0, 2500)
        };
    });
    console.log('Datasheet Content:', JSON.stringify(content, null, 2));

    // Also let's check a Print Tag!
    await page.goto('https://vmc.godlink.in/printtag/193724', { waitUntil: 'networkidle2' });
    await page.screenshot({ path: 'scripts/audit_output/screenshots/Sample_Tag.png', fullPage: true });

    const tagContent = await page.evaluate(() => {
        return {
            title: document.title,
            bodySnippet: document.body.innerText.substring(0, 1000)
        };
    });
    console.log('Tag Content:', JSON.stringify(tagContent, null, 2));

    await browser.close();
}

main().catch(console.error);

