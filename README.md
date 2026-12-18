# HealthMoni — Computer Health Monitor

A real-time computer performance monitoring dashboard. A Python/FastAPI backend reads **actual** system metrics with [psutil](https://github.com/giampaolo/psutil) and streams them over a WebSocket to a React dashboard with live charts, health classification, alerts and downloadable PDF/CSV reports.

> Every number in the UI comes from the operating system. When a metric is unavailable on a platform (for example CPU temperature on Windows), the app says so instead of inventing a value.

![Overview dashboard](docs/screenshots/overview.png)

---

## Features

| Area | What it does |
|---|---|
| **Overview** | Overall health status (Healthy / Warning / Critical), per-resource checks, CPU and RAM gauges, storage and network cards, utilization history, system summary |
| **CPU** | Total and per-core utilization, physical/logical cores, clock frequency, processor model, load average (Linux/macOS), history chart with threshold lines |
| **Memory** | Total / used / available RAM, swap or page-file usage, history chart |
| **Disk** | Capacity of every local partition (with an inspection dialog), aggregate usage, live read/write throughput |
| **Network** | Live download/upload speed, bytes and packets since boot, per-interface traffic, errors and drops |
| **Battery health** | Health % (full-charge vs. design capacity), wear level, charge level, charging/discharging power in watts, voltage, time remaining, cycle count (when reported), chemistry, charge and power history charts |
| **System info** | OS name and version, hostname, architecture, CPU model, Python version, boot time, uptime, battery, temperature sensors (where supported) |
| **Reports** | Generate reports from live data, view previous reports, download them as **PDF** or **CSV**, delete them; optional automatic generation |
| **Settings** | Refresh interval, warning/critical thresholds for CPU, RAM and disk, dark/light theme, automatic reports |
| **Alerts** | Notification drawer that records every threshold crossing and recovery |
| **Resilience** | Connection status indicator, automatic WebSocket reconnect with back-off, pause/resume of live updates, graceful error states |

### Screenshots

| | |
|---|---|
| ![CPU](docs/screenshots/cpu.png) | ![Disk](docs/screenshots/disk.png) |
| ![Reports](docs/screenshots/reports.png) | ![Settings](docs/screenshots/settings.png) |

_Placeholders: save your own captures to `docs/screenshots/` using the file names above._

---

## Technology stack

**Frontend:** React 19 · TypeScript · Vite · Tailwind CSS v4 · [Motion](https://motion.dev) (`motion/react`) · Recharts · Lucide React · React Router

**Backend:** Python 3.10+ · FastAPI · psutil · Uvicorn · Pydantic v2 · ReportLab (PDF export)

**Communication:** REST (`/api/*`) for on-demand data and actions · WebSocket (`/ws/monitor`) for the live stream

---

## Architecture

```
┌────────────────────────── Browser (React) ───────────────────────────┐
│  MonitorProvider ── WebSocket /ws/monitor ──┐  SettingsProvider ─ REST │
│  (snapshot, history, alerts, reconnect)     │  (settings, theme)       │
└─────────────────────────────────────────────┼──────────────────────────┘
                                              │
┌──────────────────────── FastAPI (127.0.0.1:8000) ─────────────────────┐
│  LocalOnlyMiddleware → routes: system · reports · settings · ws       │
│                                                                       │
│  MonitorSampler (one asyncio task)                                    │
│    every refresh_interval: psutil collectors → snapshot → history     │
│    → wakes every WebSocket subscriber                                 │
│  Health evaluator (thresholds from SettingsStore)                     │
│  ReportService → reports/*.json → PDF / CSV export on download        │
└───────────────────────────────────────────────────────────────────────┘
```

A single background sampler owns all psutil calls. That matters because `psutil.cpu_percent(interval=None)` measures *since the previous call*: one caller at a fixed cadence gives accurate, non-blocking readings, and network/disk speeds are derived from consecutive counter values.

---

## Project structure

```
.
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, lifespan, local-only middleware, SPA serving
│   │   ├── __main__.py          # `python -m app` entry point
│   │   ├── config.py            # CHM_* environment configuration
│   │   ├── routes/              # system, reports, settings, ws (WebSocket)
│   │   ├── services/            # collectors (psutil), battery, sampler, health, reports, export, settings store
│   │   ├── schemas/             # Pydantic models (settings validation, report summaries)
│   │   └── utils/               # formatting, safe metric calls
│   ├── desktop.py               # desktop launcher (entry point of HealthMoni.exe)
│   ├── tests/                   # pytest suite (runs against real psutil)
│   ├── requirements.txt
│   └── requirements-dev.txt
├── frontend/
│   ├── src/
│   │   ├── components/          # ui/ (primitives), charts/, dashboard/, layout/
│   │   ├── context/             # MonitorProvider (WebSocket), SettingsProvider
│   │   ├── hooks/               # useMonitor, useSettings, useTimeRange, useNow
│   │   ├── layouts/             # DashboardLayout, navigation
│   │   ├── pages/               # one file per route
│   │   ├── services/api.ts      # REST client + WebSocket URL
│   │   ├── types/metrics.ts     # API types
│   │   └── utils/
│   ├── package.json
│   └── vite.config.ts           # dev proxy → backend
├── packaging/                   # build_exe.ps1, icon generator, desktop requirements
├── reports/                     # generated reports (git-ignored)
├── docs/screenshots/
└── README.md
```

---

## Installation

### Prerequisites

- **Python 3.10+**
- **Node.js 20+** and npm
- No administrator / root privileges are required.

### 1. Backend

```bash
cd backend
python -m venv .venv

# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt          # add -dev.txt to run tests
```

### 2. Frontend

```bash
cd frontend
npm install
```

---

## Running

### Development (hot reload) — two terminals

```bash
# Terminal 1 — backend on http://127.0.0.1:8000
cd backend
python -m app

# Terminal 2 — frontend on http://127.0.0.1:5173
cd frontend
npm run dev
```

Open **http://127.0.0.1:5173**. Vite proxies `/api` and `/ws` to the backend, so no CORS setup is needed.

### Single process (production build)

```bash
cd frontend && npm run build      # produces frontend/dist
cd ../backend && python -m app    # serves API + built UI
```

Open **http://127.0.0.1:8000**. When `frontend/dist` exists the backend also serves the dashboard.

Interactive API documentation is available at **http://127.0.0.1:8000/docs**.

### Windows desktop app (`HealthMoni.exe`)

HealthMoni ships as a standalone **desktop application**: it opens in its own native window (with its own taskbar icon), not in a browser tab. Users need neither Python nor Node.js.

```powershell
powershell -ExecutionPolicy Bypass -File packaging\build_exe.ps1
```

This builds the dashboard, generates the icon and runs PyInstaller. The result is **`dist\HealthMoni.exe`** (about 26 MB).

How the app works:

- The window is rendered by [pywebview](https://pywebview.flowrl.com/) using **Microsoft Edge WebView2**, which is built into Windows 11 and current Windows 10. There's no address bar, browser menu or console.
- The bundled monitoring service runs inside the app on a private loopback port, chosen once per installation, so the window's storage (terms acceptance, theme) persists. It is never exposed to the network.
- **Closing the window quits the app.** Launching it again while it is open brings the existing window to the front.
- Reports, settings and the window's storage are saved in `%LOCALAPPDATA%\HealthMoni\`. Downloading a report (PDF/CSV) opens a standard Windows **Save As** dialog, starting in *Downloads*.
- No administrator rights are needed.
- If the WebView2 runtime is missing (rare on older Windows 10), HealthMoni opens the dashboard in the default browser instead and explains how to install WebView2.

Run the desktop app from source with `cd backend && python desktop.py` (requires `pip install -r ..\packaging\requirements-desktop.txt`).

To share it, upload `HealthMoni.exe` to a **GitHub Release**. The exe is not code-signed, so Windows SmartScreen may show *"Windows protected your PC"*: users click **More info → Run anyway**. Removing that warning requires a paid code-signing certificate.

---

## Configuration

### In-app settings (persisted)

Changed on the **Settings** page and stored by the backend in `backend/data/settings.json`. They take effect immediately.

| Setting | Default | Range |
|---|---|---|
| Refresh interval | 2 s | 0.5 – 60 s |
| CPU warning / critical | 70 % / 90 % | warning < critical |
| RAM warning / critical | 75 % / 90 % | warning < critical |
| Disk warning / critical | 80 % / 90 % | warning < critical |
| Battery health warning / critical | below 80 % / below 50 % | critical < warning |
| Automatic reports | off, every 24 h | 1 – 168 h |

The **theme** and sidebar state are stored in the browser's `localStorage`.

### Environment variables (backend)

| Variable | Default | Purpose |
|---|---|---|
| `CHM_HOST` | `127.0.0.1` | Bind address |
| `CHM_PORT` | `8000` | Port |
| `CHM_ALLOW_REMOTE` | `0` | Set to `1` to accept non-loopback clients (trusted networks only) |
| `CHM_ALLOWED_ORIGINS` | localhost:5173/4173/8000 | Comma-separated CORS / WebSocket origins |
| `CHM_REPORTS_DIR` | `./reports` | Where reports are stored |
| `CHM_DATA_DIR` | `backend/data` | Where settings are stored |
| `CHM_HISTORY_SIZE` | `300` | Samples kept in memory for charts (30 – 3600) |

### Environment variables (frontend)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_BACKEND_URL` | `http://127.0.0.1:8000` | Dev-proxy target |
| `VITE_API_BASE` | _(same origin)_ | Call the API directly instead of through the proxy |

---

## API reference

All endpoints return JSON unless noted.

| Method | Path | Description |
|---|---|---|
| GET | `/api/status` | Liveness check |
| GET | `/api/system/overview` | Full live snapshot (CPU, memory, disk, network, uptime, health) |
| GET | `/api/system/cpu` | CPU utilization, per-core load, cores, frequency, model, status |
| GET | `/api/system/memory` | RAM and swap usage, status |
| GET | `/api/system/disk` | Aggregate capacity, partitions (with status), I/O counters and speeds |
| GET | `/api/system/network` | Speeds, totals, packets, errors, per-interface traffic |
| GET | `/api/system/info` | OS, hostname, architecture, CPU model, Python version, boot time, uptime, battery, temperatures |
| GET | `/api/system/battery` | Charge, capacity, health/wear, power, voltage (`null` when there is no battery) |
| GET | `/api/system/health` | Overall status, per-metric checks, summary |
| GET | `/api/system/history?limit=N` | Recent samples used by the charts |
| GET | `/api/reports` | List of generated reports (newest first) |
| POST | `/api/reports` | Generate a report from live data (201) |
| GET | `/api/reports/{id}` | Full report content |
| GET | `/api/reports/{id}/download?format=pdf\|csv` | Download as PDF or CSV |
| DELETE | `/api/reports/{id}` | Delete a report (204) |
| GET | `/api/settings` | Current settings |
| PUT | `/api/settings` | Replace settings (validated; 422 on invalid input) |
| POST | `/api/settings/reset` | Restore defaults |

### WebSocket `WS /ws/monitor`

Server → client:

```jsonc
{ "type": "hello", "history": [ /* recent samples */ ], "data": { /* snapshot */ } }  // on connect
{ "type": "snapshot", "data": { /* snapshot */ } }                                   // every interval
```

Client → server (optional):

```jsonc
{ "type": "ping" }     // → { "type": "pong" }
{ "type": "refresh" }  // take a sample immediately
```

The interval follows the **Refresh interval** setting; changing it takes effect at once.

---

## Health classification

Each resource is compared with its thresholds:

| Status | Rule (CPU defaults) |
|---|---|
| Healthy | below warning (< 70 %) |
| Warning | at or above warning, below critical (70 – 89 %) |
| Critical | at or above critical (≥ 90 %) |

Disk status uses the **fullest** partition. **Battery health** works the other way round: it is unhealthy when it drops *below* its thresholds (default Warning < 80 %, Critical < 50 % of design capacity), and is only checked on computers whose battery reports its capacity. The overall status is the worst of all checks.

### How battery health is measured

Battery health = current full-charge capacity ÷ original design capacity. psutil only provides the charge level, so the capacity values are read from the operating system:

- **Windows:** the battery class driver (`IOCTL_BATTERY_QUERY_INFORMATION` / `QUERY_STATUS`) through `ctypes`, with no admin rights, WMI or `powercfg` needed
- **Linux:** `/sys/class/power_supply/BAT*` (`energy_full_design`, `energy_full`, `cycle_count`, …)
- **macOS:** charge level only; capacity data is shown as unavailable

The values come from the battery's firmware, so they can shift a few percent after a calibration cycle. Many batteries don't report a cycle count; the UI shows "N/A" for those.

**High utilization is not proof of hardware failure.** A busy CPU or full disk indicates performance pressure. The UI and every report state this explicitly.

---

## Reports

- Built from the live snapshot plus statistics (average, peak, minimum) over the in-memory sampling window.
- Contents include the generation timestamp, health summary, thresholds, OS and hardware details, uptime, CPU, RAM, swap, every partition, and network totals and speeds.
- Stored as JSON in `reports/`; PDF and CSV are rendered on download, so both formats always reflect the same stored data.
- Automatic generation runs inside the backend while it is running.

---

## Terms and Conditions

HealthMoni shows its Terms and Conditions on first launch, and **the dashboard cannot be used until they are accepted** (scroll to the end, tick the box, then *I agree, continue*). Until then the app makes no API calls and opens no WebSocket.

- Acceptance is stored in the browser (`localStorage`, key `healthmoni-terms`) together with the terms version.
- Changing `TERMS_VERSION` in `frontend/src/content/terms.tsx` asks every user to accept again.
- The footer link **Terms and Conditions** shows the terms at any time, the date you accepted them, and a **Withdraw acceptance** button.

The bundled terms are a template for this project, not legal advice; review them before publishing HealthMoni for other people.

---

## Security and reliability

- **Local only by default:** binds to `127.0.0.1`, and a middleware rejects non-loopback HTTP and WebSocket clients unless `CHM_ALLOW_REMOTE=1`.
- **Origin checks:** CORS is restricted to the configured origins, and the WebSocket rejects foreign `Origin` headers.
- **Input validation:** Pydantic models with strict bounds and `extra="forbid"`. Report ids must match a server-generated pattern (no path traversal). Export formats are restricted to `pdf` and `csv`.
- **No shell execution:** the CPU model is read from the Windows registry or `/proc/cpuinfo`, never through a subprocess.
- **Minimal data exposure:** no usernames, IP or MAC addresses, or process command lines are collected.
- **Unavailable metrics:** every optional psutil call is wrapped, so unsupported sensors become `null` and the UI shows "Unavailable" or "Not available".
- **Resilience:** the sampler loop never dies on a failed sample, and the frontend reconnects with exponential back-off.

---

## Testing

```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

The suite runs against the real machine's psutil data. It covers every endpoint, settings validation, the report lifecycle (PDF/CSV), report-id validation, rejection of remote clients, and WebSocket streaming and origin rejection.

```bash
cd frontend
npm run typecheck
npm run build
```

---

## Platform notes

| Metric | Windows | Linux | macOS |
|---|---|---|---|
| CPU / RAM / disk / network | ✅ | ✅ | ✅ |
| CPU model | registry | `/proc/cpuinfo` | generic (`platform.processor()`) |
| Load average | N/A (psutil only emulates it) | ✅ | ✅ |
| Temperatures | not exposed by psutil | ✅ (if sensors present) | not exposed by psutil |
| Battery charge | ✅ | ✅ | ✅ |
| Battery health / wear | ✅ (driver IOCTL) | ✅ (sysfs) | ❌ |
| CPU frequency | base clock reported | ✅ | partial |

---

## Troubleshooting

- **"Disconnected" in the sidebar:** the backend is not running or uses another port. Start it with `python -m app` in `backend/`, then use **Retry connection**.
- **403 "Access restricted to the local machine":** you are opening the app from another device. Remote access is disabled by default (see `CHM_ALLOW_REMOTE`).
- **Port 8000 already in use:** set `CHM_PORT=8001` and `VITE_BACKEND_URL=http://127.0.0.1:8001`.

---

## License

MIT. Use it freely for learning and portfolios.

---

© HealthMoni · Built by [bernas.dev](https://bernas-ernesto.vercel.app)
