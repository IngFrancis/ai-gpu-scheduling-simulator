"""Side-by-side simulation: one job stream, two clusters, two policies.

Every tick a batch of jobs arrives (Poisson). Each job spec is cloned into the
FIFO cluster and the Optimized cluster, so any difference between the two is
caused by the scheduling policy alone. The run is reproducible from its seed.
"""

from collections import deque
import math
import random
import threading
import time

from app.metrics.metrics import calculate_metrics
from app.scheduler import POLICIES
from app.simulation.gpu import GPU
from app.simulation.job import Job, JobSpec

NUM_GPUS = 4
HISTORY_LENGTH = 180  # ticks kept for the trend charts
MAX_QUEUE = 250  # safety cap so an overloaded cluster cannot grow without bound
LOAD_LEVELS = {"light": 0.10, "normal": 0.17, "heavy": 0.24}  # mean arrivals / tick
SPEEDS = (0.5, 1, 2, 4, 8)  # ticks per wall-clock second


def poisson(rng: random.Random, lam: float) -> int:
    threshold, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= threshold:
            return k
        k += 1


class Cluster:
    def __init__(self, policy: str, num_gpus: int = NUM_GPUS):
        self.policy = policy
        self.schedule_fn = POLICIES[policy]["schedule"]
        self.gpus = [GPU(i) for i in range(1, num_gpus + 1)]
        self.queue: list[Job] = []
        self.started_waits: list[int] = []
        self.completed_count = 0
        self.submitted_count = 0
        self.dropped_count = 0
        self.utilization_sum = 0.0
        self.history = deque(maxlen=HISTORY_LENGTH)

    def submit(self, spec: JobSpec) -> None:
        self.submitted_count += 1
        if len(self.queue) >= MAX_QUEUE:
            self.dropped_count += 1
            return
        self.queue.append(Job(spec))

    def advance(self, tick: int) -> None:
        for gpu in self.gpus:
            self.completed_count += len(gpu.step(tick))

    def schedule(self, tick: int) -> None:
        for job in self.schedule_fn(self.queue, self.gpus, tick):
            self.started_waits.append(job.wait_time(tick))

    def record(self, tick: int) -> None:
        compute = sum(g.used for g in self.gpus) / sum(g.capacity for g in self.gpus)
        memory = sum(g.memory_used for g in self.gpus) / sum(g.memory_capacity for g in self.gpus)
        self.utilization_sum += compute
        self.history.append(
            {
                "tick": tick,
                "utilization": round(compute * 100, 1),
                "memory": round(memory * 100, 1),
                "queue": len(self.queue),
                "completed": self.completed_count,
            }
        )

    def to_dict(self, now: int) -> dict:
        meta = POLICIES[self.policy]
        return {
            "policy": self.policy,
            "label": meta["label"],
            "summary": meta["summary"],
            "gpus": [g.to_dict(now) for g in self.gpus],
            "queue": [j.to_dict(now) for j in self.queue],
            "metrics": calculate_metrics(self, now),
            "history": list(self.history),
        }


class SimulationEngine:
    def __init__(self, seed: int | None = None, load: str = "normal", speed: float = 1):
        self.seed = seed if seed is not None else random.randint(1, 99_999)
        self.rng = random.Random(self.seed)
        self.load = load
        self.speed = speed
        self.tick = 0
        self.next_job_id = 1
        self.clusters = {name: Cluster(name) for name in POLICIES}
        self.paused = False
        self._lock = threading.RLock()
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    # ---- simulation -------------------------------------------------------
    def step(self) -> None:
        with self._lock:
            self.tick += 1
            # Finish work first so capacity freed this tick is reusable this tick.
            for cluster in self.clusters.values():
                cluster.advance(self.tick)

            for _ in range(poisson(self.rng, LOAD_LEVELS[self.load])):
                spec = JobSpec.random(self.next_job_id, self.tick, self.rng)
                self.next_job_id += 1
                for cluster in self.clusters.values():
                    cluster.submit(spec)

            for cluster in self.clusters.values():
                cluster.schedule(self.tick)
                cluster.record(self.tick)

    def _run(self) -> None:
        while not self._stop.is_set():
            if not self.paused:
                self.step()
            self._stop.wait(1 / self.speed)

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._run, daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=2)
            self._thread = None

    # ---- controls ---------------------------------------------------------
    def configure(self, paused: bool | None = None, speed: float | None = None, load: str | None = None):
        with self._lock:
            if paused is not None:
                self.paused = paused
            if speed is not None:
                if speed not in SPEEDS:
                    raise ValueError(f"speed must be one of {SPEEDS}")
                self.speed = speed
            if load is not None:
                if load not in LOAD_LEVELS:
                    raise ValueError(f"load must be one of {list(LOAD_LEVELS)}")
                self.load = load

    def get_state(self) -> dict:
        with self._lock:
            return {
                "tick": self.tick,
                "seed": self.seed,
                "paused": self.paused,
                "speed": self.speed,
                "load": self.load,
                "options": {"speeds": list(SPEEDS), "loads": list(LOAD_LEVELS)},
                "server_time": time.time(),
                "clusters": {name: c.to_dict(self.tick) for name, c in self.clusters.items()},
            }
