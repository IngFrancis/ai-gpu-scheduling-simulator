"use client";

import type { Cluster, GPU, Job } from "../lib/types";
import { JOB_TYPE_LABEL } from "../lib/types";
import { formatDuration } from "../lib/format";
import { useJobHoverProps } from "./HoverContext";

const QUEUE_PREVIEW = 36;
const AGING_TICKS = 30; // mirrors backend smart scheduler; used to flag long waits
const LABEL_MIN_SHARE = 0.16; // only print a job id inside segments wide enough for it

function JobSegment({ job }: { job: Job }) {
  const { isHovered, props } = useJobHoverProps(job);
  const progress = 1 - job.remaining / job.duration;
  return (
    <div
      {...props}
      className={`segment job-${job.type}${isHovered ? " is-hovered" : ""}`}
      style={{ width: `${job.gpu * 100}%` }}
      aria-label={`Job ${job.id}, ${JOB_TYPE_LABEL[job.type]}, ${Math.round(job.gpu * 100)}% GPU, ${job.remaining}s left`}
    >
      {job.gpu >= LABEL_MIN_SHARE ? <span className="segment-label">#{job.id}</span> : null}
      <span className="segment-progress" style={{ width: `${progress * 100}%` }} aria-hidden />
    </div>
  );
}

function GpuRow({ gpu, hasBacklog }: { gpu: GPU; hasBacklog: boolean }) {
  const idle = Math.max(0, gpu.capacity - gpu.used);
  const memShare = gpu.memory_used / gpu.memory_capacity;
  return (
    <div className="gpu-row">
      <div className="gpu-name">
        <strong>GPU {gpu.id}</strong>
        <span>
          {gpu.jobs.length} {gpu.jobs.length === 1 ? "job" : "jobs"}
        </span>
      </div>

      <div className="gpu-bars">
        <div className="compute-track" aria-label={`GPU ${gpu.id} compute`}>
          {gpu.jobs.map((job) => (
            <JobSegment key={job.id} job={job} />
          ))}
          {idle > 0.005 ? (
            <div
              className={`segment-idle${hasBacklog ? " is-stranded" : ""}`}
              style={{ width: `${idle * 100}%` }}
              title={
                hasBacklog
                  ? `${Math.round(idle * 100)}% idle while jobs are waiting`
                  : `${Math.round(idle * 100)}% idle`
              }
            />
          ) : null}
        </div>
        <div className="memory-track" title={`Memory ${gpu.memory_used} / ${gpu.memory_capacity} GB`}>
          <div className="memory-fill" style={{ width: `${memShare * 100}%` }} />
        </div>
      </div>

      <div className="gpu-values">
        <strong>{Math.round(gpu.used * 100)}%</strong>
        <span>
          {gpu.memory_used}/{gpu.memory_capacity} GB
        </span>
      </div>
    </div>
  );
}

function QueueChip({ job, position }: { job: Job; position: number }) {
  const { isHovered, props } = useJobHoverProps(job);
  const aged = job.wait >= AGING_TICKS;
  return (
    <li
      {...props}
      className={`chip job-${job.type}${isHovered ? " is-hovered" : ""}${aged ? " is-aged" : ""}`}
      aria-label={`Position ${position}: job ${job.id}, ${JOB_TYPE_LABEL[job.type]}, waiting ${formatDuration(job.wait)}`}
    >
      <span className="chip-id">#{job.id}</span>
      <span className="chip-demand" aria-hidden>
        <span style={{ width: `${job.gpu * 100}%` }} />
      </span>
      <span className="chip-wait">
        
        {formatDuration(job.wait)}
      </span>
    </li>
  );
}

export default function PolicyPanel({ cluster }: { cluster: Cluster }) {
  const m = cluster.metrics;
  const hasBacklog = cluster.queue.length > 0;
  const preview = cluster.queue.slice(0, QUEUE_PREVIEW);
  const hidden = cluster.queue.length - preview.length;

  return (
    <section className={`policy-panel policy-panel-${cluster.policy}`}>
      <header className="policy-header">
        <div>
          <h2>
            <span className={`policy-key policy-${cluster.policy}`} aria-hidden />
            {cluster.label}
            <span className="policy-tag">{cluster.policy === "fifo" ? "Baseline" : "Recommended"}</span>
          </h2>
          <p>{cluster.summary}</p>
        </div>
        <dl className="policy-stats">
          <div>
            <dt>Running</dt>
            <dd>{m.running_jobs}</dd>
          </div>
          <div>
            <dt>Waiting</dt>
            <dd>{m.queued_jobs}</dd>
          </div>
          <div>
            <dt>Done</dt>
            <dd>{m.completed_jobs}</dd>
          </div>
        </dl>
      </header>

      <div className="block">
        <div className="block-head">
          <h3>GPU cluster</h3>
          <span className="block-meta">
            Compute {m.utilization.toFixed(0)}% · Memory {m.memory_utilization.toFixed(0)}% ·{" "}
            {m.jobs_per_gpu.toFixed(1)} jobs/GPU
            {m.stranded > 0 ? (
              <span className="stranded-flag">
                {" "}
                · {m.stranded.toFixed(0)}% idle while jobs wait
              </span>
            ) : null}
          </span>
        </div>
        <div className="gpu-list">
          {cluster.gpus.map((gpu) => (
            <GpuRow key={gpu.id} gpu={gpu} hasBacklog={hasBacklog} />
          ))}
        </div>
      </div>

      <div className="block block-queue">
        <div className="block-head">
          <h3>
            Waiting queue <span className="count">{cluster.queue.length}</span>
          </h3>
          <span className="block-meta">
            {hasBacklog ? `Oldest waiting ${formatDuration(m.oldest_wait)}` : "Every job has a GPU"}
            {m.dropped_jobs > 0 ? ` · ${m.dropped_jobs} rejected (queue full)` : ""}
          </span>
        </div>
        {hasBacklog ? (
          <ol className="queue">
            {preview.map((job, i) => (
              <QueueChip key={job.id} job={job} position={i + 1} />
            ))}
            {hidden > 0 ? <li className="chip chip-more">+{hidden} more</li> : null}
          </ol>
        ) : (
          <p className="empty">Queue is empty — new jobs start as soon as they arrive.</p>
        )}
      </div>
    </section>
  );
}
