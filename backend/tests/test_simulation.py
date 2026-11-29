import random

from fastapi.testclient import TestClient

from app.main import app
from app.scheduler.fifo import fifo_schedule
from app.scheduler.smart import smart_schedule
from app.simulation.engine import SimulationEngine
from app.simulation.gpu import GPU
from app.simulation.job import Job, JobSpec


def make_job(job_id, gpu, memory, duration=10, submit=0):
    return Job(JobSpec(job_id, "training", gpu, memory, duration, submit))


def run(engine, ticks):
    for _ in range(ticks):
        engine.step()


def test_both_clusters_receive_identical_jobs():
    engine = SimulationEngine(seed=7)
    run(engine, 200)
    fifo, smart = engine.clusters["fifo"], engine.clusters["smart"]
    assert fifo.submitted_count == smart.submitted_count == engine.next_job_id - 1
    assert fifo.submitted_count > 0


def test_capacity_never_exceeded():
    engine = SimulationEngine(seed=3, load="heavy")
    for _ in range(400):
        engine.step()
        for cluster in engine.clusters.values():
            for gpu in cluster.gpus:
                assert gpu.used <= gpu.capacity + 1e-9
                assert gpu.memory_used <= gpu.memory_capacity


def test_same_seed_is_reproducible():
    a, b = SimulationEngine(seed=11), SimulationEngine(seed=11)
    run(a, 150)
    run(b, 150)
    assert a.get_state()["clusters"]["smart"]["metrics"] == b.get_state()["clusters"]["smart"]["metrics"]


def test_fifo_is_exclusive_and_in_order():
    gpus = [GPU(1), GPU(2)]
    queue = [make_job(i, 0.1, 2) for i in range(1, 5)]
    started = fifo_schedule(queue, gpus, now=0)
    assert [j.id for j in started] == [1, 2]
    assert all(len(g.jobs) == 1 for g in gpus)
    assert [j.id for j in queue] == [3, 4]


def test_smart_packs_jobs_onto_shared_gpus():
    gpus = [GPU(1)]
    queue = [make_job(i, 0.2, 3) for i in range(1, 5)]
    smart_schedule(queue, gpus, now=0)
    assert len(gpus[0].jobs) == 4
    assert queue == []


def test_smart_reserves_capacity_for_aged_large_job():
    gpu = GPU(1)
    gpu.assign_job(make_job(1, 0.5, 4, duration=20), 0)
    big = make_job(2, 0.9, 10, submit=0)  # aged, cannot fit until job 1 ends
    long_small = make_job(3, 0.2, 2, duration=50, submit=40)  # would block the big job
    short_small = make_job(4, 0.2, 2, duration=5, submit=40)  # finishes before reservation
    queue = [big, long_small, short_small]
    smart_schedule(queue, [gpu], now=40)
    running = {j.id for j in gpu.jobs}
    assert 3 not in running and 4 in running


def test_smart_eventually_runs_every_job():
    engine = SimulationEngine(seed=5, load="heavy")
    run(engine, 300)
    engine.load = "light"
    from app.simulation import engine as engine_module

    original = engine_module.LOAD_LEVELS["light"]
    engine_module.LOAD_LEVELS["light"] = 0.0  # stop arrivals
    try:
        run(engine, 2000)
    finally:
        engine_module.LOAD_LEVELS["light"] = original
    smart = engine.clusters["smart"]
    assert smart.queue == []
    assert smart.completed_count == smart.submitted_count - smart.dropped_count


def test_optimized_beats_fifo_under_normal_load():
    engine = SimulationEngine(seed=42)
    run(engine, 600)
    fifo = engine.get_state()["clusters"]["fifo"]["metrics"]
    smart = engine.get_state()["clusters"]["smart"]["metrics"]
    assert smart["avg_wait_time"] < fifo["avg_wait_time"]
    assert smart["throughput"] >= fifo["throughput"]
    assert smart["queued_jobs"] <= fifo["queued_jobs"]


def test_wait_metric_counts_jobs_still_queued():
    engine = SimulationEngine(seed=1)
    fifo = engine.clusters["fifo"]
    for gpu in fifo.gpus:
        gpu.assign_job(make_job(1000 + gpu.id, 0.1, 1, duration=500), 0)
    fifo.queue.append(make_job(1, 0.1, 1, submit=0))
    engine.tick = 30
    metrics = engine.get_state()["clusters"]["fifo"]["metrics"]
    assert metrics["avg_wait_time"] == 30
    assert metrics["oldest_wait"] == 30


def test_api_endpoints():
    with TestClient(app) as client:
        assert client.get("/health").json() == {"status": "ok"}
        client.post("/control", json={"paused": True})
        state = client.post("/reset", json={"seed": 9}).json()
        assert state["seed"] == 9 and state["paused"] is True
        tick = client.post("/step").json()["tick"]
        assert tick == state["tick"] + 1
        assert set(state["clusters"]) == {"fifo", "smart"}
        assert client.post("/control", json={"speed": 3}).status_code == 422
        assert client.post("/control", json={"load": "extreme"}).status_code == 422
        assert client.post("/control", json={"speed": 4, "load": "heavy"}).json()["speed"] == 4
