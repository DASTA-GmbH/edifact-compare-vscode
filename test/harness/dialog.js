'use strict';

const vscode = require('vscode');
const assert = require('node:assert/strict');

// Run only in an empty test profile. The driver selects the installed sample files.
exports.run = async function run() {
  const cmd = (...args) => vscode.commands.executeCommand(...args);
  const extension = vscode.extensions.getExtension('dasta-gmbh.edifact-compare');
  const order = vscode.Uri.joinPath(extension.extensionUri, 'examples', 'ORDERS.edi');
  const doc = await vscode.workspace.openTextDocument(order);
  await vscode.window.showTextDocument(doc, { preview: false });
  await cmd('dastaEdifact.compare');
  const report = vscode.window.activeTextEditor.document;
  assert.equal(report.uri.scheme, 'dasta-edifact');
  assert.match(report.getText(), /4 (to review|zu prüfen)/);
  assert.equal((report.getText().match(/^LIN /gm) || []).length, 5);
  assert.match(report.getText(), /Snapshot of saved files|Momentaufnahme der gespeicherten Dateien/);
  console.log('PASS', vscode.env.language, 'file pickers, snapshot, five line IDs');
  await cmd('workbench.action.closeActiveEditor');
  await vscode.window.showTextDocument(doc, { preview: false });
  const active = vscode.window.activeTextEditor;
  assert.ok(await active.edit(b => b.insert(new vscode.Position(0, 0), 'changed')));
  assert.equal(doc.isDirty, true);
  await cmd('dastaEdifact.compare');
  assert.equal(vscode.window.activeTextEditor.document, doc);
  await new Promise(resolve => setTimeout(resolve, 1200));
  await cmd('workbench.action.revertAndCloseActiveEditor');
  assert.equal(doc.isDirty, false);
  console.log('PASS', vscode.env.language, 'no report on unsaved input');
};
