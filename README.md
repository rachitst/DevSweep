# DevSweep – Developer Environment Cleaner

DevSweep is a zero-dependency Node.js CLI that helps you clean up local
development clutter: old `node_modules` folders, stale build artifacts,
lingering dev servers, and forgotten Docker containers. It is implemented
entirely with Node’s standard library and is designed to be understandable,
inspectable, and safe to run in high‑stakes environments.

---

## Problem Statement – Why Dev Clutter Matters

Modern development workflows constantly create temporary state:

- Each project carries its own `node_modules` tree, often hundreds of megabytes.
- Build tools emit `dist`, `build`, `.next`, `target`, or `out` folders that are rarely cleaned.
- Local dev servers keep ports such as `3000`, `5000`, `8000`, and `8080`
  occupied even after editors are closed.
- Docker containers started for quick experiments are easy to forget.

Over time this “dev clutter” becomes a system problem:

- **Disk pressure** – Multiple stale `node_modules` and build folders can
  consume several gigabytes, slowing down backups and OS maintenance.
- **Port conflicts** – New projects fail to boot because a previous server is
  still listening on a common dev port.
- **Cognitive load** – Developers spend time manually hunting for old folders,
  processes, and containers instead of writing code.
- **Unpredictable behavior** – Stray services and containers can interfere with
  tests or demos in subtle ways.

DevSweep addresses this by giving you a single, interactive command that:

- Finds candidate folders, processes, and containers.
- Explains what it is about to do.
- Asks you for confirmation **for every action**.
- Supports a **dry‑run mode** so that you can see the impact before making
  changes.

---

## Features

- Recursively scans a user‑defined directory for:
  - `node_modules` folders
  - `dist`, `build`, `.next`, `target`, and `out` folders
- Marks folders as “stale” if they have not been modified in more than
  **30 days**.
- Detects processes listening on common dev ports:
  - `3000`, `3001`, `5000`, `5173`, `8000`, `8080`, and `4200`
- Integrates with Docker:
  - Lists running containers via the Docker CLI
  - Offers to stop each container interactively
- Interactive CLI for **every** item:
  - Uses `[y/N]` prompts before deleting a folder, killing a process, or
    stopping a container. The default is **No**, so every action requires
    explicit confirmation.
- **Dry‑run mode** (`--dry`):
  - Shows exactly what DevSweep *would* do, without actually deleting,
    killing, or stopping anything.

All functionality is implemented with Node’s built‑in modules; no npm
dependencies are required.

---

## Screenshots

### 1. Folders and Ports Scanning
DevSweep recursively identifies stale `node_modules` and other build artifacts while simultaneously detecting processes hogging common development ports.
![Folders and Ports Scanning](Screenshots/Folders%20and%20Ports%20Demo.jpg)

### 2. Docker Container Management
Investigate running Docker containers and interactively choose to stop them directly from the CLI.
![Docker Container Management](Screenshots/Docker%20Container%20Demo.jpg)

### 3. Error Handling
Robust error handling ensures helpful feedback when invalid paths or arguments are provided.
![Error Handling](Screenshots/Path%20Does%20not%20Exist%20-%20Error%20Handling.jpg)

---

## Design Decisions

### 1. Using `readline` for an Interactive, Zero‑Dependency CLI

I wanted DevSweep to feel like a focused systems
tool rather than a heavy framework. I utilized the native `readline` module
to maintain a zero‑dependency footprint while still giving the CLI a
prompt‑driven, “GUI‑like” experience in the terminal. This keeps the UX
consistent across shells, SSH sessions, and CI logs while staying very close
to Node’s standard library.

The output uses simple ASCII banners and section separators so it remains
readable on any terminal emulator without relying on extra styling libraries.

### 2. Modular Design and the Single Responsibility Principle

The modular design follows the Single Responsibility Principle, making it easy
to add more cleanup modules over time. Each file has a clear job:

- `Scanner.js` focuses on filesystem traversal and age‑based filtering of
  dev folders like `node_modules`, `dist`, `build`, `.next`, `target`, and
  `out`.
- `ProcessManager.js` is responsible for dev‑port inspection and Docker
  interaction.
- `Interface.js` owns the user interaction layer, prompts, and messaging.
- `index.js` ties everything together and implements CLI argument handling and
  dry‑run orchestration.

Because each module is narrow in scope, it is straightforward to plug in
future cleanup targets (for example, JVM build tools) without modifying the
existing logic heavily.

### 3. Using `child_process` for Cross‑Platform System and Docker Integration

For process discovery and Docker integration, I intentionally used the
built‑in `child_process` module instead of external SDKs. On Windows, DevSweep
delegates to `netstat` to discover listeners on the configured dev ports. On
Unix‑like systems, it prefers `lsof` and falls back to `netstat` where
appropriate. Docker containers are managed via the Docker CLI (`docker ps` and
`docker stop`), and the tool only ever **stops** containers; it does not
delete or prune them.

This approach keeps the tool transparent and easy to audit while still
demonstrating awareness of OS‑level networking and container tooling.

### 4. Dry‑Run Mode (`--dry`) with Safe Defaults

Dry‑run mode is implemented in `index.js` so that the full orchestration path
runs without performing destructive operations. In both normal and dry‑run
modes, DevSweep:

- Prompts the user with `[y/N]` before deleting a folder, killing a process,
  or stopping a container.
- Uses **No** as the default, so nothing happens unless the user explicitly
  types `y` or `yes`.

When `--dry` is active, DevSweep prints messages such as
“`[DRY RUN] Would delete ...`” instead of performing the action, which makes it
safe to rehearse a cleanup run before committing to changes.

---

## Usage

### Prerequisites

- Node.js (v14 or later is recommended).
- Optional but recommended:
  - Docker CLI available on your `PATH` for container integration.
  - `netstat` / `lsof` available for process and port inspection (these are
    present by default on most systems).

No npm packages are required; DevSweep uses only Node’s standard library.

### Running DevSweep

From the project root (`dev-cleaner`), run:

```bash
node index.js
```

DevSweep will:

- Show a banner.
- Ask you which directory to scan (defaults to the current working directory).
- Walk the directory tree for stale `node_modules`, `dist`, `build`, `.next`,
  `target`, and `out` folders.
- Inspect common dev ports and Docker containers.
- Prompt you before taking any action.

#### Specify a directory explicitly

```bash
node index.js /path/to/projects
```

In this mode DevSweep skips the directory prompt and scans the path you
provided.

#### Dry‑run mode

```bash
node index.js --dry
```

or with an explicit directory:

```bash
node index.js /path/to/projects --dry
```

Dry‑run mode:

- Still scans for folders, processes, and containers.
- Still prompts you for `[y/N]` per item so you can practice a full run.
- Only **prints** what it would delete/kill/stop; your system is not modified.

### Interactive Prompts

DevSweep uses consistent prompts for confirmation:

- `[y/N]` – **Default is “No”**:
  - Press `Enter` to skip the action.
  - Type `y` or `yes` (case‑insensitive) to perform it.

Each decision is logged back to the terminal so you can see exactly which
actions were performed or skipped.

---

## File Overview

- `index.js` – Main entry point; parses CLI arguments, manages dry‑run mode,
  orchestrates the scanning, port inspection, and Docker integration.
- `Scanner.js` – Recursive filesystem scanner for `node_modules`, `dist`,
  `build`, `.next`, `target`, and `out` folders, with age filtering and
  deletion support.
- `ProcessManager.js` – Dev‑port process detection and Docker container
  management using `child_process` to call OS / Docker tools.
- `Interface.js` – A small layer around `readline` and `console` that provides
  the interactive UI and clean ASCII section separators.

---

## Notes for Reviewers

- The codebase is intentionally small and modular so that each responsibility
  (scanning, process management, UI, orchestration) can be understood and
  tested in isolation.
- All external interactions (filesystem, processes, Docker) are wrapped in
  `try/catch` blocks so failures are reported cleanly instead of crashing
  the CLI.
- Terminal output is kept to standard ASCII characters, making DevSweep
  friendly to plain terminals, CI logs, and remote SSH sessions.

---

## Future Scope

- Adding support for cleaning Maven/Gradle build artifacts.
- Automated scheduling via CRON/Task Scheduler.

---

## License

This project is licensed under the terms of the [MIT License](LICENSE).

