import type { Cluster, Metrics } from "../lib/types";
import { formatDuration } from "../lib/format";

type Tile = {
  label: string;
  hint: string;
  value: (m: Metrics) => number;
  format: (v: number) => string;
  higherIsBetter: boolean;
  delta: (fifo: number, smart: number) => string;
};

const TILES: Tile[] = [
  {
    label: "Avg GPU utilization",
    hint: "Share of total GPU compute allocated to jobs, averaged over the run",
    value: (m) => m.utilization_avg,
    format: (v) => `${v.toFixed(0)}%`,
    higherIsBetter: true,
    delta: (f, s) => `${s - f >= 0 ? "+" : "−"}${Math.abs(s - f).toFixed(0)} pts`,
  },
  {
    label: "Avg wait time",
    hint: "Time from submission to start, including jobs still waiting",
    value: (m) => m.avg_wait_time,
    format: (v) => formatDuration(v),
    higherIsBetter: false,
    delta: (f, s) => {
      if (f <= 0) return "No waiting yet";
      const less = (1 - s / f) * 100;
      return less >= 0
        ? `${less.toFixed(0)}% less waiting`
        : `${(-less).toFixed(0)}% more waiting`;
    },
  },
  {
    label: "Throughput",
    hint: "Completed jobs per simulated minute",
    value: (m) => m.throughput,
    format: (v) => `${v.toFixed(1)}/min`,
    higherIsBetter: true,
    delta: (f, s) => (f > 0 ? `${(s / f).toFixed(2)}× the jobs done` : "—"),
  },
  {
    label: "Jobs waiting now",
    hint: "Jobs in the queue right now",
    value: (m) => m.queued_jobs,
    format: (v) => `${v}`,
    higherIsBetter: false,
    delta: (f, s) =>
      f === s ? "Same backlog" : f > s ? `${f - s} fewer in queue` : `${s - f} more in queue`,
  },
];

export default function SummaryTiles({
  fifo,
  smart,
  warmingUp,
}: {
  fifo: Cluster;
  smart: Cluster;
  warmingUp: boolean;
}) {
  return (
    <section className="summary" aria-label="FIFO versus Optimized">
      {TILES.map((tile) => {
        const f = tile.value(fifo.metrics);
        const s = tile.value(smart.metrics);
        const tie = Math.abs(s - f) < 1e-9;
        const better = tile.higherIsBetter ? s > f : s < f;
        const tone = warmingUp || tie ? "neutral" : better ? "good" : "bad";
        return (
          <article className="tile" key={tile.label} title={tile.hint}>
            <h3 className="tile-label">{tile.label}</h3>
            <dl className="tile-rows">
              <div className="tile-row">
                <dt>
                  <span className="policy-key policy-fifo" aria-hidden />
                  FIFO
                </dt>
                <dd>{tile.format(f)}</dd>
              </div>
              <div className="tile-row tile-row-strong">
                <dt>
                  <span className="policy-key policy-smart" aria-hidden />
                  Optimized
                </dt>
                <dd>{tile.format(s)}</dd>
              </div>
            </dl>
            <div className={`tile-delta tone-${tone}`}>
              {warmingUp ? (
                "Collecting data…"
              ) : (
                <>
                  <span aria-hidden>{tie ? "=" : better ? "▲" : "▼"}</span>
                  {tile.delta(f, s)}
                </>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
