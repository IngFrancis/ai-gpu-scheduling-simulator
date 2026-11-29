"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Cluster, Job, Policy } from "../lib/types";
import { JOB_TYPE_LABEL, POLICIES } from "../lib/types";
import { formatDuration } from "../lib/format";

type Where =
  | { kind: "running"; gpu: number; remaining: number; waited: number }
  | { kind: "queued"; position: number; wait: number }
  | { kind: "done" };

function locate(cluster: Cluster, id: number): Where {
  for (const gpu of cluster.gpus) {
    const job = gpu.jobs.find((j) => j.id === id);
    if (job) return { kind: "running", gpu: gpu.id, remaining: job.remaining, waited: job.wait };
  }
  const pos = cluster.queue.findIndex((j) => j.id === id);
  if (pos >= 0) return { kind: "queued", position: pos + 1, wait: cluster.queue[pos].wait };
  return { kind: "done" };
}

function describe(w: Where) {
  if (w.kind === "running")
    return `Running on GPU ${w.gpu} · ${formatDuration(w.remaining)} left · waited ${formatDuration(w.waited)}`;
  if (w.kind === "queued") return `Waiting #${w.position} in queue · ${formatDuration(w.wait)} so far`;
  return "Finished";
}

export default function JobTooltip({
  target,
  clusters,
}: {
  target: { job: Job; x: number; y: number } | null;
  clusters: Record<Policy, Cluster> | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!target || !ref.current) return;
    const { width, height } = ref.current.getBoundingClientRect();
    const margin = 14;
    let left = target.x + margin;
    let top = target.y + margin;
    if (left + width > window.innerWidth - 8) left = target.x - width - margin;
    if (top + height > window.innerHeight - 8) top = target.y - height - margin;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [target]);

  if (!target || !clusters) return null;
  const { job } = target;

  return (
    <div ref={ref} className="tooltip" role="tooltip" style={{ left: pos.left, top: pos.top }}>
      <div className="tooltip-head">
        <span className={`swatch job-${job.type}`} aria-hidden />
        <strong>Job #{job.id}</strong>
        <span>{JOB_TYPE_LABEL[job.type]}</span>
      </div>
      <div className="tooltip-specs">
        {Math.round(job.gpu * 100)}% GPU · {job.memory} GB · {formatDuration(job.duration)} runtime
      </div>
      <ul className="tooltip-where">
        {POLICIES.map((p) => (
          <li key={p}>
            <span className={`policy-key policy-${p}`} aria-hidden />
            <span className="tooltip-policy">{clusters[p].label}</span>
            <span>{describe(locate(clusters[p], job.id))}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
