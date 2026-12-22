'use strict';

const fs = require('node:fs/promises');
const { LIMIT, ProfileError } = require('./parse');

async function loadFile(uri, type) {
  try {
    if (uri.scheme !== 'file' || uri.authority || /^[\\/]{2}/.test(uri.fsPath)) {
      throw new ProfileError('local');
    }
    const stat = await fs.lstat(uri.fsPath);
    if (!stat.isFile()) throw new ProfileError('local');
    if (stat.size > LIMIT) throw new ProfileError('size');
    const file = await fs.open(uri.fsPath, 'r');
    try {
      if (!(await file.stat()).isFile()) throw new ProfileError('local');
      const buffer = Buffer.alloc(LIMIT + 1);
      let offset = 0;
      while (offset < buffer.length) {
        const { bytesRead } = await file.read(buffer, offset, buffer.length - offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset > LIMIT) throw new ProfileError('size');
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset));
    } finally {
      await file.close();
    }
  } catch (e) {
    const error = e instanceof ProfileError ? e : new ProfileError('io');
    error.type = type;
    throw error;
  }
}

module.exports = { loadFile };
