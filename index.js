/* eslint-disable no-console */
'use strict';

const fs = require('fs');
const path = require('path');

const Scanner = require('./Scanner');
const ProcessManager = require('./ProcessManager');
const UI = require('./Interface');

const DEFAULT_PORTS = [3000, 3001, 5000, 5173, 8000, 8080, 4200];
const DEFAULT_AGE_DAYS = 30;

async function handleFolders(rootDir, isDryRun) {
  UI.printSection(
    'Scanning for stale dev folders (node_modules, dist, build, .next, target, out)'
  );

  let staleTargets = [];

  try {
    staleTargets = await Scanner.findStaleDevFolders(rootDir, DEFAULT_AGE_DAYS);
  } catch (err) {
    UI.printError(`Failed to scan directory: ${err.message}`);
  }

  if (!staleTargets || staleTargets.length === 0) {
    UI.printInfo('No stale dev folders found (node_modules, dist, build, .next, target, out).');
    return;
  }

  UI.printInfo(`Found ${staleTargets.length} candidate folder(s).`);

  for (const targetFolder of staleTargets) {
    const description = UI.formatFolderCandidate(targetFolder);
    const shouldDelete = await UI.confirm(`Delete folder ${description}?`);

    if (!shouldDelete) {
      UI.printInfo(`Skipped ${targetFolder.targetPath}`);
      continue;
    }

    if (isDryRun) {
      UI.printInfo(`[DRY RUN] Would delete ${targetFolder.targetPath}`);
      continue;
    }

    try {
      await Scanner.deleteFolder(targetFolder.targetPath);
      UI.printSuccess(`Deleted ${targetFolder.targetPath}`);
    } catch (err) {
      UI.printError(`Failed to delete ${targetFolder.targetPath}: ${err.message}`);
    }
  }
}

async function handlePorts(isDryRun) {
  UI.printSection('Checking common development ports');

  let devProcesses = [];

  try {
    devProcesses = await ProcessManager.findDevPortProcesses(DEFAULT_PORTS);
  } catch (err) {
    UI.printError(`Failed to inspect dev ports: ${err.message}`);
  }

  if (!devProcesses || devProcesses.length === 0) {
    UI.printInfo('No listening processes found on common dev ports.');
    return;
  }

  UI.printInfo(`Found ${devProcesses.length} process(es) on dev ports.`);

  for (const activeProcess of devProcesses) {
    const processLabel = `PID ${activeProcess.pid} on port ${activeProcess.port} (${activeProcess.command})`;
    const shouldKill = await UI.confirm(`Terminate ${processLabel}?`);

    if (!shouldKill) {
      UI.printInfo(`Skipped ${processLabel}`);
      continue;
    }

    if (isDryRun) {
      UI.printInfo(`[DRY RUN] Would terminate ${processLabel}`);
      continue;
    }

    try {
      const wasTerminated = await ProcessManager.killProcess(activeProcess.pid);

      if (wasTerminated) {
        UI.printSuccess(`Terminated ${processLabel}`);
      } else {
        UI.printWarning(`Process ${processLabel} is no longer running.`);
      }
    } catch (err) {
      if (err.code === 'PERMISSION_DENIED') {
        UI.printWarning(err.message);
      } else {
        UI.printError(`Failed to terminate ${processLabel}: ${err.message}`);
      }
    }
  }
}

async function handleDocker(isDryRun) {
  UI.printSection('Docker containers');

  let containers = [];

  try {
    containers = await ProcessManager.listDockerContainers();
  } catch (err) {
    UI.printError(`Failed to list Docker containers: ${err.message}`);
  }

  if (!containers || containers.length === 0) {
    UI.printInfo('No running Docker containers detected (or Docker is not available).');
    return;
  }

  UI.printInfo(`Found ${containers.length} running container(s).`);

  for (const containerIdentity of containers) {
    const containerLabel = `${containerIdentity.name} (${containerIdentity.id}, ${containerIdentity.image})`;
    const shouldStop = await UI.confirm(`Stop container ${containerLabel}?`);

    if (!shouldStop) {
      UI.printInfo(`Skipped ${containerLabel}`);
      continue;
    }

    if (isDryRun) {
      UI.printInfo(`[DRY RUN] Would stop ${containerLabel}`);
      continue;
    }

    try {
      await ProcessManager.stopDockerContainer(containerIdentity.id);
      UI.printSuccess(`Stopped ${containerLabel}`);
    } catch (err) {
      UI.printError(`Failed to stop ${containerLabel}: ${err.message}`);
    }
  }
}

async function run() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry');
  const positionalArgs = args.filter((arg) => !arg.startsWith('-'));
  const explicitDir = positionalArgs[0];

  try {
    UI.printBanner(isDryRun);

    let rootDir = explicitDir || process.cwd();

    if (!explicitDir) {
      rootDir = await UI.askDirectory(rootDir);
    }

    try {
      const pathStats = await fs.promises.stat(rootDir);
      if (!pathStats.isDirectory()) {
        UI.printError('Error: Path not found. Please provide a valid project directory.');
        return;
      }
    } catch (err) {
      UI.printError('Error: Path not found. Please provide a valid project directory.');
      return;
    }

    await handleFolders(rootDir, isDryRun);
    await handlePorts(isDryRun);
    await handleDocker(isDryRun);

    UI.printSection('Summary');
    UI.printInfo('DevSweep run complete.');

    if (isDryRun) {
      UI.printInfo('This was a dry run; no changes were made.');
    }
  } catch (err) {
    UI.printError(`Unexpected error: ${err.message}`);
  } finally {
    UI.close();
  }
}

run();
