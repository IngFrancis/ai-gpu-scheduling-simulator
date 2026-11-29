"""Per-cluster metrics, all in simulation time (1 tick = 1 simulated second)."""


def percentile(values, pct):
    if not values:
        return 0.0
    ordered = sorted(values)
    k = (len(ordered) - 1) * pct / 100
    lo, hi = int(k), min(int(k) + 1, len(ordered) - 1)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (k - lo)


def calculate_metrics(cluster, now):
    gpus = cluster.gpus
    n = max(len(gpus), 1)
    compute_now = sum(g.used for g in gpus) / sum(g.capacity for g in gpus)
    memory_now = sum(g.memory_used for g in gpus) / sum(g.memory_capacity for g in gpus)
    running = sum(len(g.jobs) for g in gpus)

    # Wait time includes jobs still in the queue (their age so far). Counting
    # only finished jobs would hide exactly the backlog a weak policy creates.
    waits = list(cluster.started_waits) + [j.wait_time(now) for j in cluster.queue]
    elapsed = max(now, 1)

    # Compute that sits idle while jobs are waiting is capacity the policy
    # failed to use ("stranded").
    stranded = (1 - compute_now) if cluster.queue else 0.0

    return {
        "utilization": round(compute_now * 100, 1),
        "utilization_avg": round(cluster.utilization_sum / elapsed * 100, 1),
        "memory_utilization": round(memory_now * 100, 1),
        "stranded": round(stranded * 100, 1),
        "avg_wait_time": round(sum(waits) / len(waits), 1) if waits else 0.0,
        "p95_wait_time": round(percentile(waits, 95), 1),
        "oldest_wait": max((j.wait_time(now) for j in cluster.queue), default=0),
        "throughput": round(cluster.completed_count / elapsed * 60, 2),  # jobs / min
        "completed_jobs": cluster.completed_count,
        "running_jobs": running,
        "queued_jobs": len(cluster.queue),
        "jobs_per_gpu": round(running / n, 2),
        "dropped_jobs": cluster.dropped_count,
        "total_jobs": cluster.submitted_count,
    }
