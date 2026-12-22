'use strict';

const vscode = require('vscode');
const { randomUUID } = require('node:crypto');
const { ProfileError } = require('./parse');
const { loadFile } = require('./input');
const { render, describe } = require('./report');

function activate(context) {
  const de = /^de(?:-|$)/i.test(vscode.env.language);
  const scheme = 'dasta-edifact';
  const reports = new Map();

  async function choose(type, demo) {
    if (demo) return vscode.Uri.joinPath(context.extensionUri, 'examples', type + '.edi');
    const selected = await vscode.window.showOpenDialog({
      title: (type === 'ORDERS' ? '1/2 · ' : '2/2 · ') + type +
        (de ? ' · Gespeicherte Datei wählen' : ' · Choose saved file'),
      openLabel: de ? 'Auswählen' : 'Select',
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false
    });
    return selected?.[0];
  }

  function checkSaved(...selected) {
    const key = uri => process.platform === 'linux' ? uri.fsPath : uri.fsPath.toLowerCase();
    const paths = selected.map(key);
    if (vscode.workspace.textDocuments.some(doc =>
      doc.isDirty && doc.uri.scheme === 'file' && paths.includes(key(doc.uri)))) {
      throw new ProfileError('unsaved');
    }
  }

  async function run(demo) {
    try {
      if (vscode.env.remoteName) throw new ProfileError('local');
      const order = await choose('ORDERS', demo);
      if (!order) return;
      const response = await choose('ORDRSP', demo);
      if (!response) return;
      checkSaved(order, response);
      const orders = await loadFile(order, 'ORDERS');
      const ordrsp = await loadFile(response, 'ORDRSP');
      checkSaved(order, response);
      const report = render(orders, ordrsp, de, demo);
      const name = de ? 'EDIFACT-Vergleich.txt' : 'EDIFACT-Comparison.txt';
      const uri = vscode.Uri.from({ scheme, path: '/' + randomUUID() + '/' + name });
      reports.set(uri.toString(), report);
      try {
        const doc = await vscode.workspace.openTextDocument(uri);
        await vscode.window.showTextDocument(doc, { preview: false });
      } catch (error) {
        reports.delete(uri.toString());
        throw error;
      }
    } catch (error) {
      void vscode.window.showErrorMessage('DASTA EDIFACT · ' + describe(error, de));
    }
  }

  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(scheme, {
      provideTextDocumentContent: uri => reports.get(uri.toString()) ??
        (de ? 'Vergleich erneut starten.' : 'Run the comparison again.')
    }),
    vscode.workspace.onDidCloseTextDocument(doc => {
      if (doc.uri.scheme === scheme) reports.delete(doc.uri.toString());
    }),
    vscode.commands.registerCommand('dastaEdifact.compare', () => run(false)),
    vscode.commands.registerCommand('dastaEdifact.demo', () => run(true))
  );
}

module.exports = { activate };
