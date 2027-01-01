const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function runBuild(hasErrors) {
    const output = [];
    const buildProcess = { env: {}, stdout: { write: text => output.push(text) } };
    const deps = {
        ora: () => ({ start() {}, stop() {} }),
        rimraf: (_target, done) => done(null),
        path,
        chalk: { cyan: text => text, yellow: text => text },
        webpack: (_config, callback) => callback(null, {
            hasErrors: () => hasErrors,
            toString: () => hasErrors ? 'ERROR in fixture' : 'Compiled fixture'
        }),
        '../config': { build: { assetsRoot: '/not-used', assetsSubDirectory: 'assets' } },
        './webpack.prod.conf': {}
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../build/build.js'), 'utf8'), {
        process: buildProcess,
        console: { log: text => output.push(text) },
        require: name => {
            assert.ok(Object.hasOwn(deps, name), 'Unexpected dependency: ' + name);
            return deps[name];
        }
    });
    return { exitCode: buildProcess.exitCode, output: output.join('\n') };
}

test('Webpack compilation errors set a failed exit status and suppress the success message', () => {
    const result = runBuild(true);
    assert.equal(result.exitCode, 1);
    assert.match(result.output, /ERROR in fixture/);
    assert.doesNotMatch(result.output, /Build complete/);
});

test('a clean build retains its success message and does not set a failure status', () => {
    const result = runBuild(false);
    assert.equal(result.exitCode, undefined);
    assert.match(result.output, /Build complete/);
});
