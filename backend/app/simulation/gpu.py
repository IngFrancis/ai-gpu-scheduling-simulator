class GPU:
    def __init__(self, gpu_id: int, capacity: float = 1.0, memory_capacity: int = 16):
        self.id = gpu_id
        self.capacity = capacity
        self.memory_capacity = memory_capacity
        self.jobs = []

    # Derived from the running jobs rather than tracked incrementally, so float
    # drift from repeated += / -= can never make a GPU look over/under-full.
    @property
    def used(self) -> float:
        return round(sum(job.gpu for job in self.jobs), 4)

    @property
    def memory_used(self) -> int:
        return sum(job.memory for job in self.jobs)

    def can_fit(self, job) -> bool:
        return (
            self.used + job.gpu <= self.capacity + 1e-9
            and self.memory_used + job.memory <= self.memory_capacity
        )

    def assign_job(self, job, tick: int) -> None:
        if not self.can_fit(job):
            raise ValueError(f"job {job.id} does not fit on GPU {self.id}")
        self.jobs.append(job)
        job.start(tick, self.id)

    def step(self, tick: int) -> list:
        """Advance every running job by one tick; return the jobs that finished."""
        finished = []
        for job in self.jobs:
            job.step()
            if job.is_done():
                job.end_tick = tick
                finished.append(job)
        for job in finished:
            self.jobs.remove(job)
        return finished

    def to_dict(self, now: int) -> dict:
        return {
            "id": self.id,
            "capacity": self.capacity,
            "memory_capacity": self.memory_capacity,
            "used": round(self.used, 2),
            "memory_used": self.memory_used,
            "jobs": [job.to_dict(now) for job in self.jobs],
        }
