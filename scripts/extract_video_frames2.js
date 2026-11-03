import puppeteer from 'puppeteer-core';
import http from 'http';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const VIDEO_PATH = 'C:\\Users\\shrio\\Downloads\\Admin Portal - Brave 2026-10-31 11-46-51.mp4';
const FRAMES_DIR = path.resolve('scripts/video_frames');

if (!fs.existsSync(FRAMES_DIR)) {
    fs.mkdirSync(FRAMES_DIR, { recursive: true });
}

// Simple range-supporting HTTP server
function startServer(port = 8899) {
    const server = http.createServer((req, res) => {
        const stat = fs.statSync(VIDEO_PATH);
        const fileSize = stat.size;
        const range = req.headers.range;

        if (range) {
            const parts = range.replace(/bytes=/, "").split("-");
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
            const chunksize = (end - start) + 1;
            const file = fs.createReadStream(VIDEO_PATH, { start, end });
            const head = {
                'Content-Range': `bytes ${start}-${end}/${fileSize}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': chunksize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(206, head);
            file.pipe(res);
        } else {
            const head = {
                'Content-Length': fileSize,
                'Content-Type': 'video/mp4',
            };
            res.writeHead(200, head);
            fs.createReadStream(VIDEO_PATH).pipe(res);
        }
    });

    return new Promise((resolve) => {
        server.listen(port, () => {
            console.log(`Video server running on http://localhost:${port}`);
            resolve(server);
        });
    });
}

async function main() {
    const server = await startServer(8898);

    const browser = await puppeteer.launch({
        executablePath: CHROME_PATH,
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    await page.goto('about:blank');
    await page.setContent(`
    <!DOCTYPE html>
    <html>
    <body style="margin:0;background:#000;">
        <video id="v" src="http://localhost:8898" preload="auto" muted style="width:1920px;height:1080px;"></video>
        <canvas id="c" width="1920" height="1080" style="display:none;"></canvas>
    </body>
    </html>
    `);

    // Wait for video loadedmetadata
    const duration = await page.evaluate(async () => {
        const v = document.getElementById('v');
        return new Promise((resolve) => {
            if (v.duration) return resolve(v.duration);
            v.onloadedmetadata = () => resolve(v.duration);
            setTimeout(() => resolve(v.duration || 0), 10000);
        });
    });

    console.log('Video Duration (seconds):', duration);

    if (duration > 0) {
        // Extract 30 frames across the video
        const totalFrames = 30;
        const interval = duration / totalFrames;

        for (let i = 0; i < totalFrames; i++) {
            const time = i * interval;
            await page.evaluate(async (t) => {
                const v = document.getElementById('v');
                return new Promise((resolve) => {
                    v.currentTime = t;
                    v.onseeked = () => {
                        const c = document.getElementById('c');
                        const ctx = c.getContext('2d');
                        ctx.drawImage(v, 0, 0, 1920, 1080);
                        resolve();
                    };
                });
            }, time);

            const framePath = path.join(FRAMES_DIR, `frame_${String(i).padStart(3, '0')}_${Math.round(time)}s.jpg`);
            const dataUrl = await page.evaluate(() => {
                return document.getElementById('c').toDataURL('image/jpeg', 0.85);
            });
            const base64Data = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
            fs.writeFileSync(framePath, base64Data, 'base64');
            console.log(`Saved frame ${i + 1}/${totalFrames} at ${Math.round(time)}s`);
        }
    }

    await browser.close();
    server.close();
    console.log('Done extracting frames!');
}

main().catch(console.error);
