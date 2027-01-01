const fs = require('fs');
const path = require('path');
const http = require('http');

function waitForServer(url, deadline = Date.now() + 30000) {
    return new Promise((resolve, reject) => {
        const attempt = () => {
            if (Date.now() >= deadline) {
                reject(new Error('CV server did not become ready before the timeout.'));
                return;
            }
            const retry = () => setTimeout(attempt, 500);
            const request = http.get(url, response => {
                response.resume();
                if (response.statusCode === 200) resolve();
                else retry();
            });
            request.once('error', retry);
            request.setTimeout(1000, () => request.destroy(new Error('Request timed out')));
        };
        attempt();
    });
}

async function exportResume({ browserFactory, url, outputDir, printCss, wait = waitForServer }) {
    await wait(url);
    for (const directory of [path.dirname(outputDir), outputDir]) {
        if (!fs.existsSync(directory)) fs.mkdirSync(directory);
    }
    const browser = await browserFactory.launch({ args: ['--no-sandbox'] });
    try {
        const page = await browser.newPage();
        try {
            await page.goto(url, { waitUntil: 'networkidle2' });
            await page.addStyleTag({ path: printCss });
            if (typeof page.emulateMediaType === 'function') await page.emulateMediaType('print');
            else await page.emulateMedia('print');
            const cv = await page.waitForSelector('#PageCV', { visible: true });
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            await cv.screenshot({
                path: path.join(outputDir, 'edgar-zorrilla-cv.png')
            });
            await page.pdf({
                path: path.join(outputDir, 'edgar-zorrilla-cv.pdf'),
                format: 'A4',
                preferCSSPageSize: true,
                printBackground: true,
                margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' }
            });
        } finally {
            await page.close();
        }
    } finally {
        await browser.close();
    }
}

module.exports = { exportResume, waitForServer };

if (require.main === module) {
    const config = require('../config');
    const port = process.env.PORT || config.dev.port;
    exportResume({
        browserFactory: require('puppeteer'),
        url: `http://localhost:${port}/#/`,
        outputDir: path.join(__dirname, '../dist/cv'),
        printCss: path.join(__dirname, '../src/assets/css/print.css')
    }).then(() => console.log('Finished exports.'), error => {
        console.error(error);
        process.exitCode = 1;
    });
}
