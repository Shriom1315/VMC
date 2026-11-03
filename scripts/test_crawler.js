import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    console.log('Navigating to login page...');
    await page.goto('https://vmc.godlink.in/', { waitUntil: 'networkidle2', timeout: 30000 });

    console.log('Logging in...');
    await page.type('#uid', 'Kiran Patil');
    await page.type('#password', 'kp86');
    await Promise.all([
        page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 }).catch(e => console.log('Nav wait:', e.message)),
        page.click('button[name="submit"]')
    ]);

    console.log('Current URL after login:', page.url());
    const title = await page.title();
    console.log('Page Title:', title);

    // Extract all menu links
    const menuLinks = await page.evaluate(() => {
        const links = [];
        document.querySelectorAll('.leftmenu a').forEach(a => {
            const href = a.getAttribute('href');
            const text = a.innerText.trim();
            if (href && href !== '#' && href !== '') {
                links.push({ text, href });
            }
        });
        return links;
    });

    console.log('Found Menu Links:', JSON.stringify(menuLinks, null, 2));

    await browser.close();
}

main().catch(console.error);

