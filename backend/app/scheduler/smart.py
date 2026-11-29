"""Optimized: best-fit bin packing with aging and backfill reservations.

1. Jobs share GPUs: any job whose compute share and memory fit may be packed
   next to others.
2. Placement is best-fit: a job goes to the GPU it fills most tightly, which
   keeps large holes open for large jobs and reduces fragmentation.
3. Big jobs are considered before small ones, so they are not crowded out.
4. Aging: once a job has waited AGING_TICKS it jumps ahead of everything else.
   If the oldest such job still cannot fit anywhere, the scheduler reserves the
   GPU that frees up soonest for it and only backfills that GPU with jobs that
   will finish before the reservation (EASY backfilling). That prevents the
   starvation a naive "pack whatever fits" policy suffers from.
"""

AGING_TICKS = 30


def _dominant_share(job, gpu):
    return max(job.gpu / gpu.capacity, job.memory / gpu.memory_capacity)


def _leftover_after(gpu, job):
    compute_left = gpu.capacity - gpu.used - job.gpu
    memory_left = (gpu.memory_capacity - gpu.memory_used - job.memory) / gpu.memory_capacity
    return compute_left + memory_left


def _earliest_fit(job, gpus, now):
    """(gpu, tick) at which `job` could first start, given running jobs' remaining time."""
    best = None
    for gpu in gpus:
        if job.gpu > gpu.capacity or job.memory > gpu.memory_capacity:
            continue
        used, mem = gpu.used, gpu.memory_used
        for running in sorted(gpu.jobs, key=lambda j: j.remaining):
            used -= running.gpu
            mem -= running.memory
            if used + job.gpu <= gpu.capacity + 1e-9 and mem + job.memory <= gpu.memory_capacity:
                tick = now + running.remaining
                if best is None or tick < best[1]:
                    best = (gpu, tick)
                break
    return best


def smart_schedule(queue, gpus, now):
    if not queue or not gpus:
        return []

    aged = [j for j in queue if now - j.submit_tick >= AGING_TICKS]  # queue is FIFO-ordered
    aged_ids = {j.id for j in aged}
    fresh = sorted(
        (j for j in queue if j.id not in aged_ids),
        key=lambda j: (-_dominant_share(j, gpus[0]), j.submit_tick),
    )

    started = []
    reservation = None  # (gpu, tick)

    for job in aged + fresh:
        candidates = [g for g in gpus if g.can_fit(job)]
        if reservation is not None:
            res_gpu, res_tick = reservation
            candidates = [
                g for g in candidates if g is not res_gpu or now + job.duration <= res_tick
            ]

        if candidates:
            target = min(candidates, key=lambda g: (_leftover_after(g, job), g.id))
            target.assign_job(job, now)
            started.append(job)
        elif job.id in aged_ids and reservation is None:
            reservation = _earliest_fit(job, gpus, now)

    started_ids = {j.id for j in started}
    queue[:] = [j for j in queue if j.id not in started_ids]
    return started
