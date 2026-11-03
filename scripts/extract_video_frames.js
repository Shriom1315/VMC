import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const VIDEO_PATH = 'C:/Users/shrio/Downloads/Admin Portal - Brave 2026-10-31 11-46-51.mp4';
const FRAMES_DIR = path.resolve('scripts/video_frames');

if (!fs.existsSync(FRAMES_DIR)) {
    fs.mkdirSync(FRAMES_DIR, { recursive: true });
}

async function main() {
    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--allow-file-access-from-files',
            '--enable-media-stream'
        ]
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    const htmlContent = `
    <!DOCTYPE html>
    <html>
    <body>
        <video id="v" src="${VIDEO_PATH.replace(/\\/g, '/')}" style="width:1920px;height:1080px;"></video>
        <canvas id="c" width="1920" height="1080"></canvas>
    </body>
    </html>
    `;

    await page.setContent(htmlContent);

    // Wait for video metadata to load
    const duration = await page.evaluate(async () => {
        const v = document.getElementById('v');
        return new Promise((resolve, reject) => {
            v.onloadedmetadata = () => resolve(v.duration);
            v.onerror = (e) => reject(new Error('Video load error: ' + (v.error ? v.error.message : 'unknown')));
            setTimeout(() => resolve(v.duration || 0), 10000);
        });
    });

    console.log('Video Duration (seconds):', duration);

    if (!duration || duration <= 0) {
        console.error('Could not get video duration');
        await browser.close();
        return;
    }

    // Capture a frame every 5 seconds or 30 evenly spaced frames
    const step = Math.max(3, duration / 40);
    let frameIdx = 0;

    for (let t = 0; t < duration; t += step) {
        await page.evaluate(async (time) => {
            const v = document.getElementById('v');
            return new Promise((resolve) => {
                v.currentTime = time;
                v.onseeked = () => {
                    const c = document.getElementById('c');
                    const ctx = c.getContext('2d');
                    ctx.drawImage(v, 0, 0, 1920, 1080);
                    resolve();
                };
            });
        }, t);

        const framePath = path.join(FRAMES_DIR, `frame_${String(frameIdx).padStart(3, '0')}_${Math.round(t)}s.png`);
        
        // Extract canvas dataUrl and save as file
        const dataUrl = await page.evaluate(() => {
            return document.getElementById('c').toDataURL('image/jpeg', 0.85);
        });

        const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
        fs.writeFileSync(framePath, base64Data, 'base64');
        console.log(`Saved frame at ${Math.round(t)}s -> ${framePath}`);
        frameIdx++;
    }

    console.log(`Extracted ${frameIdx} frames to ${FRAMES_DIR}`);
    await browser.close();
}

main().catch(console.error);

