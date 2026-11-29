"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ControlBar from "../components/ControlBar";
import { HoverContext, type HoverTarget } from "../components/HoverContext";
import JobTooltip from "../components/JobTooltip";
import Legend from "../components/Legend";
import SectionTitle from "../components/SectionTitle";
import PolicyPanel from "../components/PolicyPanel";
import SummaryTiles from "../components/SummaryTiles";
import TrendChart from "../components/TrendChart";
import { control, fetchState, resetSimulation, stepOnce } from "../lib/api";
import type { Job, Load, SimState } from "../lib/types";

const POLL_MS = 500;
const WARMUP_TICKS = 20;

export default function Home() {
  const [state, setState] = useState<SimState | null>(null);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverTarget>(null);
  // Ignore poll responses that were in flight while a control action changed state.
  const version = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      const v = version.current;
      try {
        const next = await fetchState();
        if (!cancelled && v === version.current) {
          setState(next);
          setOnline(true);
        }
      } catch {
        if (!cancelled) setOnline(false);
      } finally {
        if (!cancelled) timer = setTimeout(poll, POLL_MS);
      }
    };

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const run = useCallback(async (action: () => Promise<SimState>, failure: string) => {
    setBusy(true);
    version.current += 1;
    try {
      const next = await action();
      setState(next);
      setOnline(true);
      setActionError(null);
    } catch {
      setActionError(failure);
    } finally {
      setBusy(false);
    }
  }, []);

  const hoverApi = useMemo(
    () => ({
      hoveredId: hover?.job.id ?? null,
      show: (job: Job, x: number, y: number) => setHover({ job, x, y }),
      hide: () => setHover(null),
    }),
    [hover],
  );

  const clusters = state?.clusters ?? null;
  const warmingUp = (state?.tick ?? 0) < WARMUP_TICKS;
  const series = clusters
    ? [
        { policy: "fifo" as const, label: "FIFO", points: clusters.fifo.history },
        { policy: "smart" as const, label: "Optimized", points: clusters.smart.history },
      ]
    : [];
  // Completions inside the visible window, so both lines start at 0 and the gap shows extra work.
  const completedSeries = series.map((s) => {
    const base = s.points[0]?.completed ?? 0;
    return { ...s, points: s.points.map((p) => ({ ...p, completed: p.completed - base })) };
  });

  return (
    <HoverContext.Provider value={hoverApi}>
      <main
        className={`app${hover ? " has-hover" : ""}`}
        onMouseOver={(e) => {
          // A hovered job can finish and unmount without firing mouseleave.
          if (hover && !(e.target as HTMLElement).closest("[data-job]")) setHover(null);
        }}
      >
        <header className="topbar">
          <div className="brand">
            <h1>GPU Scheduling Simulator</h1>
            <p>
              One job stream, two schedulers, 4 GPUs each.
              {state ? (
                <span className="seed" title="Runs with the same seed get the same jobs">
                  {" "}
                  Seed {state.seed}
                </span>
              ) : null}
            </p>
          </div>
          <ControlBar
            state={state}
            online={online}
            busy={busy}
            onTogglePause={() =>
              run(() => control({ paused: !state?.paused }), "Could not change playback")
            }
            onStep={() => run(stepOnce, "Could not step the simulation")}
            onSpeed={(speed) => run(() => control({ speed }), "Could not change speed")}
            onLoad={(load: Load) => run(() => control({ load }), "Could not change load")}
            onReset={() => run(() => resetSimulation(), "Could not reset the simulation")}
          />
        </header>

        {!online ? (
          <div className="banner banner-error" role="alert">
            <strong>The simulation is reconnecting.</strong> Retrying automatically…
          </div>
        ) : null}
        {actionError ? (
          <div className="banner banner-error" role="alert">
            {actionError}
          </div>
        ) : null}

        {!clusters ? (
          <div className="loading" aria-busy>
            <div className="skeleton skeleton-row" />
            <div className="skeleton-grid">
              <div className="skeleton skeleton-panel" />
              <div className="skeleton skeleton-panel" />
            </div>
          </div>
        ) : (
          <>
            <div className="section">
              <SectionTitle title="Head to head" detail="Same jobs, same GPUs. Only the scheduler differs." />
              <SummaryTiles fifo={clusters.fifo} smart={clusters.smart} warmingUp={warmingUp} />
            </div>

            <div className="section">
              <SectionTitle
                title="Live clusters"
                detail="How each scheduler packs jobs onto its 4 GPUs right now."
                aside={<Legend />}
              />
              <div className="compare">
              <PolicyPanel cluster={clusters.fifo} />
              <PolicyPanel cluster={clusters.smart} />
            </div>

            </div>

            <div className="section">
              <SectionTitle title="Over time" detail="The last 3 minutes of the run." />
            <section className="trends" aria-label="Trends over time">
              <TrendChart
                title="Jobs completed"
                subtitle="Finished in the last 3 minutes. The gap is extra work done"
                series={completedSeries}
                value={(p) => p.completed}
                format={(v) => `${Math.round(v)}`}
              />
              <TrendChart
                title="Jobs waiting"
                subtitle="Queue length, last 3 minutes"
                series={series}
                value={(p) => p.queue}
                format={(v) => `${Math.round(v)}`}
              />
              <TrendChart
                title="GPU utilization"
                subtitle="Compute allocated. Low is fine only when nothing waits"
                series={series}
                value={(p) => p.utilization}
                format={(v) => `${Math.round(v)}%`}
                fixedMax={100}
              />
            </section>
            </div>

            <details className="explainer">
              <summary>How the two schedulers and the metrics work</summary>
              <div className="explainer-grid">
                <div>
                  <h4>
                    <span className="policy-key policy-fifo" aria-hidden /> FIFO (baseline)
                  </h4>
                  <p>
                    Each job gets a whole GPU to itself and jobs start strictly in arrival order.
                    A 15% inference job still blocks an entire GPU, so most of the cluster sits
                    idle while the queue grows.
                  </p>
                </div>
                <div>
                  <h4>
                    <span className="policy-key policy-smart" aria-hidden /> Optimized (packing)
                  </h4>
                  <p>
                    Jobs share GPUs whenever compute and memory fit. Each job goes to the GPU it
                    fills most tightly (best fit), large jobs are placed first, and any job
                    waiting over 30 s gets priority plus a reserved GPU so it can't be starved.
                  </p>
                </div>
                <div>
                  <h4>Fair comparison</h4>
                  <p>
                    Both clusters receive the identical job stream (same IDs, sizes and arrival
                    times). Time is simulated: 1 tick = 1 second, so speed changes don't skew
                    results. Wait time includes jobs still in the queue.
                  </p>
                </div>
              </div>
            </details>
          </>
        )}

        <JobTooltip target={hover} clusters={clusters} />
      </main>
    </HoverContext.Provider>
  );
}
