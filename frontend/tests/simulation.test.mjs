import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation } from '../lib/simulation.ts';

test('FIFO uses only empty GPUs; smart packs jobs within compute and memory capacity', () => {
  const fifo = new Simulation(() => 0);
  const smart = new Simulation(() => 0);
  smart.setMode('smart');
  for (let i = 0; i < 7; i++) { fifo.step(); smart.step(); }
  assert.deepEqual(fifo.getState().gpus.map(gpu => gpu.jobs.length), [1, 1, 1, 1]);
  assert.deepEqual(smart.getState().gpus.map(gpu => gpu.jobs.length), [7, 0, 0, 0]);
  assert.equal(fifo.getState().queue.length, 3);
  assert.equal(smart.getState().queue.length, 0);
});

test('both schedulers preserve jobs and capacity over a long workload and mode switches', () => {
  let seed = 42;
  const sim = new Simulation(() => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32));
  for (let tick = 0; tick < 10000; tick++) {
    if (tick % 100 === 0) sim.setMode(tick % 200 ? 'fifo' : 'smart');
    sim.step();
    const state = sim.getState();
    const running = state.gpus.flatMap(gpu => gpu.jobs);
    const live = [...state.queue, ...running];
    assert.equal(new Set(live.map(job => job.id)).size, live.length);
    assert.equal(live.length + state.metrics.completed_jobs, state.metrics.total_jobs);
    assert.ok(state.queue.length <= 10);
    for (const gpu of state.gpus) {
      assert.ok(gpu.used >= 0 && gpu.used <= 1);
      assert.ok(gpu.memory_used >= 0 && gpu.memory_used <= 16);
      assert.ok(gpu.jobs.every(job => job.remaining > 0));
    }
    assert.ok(state.metrics.avg_wait_time >= 0);
    assert.ok(state.metrics.utilization >= 0 && state.metrics.utilization <= 100);
  }
});

test('completion metrics count generated jobs accurately and snapshots do not mutate engine state', () => {
  const sim = new Simulation(() => 0);
  assert.equal(sim.getState().metrics.total_jobs, 0);
  for (let i = 0; i < 10; i++) sim.step();
  const state = sim.getState();
  assert.equal(state.metrics.total_jobs, 10);
  assert.equal(state.metrics.completed_jobs, 1);
  assert.equal(state.metrics.throughput, 0.1);
  state.queue.length = 0;
  assert.equal(sim.getState().queue.length, 6);
  assert.equal(new Simulation().getState().mode, 'fifo');
});
