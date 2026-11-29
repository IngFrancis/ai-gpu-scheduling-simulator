# AI-Driven GPU Scheduling Simulator

A real-time simulator that compares GPU scheduling policies for shared machine-learning clusters. One stream of jobs is sent to two identical 4-GPU clusters at the same time: one uses a first-in-first-out baseline, the other uses a packing scheduler. A live dashboard shows how each one places jobs, how long jobs wait, and how much GPU capacity goes unused.

![Dashboard comparing FIFO and Optimized scheduling side by side](docs/images/dashboard-light.png)

## Why it matters

GPUs are the most expensive resource in an ML platform, yet many shared clusters give every job a whole GPU. A small inference job that needs 15% of a GPU still blocks all of it, and the queue grows while most of the hardware sits idle. This project makes that waste visible and measures how much a better scheduler recovers.

## Results

Averages over 10 random seeds, 30 simulated minutes each, 4 GPUs per cluster:

| Arrival load | Policy | Avg GPU utilization | Avg wait | Throughput | Jobs waiting at end |
|---|---|---:|---:|---:|---:|
| Light | FIFO | 34% | 12 s | 5.8 jobs/min | 1 |
| | Optimized | 35% | 0.5 s | 5.8 jobs/min | 0 |
| Normal | FIFO | 44% | 4 min 29 s | 7.1 jobs/min | 88 |
| | Optimized | **60%** | **7 s** | **10.0 jobs/min** | **2** |
| Heavy | FIFO | 44% | 7 min 16 s | 7.2 jobs/min | 211 |
| | Optimized | **79%** | **55 s** | **13.4 jobs/min** | **21** |

Under light load both policies keep up. As demand rises, FIFO's throughput stays flat around 7 jobs/min while its queue grows without limit. The packing scheduler nearly doubles throughput and keeps waits short on the same hardware.

## Features

- **Fair, side-by-side comparison.** Both clusters receive the identical job stream (same IDs, sizes and arrival times), so every difference comes from the scheduling policy.
- **Live GPU view.** Each GPU shows its running jobs as blocks sized by compute share, plus memory use and job progress. Capacity left idle while jobs are waiting is highlighted.
- **Waiting queue.** Shows every queued job and how long it has waited.
- **Cross-cluster tracking.** Hover any job to see where it is in both clusters: running, waiting, or finished.
- **Headline metrics and trends.** Utilization, wait time, throughput and backlog, with deltas and 3-minute trend charts.
- **Playback controls.** Pause, step one second at a time, change speed (0.5× to 8×) and arrival load (light, normal, heavy), or reset.
- **Reproducible runs.** Every run has a seed, so a demo can be replayed exactly.
- **Light and dark themes.** Follows the operating-system setting.

## Scheduling policies

### FIFO (baseline)

Each job gets a whole GPU, and jobs start strictly in arrival order. This is simple and predictable, but small jobs waste most of their GPU, and one large job at the head of the queue blocks everything behind it.

### Optimized

Jobs share GPUs whenever both compute and memory fit:

1. **Best fit.** Each job is placed on the GPU it fills most tightly, which keeps large gaps open for large jobs.
2. **Largest first.** Larger jobs are placed before smaller ones so they are not crowded out.
3. **Aging with backfill.** A job that has waited 30 seconds or more moves to the front. If it still cannot fit, the GPU that will free up soonest is reserved for it, and only jobs that finish before then may use that GPU. This prevents large jobs from being starved.

## How the simulation works

- Time advances in ticks; one tick is one simulated second. Playback speed changes how fast ticks happen, not the results.
- Jobs arrive randomly (a Poisson process) in three types: small inference, medium training and large fine-tuning jobs, each with its own range of GPU share, memory and duration.
- Each tick, running jobs progress and finished jobs release their GPU share; new arrivals are copied to both clusters, and each scheduler places waiting jobs.
- Wait time counts jobs still in the queue, so a growing backlog is never hidden from the average.

## Tech stack

| Layer | Technology |
|---|---|
| Simulation and API | Python 3.10+, FastAPI, Pydantic |
| Dashboard | Next.js 15, React 19, TypeScript |
| Tests | pytest |

## Getting started

### Prerequisites

- Python 3.10 or newer
- Node.js 20 or newer

### 1. Start the backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API runs at `http://127.0.0.1:8000`.

### 2. Start the dashboard

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

### Configuration

| Variable | Where | Purpose | Default |
|---|---|---|---|
| `SIM_SEED` | backend | Fixed seed for a reproducible run | random |
| `CORS_ORIGINS` | backend | Comma-separated allowed origins | `*` |
| `NEXT_PUBLIC_API_BASE_URL` | frontend (`.env.local`) | Backend URL | `http://127.0.0.1:8000` |

### Running a demo

1. Start the backend with a fixed seed, for example `SIM_SEED=42 uvicorn app.main:app`.
2. In the dashboard, set **Arrival load** to **Heavy** and **Speed** to **8×**.
3. After about a minute, FIFO's queue is growing and its GPUs show large idle areas, while Optimized runs several jobs per GPU with a short queue. Hover a job to compare its status in both clusters.

## API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/state` | Current tick, seed and playback settings, plus each cluster's GPUs, queue, metrics and history |
| `POST` | `/control` | Update playback: `{"paused": bool, "speed": 0.5 \| 1 \| 2 \| 4 \| 8, "load": "light" \| "normal" \| "heavy"}` (all fields optional) |
| `POST` | `/step` | Advance one tick, useful while paused |
| `POST` | `/reset` | Restart both clusters: `{"seed": int}` (optional) |
| `GET` | `/health` | Health check |

## Metrics

| Metric | Definition |
|---|---|
| Avg GPU utilization | Share of total GPU compute allocated to jobs, averaged over the run |
| Avg wait time | Time from submission to start, including jobs still waiting |
| Throughput | Completed jobs per simulated minute |
| Idle while jobs wait | GPU compute left unused while the queue is not empty |

## Testing

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest
```

The tests cover both schedulers, capacity limits, starvation prevention, metric definitions, reproducibility and the API.

## Project structure

```text
.
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app and simulation lifecycle
│   │   ├── routes/            # HTTP endpoints
│   │   ├── scheduler/         # FIFO and Optimized policies
│   │   ├── simulation/        # Engine, clusters, GPUs and jobs
│   │   └── metrics/           # Metric calculations
│   └── tests/
├── frontend/
│   ├── app/                   # Dashboard page and layout
│   ├── components/            # UI components and charts
│   ├── lib/                   # API client, types and formatting
│   └── styles/
└── docs/                      # Architecture notes and screenshots
```

## Dark theme

![Dashboard in dark theme](docs/images/dashboard-dark.png)

## Roadmap

- Learned (AI-driven) scheduling policies trained on simulated workloads
- Per-tenant fairness and quota controls
- Job preemption and priority classes
- Kubernetes-oriented deployment

## License

All rights reserved. No license has been granted for reuse or distribution.


## Francis Adom review branch

This branch merges the side-by-side simulator from
[CephasTechOrg/AI-Driven-GPU-Scheduling-Simulator](https://github.com/CephasTechOrg/AI-Driven-GPU-Scheduling-Simulator)
(at commit `6ea2f70`) into Francis Yeboah Adom's repository. Original contributor
commits and attribution are preserved. The imported scheduling policies, workload
generator, benchmark results, dashboard, and tests are the upstream team's work.

### Run both services together

After installing the backend and frontend dependencies described above, run
`npm run dev` from the repository root (Node.js 20+). This starts the Python API
and Next.js dashboard together with seed 42 by default. Set `SIM_SEED` to replay a
different seed. Open the URL printed by Next.js.

Browser requests use `/api` on the dashboard's own origin, and Next.js forwards
them to the local Python server; visitors never need access to your localhost.
An explicit `NEXT_PUBLIC_API_BASE_URL` still supports a separately hosted API.

### GitHub Pages compatibility

This updated dashboard depends on the Python API. Unlike the earlier single-cluster
browser demo, it cannot run on GitHub Pages alone. The Pages workflow only deploys
when repository variable `NEXT_PUBLIC_API_BASE_URL` points to a hosted HTTPS API.
Without it, deployment is skipped so the existing live demo stays available.

Benchmark numbers above are upstream's reported results, not a validation of
production-cluster performance. This review branch has automated correctness
tests; it does not implement a learned AI scheduler.
