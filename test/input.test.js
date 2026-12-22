'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { loadFile } = require('../src/input');
const { LIMIT, ProfileError } = require('../src/parse');

const uri = fsPath => ({ fsPath, scheme: 'file', authority: '' });
const read = input => loadFile(input, 'ORDERS');
const problem = code => e => e instanceof ProfileError && e.type === 'ORDERS' && e.message === code;

test('read exact file, reject binary, directory, symlink, missing and oversized input', async t => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'dasta-input-'));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const file = path.join(temp, 'orders.edi');
  await assert.rejects(read(uri(temp)), problem('local'));
  await assert.rejects(read(uri(file)), problem('io'));
  await fs.writeFile(file, Buffer.from([255, 254, 0]));
  await assert.rejects(read(uri(file)), problem('io'));
  await fs.writeFile(file, Buffer.alloc(LIMIT + 1));
  await assert.rejects(read(uri(file)), problem('size'));
  await fs.writeFile(file, 'a'.repeat(LIMIT));
  assert.equal((await read(uri(file))).length, LIMIT);
  if (process.platform !== 'win32') {
    await fs.symlink(file, file + '.link');
    await assert.rejects(read(uri(file + '.link')), problem('local'));
  }
});

test('reject remote URIs and UNC-like paths before reading', async () => {
  for (const input of [
    { ...uri('/file'), scheme: 'vscode-remote' },
    { ...uri('/file'), authority: 'host' },
    uri('//host/share'), uri('\\\\host\\share')
  ]) await assert.rejects(read(input), problem('local'));
});

test('file encoding strict and display texts localized', async () => {
  assert.match(await read(uri(path.join(__dirname, '../examples/ORDERS.edi'))), /^UNA/);
  const en = require('../package.nls.json');
  const de = require('../package.nls.de.json');
  assert.deepEqual(Object.keys(en), Object.keys(de));
  for (const k in en) assert.notEqual(en[k], de[k]);
});
