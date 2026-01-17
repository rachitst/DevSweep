'use strict';

const readline = require('readline');

const Interface = (() => {
  let rl;

  function createInterface() {
    if (!rl) {
      rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
      });
    }

    return rl;
  }

  function printSeparator() {
    console.log('==============================================');
  }

  function printBanner(isDryRun) {
    console.log('==============================================');
    console.log('              DEVSWEEP                   ');
    console.log('      Developer Environment Cleaner      ');
    console.log('==============================================');
    if (isDryRun) {
      console.log('[DRY RUN] No changes will be made.');
      console.log('==============================================');
    }
  }

  function printSection(title) {
    printSeparator();
    console.log(` ${title}`);
    printSeparator();
  }

  function askDirectory(defaultDir) {
    return new Promise((resolve) => {
      const rlInstance = createInterface();
      const prompt = `Enter root directory to scan [${defaultDir}]: `;

      rlInstance.question(prompt, (answer) => {
        const trimmed = answer.trim();
        resolve(trimmed || defaultDir);
      });
    });
  }

  function confirm(question, defaultYes = false) {
    return new Promise((resolve) => {
      const rlInstance = createInterface();
      const suffix = defaultYes ? ' [Y/n] ' : ' [y/N] ';

      rlInstance.question(question + suffix, (answer) => {
        const normalized = answer.trim().toLowerCase();

        if (!normalized) {
          resolve(defaultYes);
          return;
        }

        if (normalized === 'y' || normalized === 'yes') {
          resolve(true);
          return;
        }

        if (normalized === 'n' || normalized === 'no') {
          resolve(false);
          return;
        }

        resolve(defaultYes);
      });
    });
  }

  function printInfo(message) {
    console.log(`- ${message}`);
  }

  function printWarning(message) {
    console.log(`! ${message}`);
  }

  function printSuccess(message) {
    console.log(`✔ ${message}`);
  }

  function printError(message) {
    console.error(`x ${message}`);
  }

  function formatFolderCandidate(folder) {
    return `${folder.targetPath} (last modified: ${folder.lastModifiedAt.toISOString()})`;
  }

  function close() {
    if (rl) {
      rl.close();
      rl = null;
    }
  }

  return {
    printBanner,
    printSection,
    printSeparator,
    askDirectory,
    confirm,
    printInfo,
    printWarning,
    printSuccess,
    printError,
    formatFolderCandidate,
    close
  };
})();

module.exports = Interface;
