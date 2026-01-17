'use strict';

// child_process is used so DevSweep can delegate port and Docker inspection
// to existing OS tools (netstat, lsof, docker) on both Windows and Unix.
const { exec } = require('child_process');

const ProcessManager = (() => {
  function execShell(command) {
    return new Promise((resolve, reject) => {
      try {
        exec(command, { maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
          if (error) {
            error.stderr = stderr;
            reject(error);
            return;
          }
          resolve(stdout);
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function findDevPortProcesses(ports) {
    const uniquePorts = Array.from(
      new Set(ports.map((p) => Number(p)).filter((p) => !Number.isNaN(p)))
    );

    if (uniquePorts.length === 0) {
      return [];
    }

    const isWindows = process.platform === 'win32';
    if (isWindows) {
      return findOnWindows(uniquePorts);
    }

    return findOnUnix(uniquePorts);
  }

  async function findOnWindows(ports) {
    const results = [];
    let stdout;

    try {
      // On Windows we rely on `netstat -ano -p tcp` to discover listeners.
      stdout = await execShell('netstat -ano -p tcp');
    } catch (err) {
      return results;
    }

    const lines = stdout.split(/\r?\n/);
    const portSet = new Set(ports);

    for (const line of lines) {
      if (!line.trim().toUpperCase().startsWith('TCP')) {
        continue;
      }

      const parts = line.trim().split(/\s+/);
      if (parts.length < 5) {
        continue;
      }

      const localAddress = parts[1];
      const state = parts[3];
      const pid = parts[4];

      if (state.toUpperCase() !== 'LISTENING') {
        continue;
      }

      const match = localAddress.match(/:(\d+)$/);
      if (!match) {
        continue;
      }

      const port = Number(match[1]);
      if (!portSet.has(port)) {
        continue;
      }

      results.push({
        port,
        pid: Number(pid),
        command: 'unknown (netstat)'
      });
    }

    return dedupeProcesses(results);
  }

  async function findOnUnix(ports) {
    const results = [];
    const portSet = new Set(ports);

    try {
      // On Unix-like systems we prefer `lsof` and fall back to `netstat -lntp`.
      const stdout = await execShell('lsof -nP -iTCP -sTCP:LISTEN');
      const lines = stdout.split(/\r?\n/);

      for (const line of lines) {
        if (!line || line.startsWith('COMMAND')) {
          continue;
        }

        const parts = line.trim().split(/\s+/);
        if (parts.length < 9) {
          continue;
        }

        const command = parts[0];
        const pid = Number(parts[1]);
        const name = parts[8];
        const match = name.match(/:(\d+)->?/);

        if (!match) {
          continue;
        }

        const port = Number(match[1]);
        if (!portSet.has(port)) {
          continue;
        }

        results.push({ port, pid, command });
      }
    } catch (err) {
      let stdout;

      try {
        stdout = await execShell('netstat -lntp');
      } catch (fallbackErr) {
        return results;
      }

      const lines = stdout.split(/\r?\n/);

      for (const line of lines) {
        if (!line.includes('LISTEN')) {
          continue;
        }

        const parts = line.trim().split(/\s+/);
        if (parts.length < 7) {
          continue;
        }

        const localAddress = parts[3];
        const pidCommand = parts[6];
        const matchAddr = localAddress.match(/:(\d+)$/);

        if (!matchAddr) {
          continue;
        }

        const port = Number(matchAddr[1]);
        if (!portSet.has(port)) {
          continue;
        }

        const [pidStr, command] = pidCommand.split('/');
        const pid = Number(pidStr);

        results.push({
          port,
          pid,
          command: command || 'unknown'
        });
      }
    }

    return dedupeProcesses(results);
  }

  function dedupeProcesses(list) {
    const seen = new Set();
    const deduped = [];

    for (const item of list) {
      const key = `${item.port}-${item.pid}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      deduped.push(item);
    }

    return deduped;
  }

  async function killProcess(pid) {
    try {
      process.kill(pid, 'SIGTERM');
      return true;
    } catch (err) {
      if (err.code === 'ESRCH') {
        return false;
      }

      if (err.code === 'EPERM' || err.code === 'EACCES') {
        const permissionError = new Error(`Permission denied when trying to kill PID ${pid}`);
        permissionError.originalError = err;
        permissionError.code = 'PERMISSION_DENIED';
        throw permissionError;
      }

      throw err;
    }
  }

  async function listDockerContainers() {
    let stdout;

    try {
      stdout = await execShell(
        'docker ps --format "{{.ID}}|{{.Image}}|{{.Names}}|{{.Status}}"'
      );
    } catch (err) {
      if (err.code === 'ENOENT') {
        return [];
      }

      return [];
    }

    const containers = [];
    const lines = stdout.split(/\r?\n/);

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }

      const [id, image, name, status] = trimmed.split('|');
      containers.push({ id, image, name, status });
    }

    return containers;
  }

  async function stopDockerContainer(id) {
    try {
      await execShell(`docker stop ${id}`);
      return true;
    } catch (err) {
      throw err;
    }
  }

  return {
    findDevPortProcesses,
    killProcess,
    listDockerContainers,
    stopDockerContainer
  };
})();

module.exports = ProcessManager;
