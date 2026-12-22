'use strict';

const vscode = require('vscode');
const assert = require('node:assert/strict');

exports.run = async function run() {
  const id = 'dasta-gmbh.edifact-compare';
  const extension = vscode.extensions.getExtension(id);
  assert.ok(extension);
  assert.ok(require('node:path').basename(extension.extensionPath).startsWith(id + '-' + extension.packageJSON.version));
  const result = await vscode.commands.executeCommand('dastaEdifact.demo');
  assert.equal(result, undefined);
  assert.equal(extension.isActive, true);
  const commands = await vscode.commands.getCommands(true);
  for (const suffix of ["compare", "demo"]) assert.ok(commands.includes("dastaEdifact." + suffix));
  const document = vscode.window.activeTextEditor.document;
  assert.equal(document.uri.scheme, 'dasta-edifact');
  assert.equal(document.languageId, 'plaintext');
  assert.equal(document.isDirty, false);
  const text = document.getText();
  const de = vscode.env.language === 'de';
  assert.match(text, de ? /4 zu prüfen/ : /4 to review/);
  assert.match(text, de ? /Geschäftspartner manuell prüfen/ : /Confirm the trading partner/);
  assert.match(text, /LIN 10 +(Quantity · Delivery date|Menge · Liefertermin)/);
  assert.match(text, /LIN 30 +(Missing in response|Fehlt in der Antwort)/);
  assert.match(text, /LIN 40 +(Unit|Einheit)/);
  assert.match(text, /LIN 50 +(Additional line|Zusätzliche Position)/);
  assert.match(text, /LIN 20 +(Matching fields|Gleiche Vergleichsfelder)/);
  assert.notEqual(vscode.workspace.fs.isWritableFileSystem(document.uri.scheme), true);
  await assert.rejects(vscode.workspace.fs.writeFile(document.uri, Buffer.from('edit')));
  await vscode.commands.executeCommand('dastaEdifact.demo');
  assert.notEqual(document.uri.toString(), vscode.window.activeTextEditor.document.uri.toString());
  assert.equal(vscode.window.activeTextEditor.document.getText(), text);
  await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  console.log('PASS', vscode.version, vscode.env.language, id, extension.packageJSON.version, 'installed package, commands, demo, virtual report without filesystem write access, isolated repeat');
};
