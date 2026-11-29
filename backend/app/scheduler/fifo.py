"""Baseline: strict first-in-first-out, one job per GPU.

This is how many shared clusters start out: each job gets a whole GPU to
itself, and jobs are started strictly in arrival order. Small jobs leave most
of their GPU idle, and nothing behind the head of the queue may start early.
"""


def fifo_schedule(queue, gpus, now):
    started = []
    for gpu in gpus:
        if not queue:
            break
        if not gpu.jobs:
            job = queue.pop(0)
            gpu.assign_job(job, now)
            started.append(job)
    return started
