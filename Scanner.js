'use strict';

const fs = require('fs');
const path = require('path');

const Scanner = (() => {
  const DEFAULT_AGE_DAYS = 30;
  const STALE_FOLDER_NAMES = new Set([
    'node_modules',
    'dist',
    'build',
    '.next',
    'target',
    'out'
  ]);

  function calculateCutoff(days) {
    const safeDays = Number.isFinite(days) && days > 0 ? days : DEFAULT_AGE_DAYS;
    return Date.now() - safeDays * 24 * 60 * 60 * 1000;
  }

  async function findStaleDevFolders(rootDir, olderThanDays) {
    const cutoff = calculateCutoff(olderThanDays);
    const results = [];

    try {
      const initialStat = await fs.promises.stat(rootDir);
      if (!initialStat.isDirectory()) {
        return results;
      }
    } catch (err) {
      return results;
    }

    async function walk(currentDir) {
      let entries;
      try {
        entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
      } catch (err) {
        return;
      }

      for (const entry of entries) {
        if (!entry.isDirectory()) {
          continue;
        }

        const targetPath = path.join(currentDir, entry.name);

        if (STALE_FOLDER_NAMES.has(entry.name)) {
          try {
            const stats = await fs.promises.stat(targetPath);
            if (stats.mtimeMs < cutoff) {
              results.push({ targetPath, lastModifiedAt: stats.mtime });
            }
          } catch (err) {
            continue;
          }
        } else {
          await walk(targetPath);
        }
      }
    }

    await walk(rootDir);
    return results;
  }

  async function deleteFolder(folderPath) {
    try {
      await fs.promises.rm(folderPath, { recursive: true, force: true });
      return true;
    } catch (err) {
      throw err;
    }
  }

  return {
    findStaleDevFolders,
    deleteFolder
  };
})();

module.exports = Scanner;
