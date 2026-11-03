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

    await page.goto('https://vmc.godlink.in/openchalan/19518/105', { waitUntil: 'networkidle2' });
    const links = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('#dyntable tbody tr td:last-child a')).map(a => ({
            text: a.innerText.trim(),
            href: a.href,
            onclick: a.getAttribute('onclick')
        }));
    });
    console.log('Action links:', JSON.stringify(links, null, 2));

    // Also get the Inward header info (DC info, dates, etc.)
    const headerInfo = await page.evaluate(() => {
        return {
            pageHeader: document.querySelector('.pageheader')?.innerText?.trim(),
            breadcrumbs: document.querySelector('.breadcrumbs')?.innerText?.trim(),
            mainText: document.querySelector('.maincontentinner')?.innerText?.substring(0, 1500)
        };
    });
    console.log('Header & Content Info:', JSON.stringify(headerInfo, null, 2));

    await browser.close();
}

main().catch(console.error);

