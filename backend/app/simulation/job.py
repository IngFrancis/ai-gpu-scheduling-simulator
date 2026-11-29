"""Job model.

Jobs are described by a *spec* (what the workload needs) that is generated once
and then cloned into every cluster, so FIFO and Optimized see the exact same
arrival stream. Time is measured in simulation ticks (1 tick = 1 simulated
second), never wall-clock time, so results do not depend on server load or the
playback speed.
"""

from dataclasses import dataclass
import random

# Workload classes: (weight, gpu share range, memory GB range, duration range)
JOB_TYPES = {
    "inference": (0.50, (0.10, 0.25), (2, 5), (8, 25)),
    "training": (0.35, (0.30, 0.50), (5, 9), (25, 60)),
    "finetune": (0.15, (0.55, 0.90), (9, 14), (40, 90)),
}


@dataclass(frozen=True)
class JobSpec:
    id: int
    type: str
    gpu: float  # fraction of one GPU's compute (0-1]
    memory: int  # GB
    duration: int  # ticks
    submit_tick: int

    @classmethod
    def random(cls, job_id: int, submit_tick: int, rng: random.Random) -> "JobSpec":
        names = list(JOB_TYPES)
        weights = [JOB_TYPES[n][0] for n in names]
        job_type = rng.choices(names, weights=weights, k=1)[0]
        _, gpu_rng, mem_rng, dur_rng = JOB_TYPES[job_type]
        return cls(
            id=job_id,
            type=job_type,
            gpu=round(rng.uniform(*gpu_rng), 2),
            memory=rng.randint(*mem_rng),
            duration=rng.randint(*dur_rng),
            submit_tick=submit_tick,
        )


class Job:
    def __init__(self, spec: JobSpec):
        self.spec = spec
        self.remaining = spec.duration
        self.start_tick: int | None = None
        self.end_tick: int | None = None
        self.gpu_id: int | None = None

    # Convenience accessors so schedulers read naturally.
    @property
    def id(self) -> int:
        return self.spec.id

    @property
    def gpu(self) -> float:
        return self.spec.gpu

    @property
    def memory(self) -> int:
        return self.spec.memory

    @property
    def duration(self) -> int:
        return self.spec.duration

    @property
    def submit_tick(self) -> int:
        return self.spec.submit_tick

    def start(self, tick: int, gpu_id: int) -> None:
        self.start_tick = tick
        self.gpu_id = gpu_id

    def step(self) -> None:
        if self.remaining > 0:
            self.remaining -= 1

    def is_done(self) -> bool:
        return self.remaining <= 0

    def wait_time(self, now: int) -> int:
        """Ticks spent waiting: realised if started, otherwise age so far."""
        end = self.start_tick if self.start_tick is not None else now
        return end - self.submit_tick

    def to_dict(self, now: int) -> dict:
        return {
            "id": self.id,
            "type": self.spec.type,
            "gpu": self.gpu,
            "memory": self.memory,
            "duration": self.duration,
            "remaining": self.remaining,
            "submit_tick": self.submit_tick,
            "start_tick": self.start_tick,
            "wait": self.wait_time(now),
        }
