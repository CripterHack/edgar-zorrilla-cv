const assert = require('assert');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const basename = path.join(__dirname, '../../dist/cv/edgar-zorrilla-cv');
const pdf = `${basename}.pdf`;
const metadata = execFileSync('pdfinfo', [pdf], { encoding: 'utf8' });
assert(/^Pages:\s+1\s*$/m.test(metadata), 'Expected one PDF page');
assert(/^Page size:.*\(A4\)/m.test(metadata), 'Expected an A4 PDF');

const bounds = execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8' });
const page = bounds.match(/<page width="([\d.]+)" height="([\d.]+)"/);
assert(page, 'Expected an extractable PDF page');
const [, width, height] = page.map(Number);
const word = /<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)"/g;
let count = 0;
for (let match = word.exec(bounds); match; match = word.exec(bounds)) {
    const [, left, top, right, bottom] = match.map(Number);
    assert(left >= 0 && top >= 0 && right <= width && bottom <= height,
        'PDF text extends outside the page');
    count++;
}
assert(count > 0, 'Expected text in the PDF');

const png = fs.readFileSync(`${basename}.png`);
assert(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'Expected a PNG');
assert.strictEqual(png.readUInt32BE(16), 794, 'Expected the CV width in CSS pixels');
assert.strictEqual(png.readUInt32BE(20), 1123, 'Expected the CV height in CSS pixels');

console.log('Verified one A4 PDF page, text bounds and 794 × 1123 PNG.');
