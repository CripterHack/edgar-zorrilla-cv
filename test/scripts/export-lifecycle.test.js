const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { exportResume, waitForServer } = require('../../scripts/export');

function fixture(t, failPdf) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-export-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const calls = [];
    const outputDir = path.join(root, 'dist', 'cv');
    const page = {
        goto: async () => calls.push('goto'),
        addStyleTag: async () => calls.push('css'),
        emulateMediaType: async value => calls.push(value),
        waitForSelector: async (selector, options) => {
            assert.equal(selector, '#PageCV');
            assert.deepEqual(options, { visible: true });
            calls.push('cv ready');
            return {
                screenshot: async ({ path: file }) => {
                    fs.writeFileSync(file, 'fake png');
                    calls.push('png');
                }
            };
        },
        evaluate: async () => calls.push('fonts ready'),
        pdf: async ({ path: file }) => {
            calls.push('pdf');
            if (failPdf) throw new Error('PDF fixture failed');
            fs.writeFileSync(file, 'fake pdf');
        },
        close: async () => calls.push('page closed')
    };
    const browserFactory = { launch: async () => ({
        newPage: async () => page,
        close: async () => calls.push('browser closed')
    }) };
    return { calls, outputDir, run: () => exportResume({
        browserFactory, outputDir, url: 'http://localhost/', printCss: 'fixture.css',
        wait: async () => calls.push('ready')
    }) };
}

test('exports exactly one PNG and PDF before closing the browser', async t => {
    const { calls, outputDir, run } = fixture(t, false);
    await run();
    assert.deepEqual(calls, [
        'ready', 'goto', 'css', 'print', 'cv ready', 'fonts ready', 'png', 'pdf', 'page closed', 'browser closed'
    ]);
    assert.deepEqual(fs.readdirSync(outputDir).sort(), ['edgar-zorrilla-cv.pdf', 'edgar-zorrilla-cv.png']);
});

test('propagates export failures and closes page and browser', async t => {
    const { calls, run } = fixture(t, true);
    await assert.rejects(run(), /PDF fixture failed/);
    assert.deepEqual(calls.slice(-2), ['page closed', 'browser closed']);
});

test('an expired readiness deadline fails without contacting a server', async () => {
    await assert.rejects(waitForServer('http://localhost/', Date.now() - 1), /timeout/);
});
