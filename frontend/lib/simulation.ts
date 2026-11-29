export type Mode = "fifo" | "smart";
export type Job = {
  id: number;
  gpu: number;
  memory: number;
  duration: number;
  remaining: number;
};
type QueuedJob = Job & { submitted: number; started?: number };
type GPU = { id: number; jobs: QueuedJob[] };

// Each step follows the Python engine: generate, schedule, then advance jobs.
export class Simulation {
  private queue: QueuedJob[] = [];
  private gpus: GPU[] = Array.from({ length: 4 }, (_, i) => ({ id: i + 1, jobs: [] }));
  private generated = 0;
  private completed = 0;
  private totalWait = 0;
  private ticks = 0;
  private mode: Mode = "fifo";

  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  setMode(mode: Mode) {
    this.mode = mode;
  }

  step() {
    if (this.queue.length < 10) {
      const gpu = Math.round((0.1 + this.random() * 0.6) * 100) / 100;
      const memory = 2 + Math.floor(this.random() * 11);
      const duration = 10 + Math.floor(this.random() * 91);
      this.queue.push({ id: ++this.generated, gpu, memory, duration,
        remaining: duration, submitted: this.ticks });
    }

    for (const gpu of this.gpus) {
      const candidates = this.mode === "fifo"
        ? (gpu.jobs.length === 0 ? this.queue.slice(0, 1) : [])
        : [...this.queue];
      let used = gpu.jobs.reduce((sum, job) => sum + Math.round(job.gpu * 100), 0);
      let memoryUsed = gpu.jobs.reduce((sum, job) => sum + job.memory, 0);
      for (const job of candidates) {
        const demand = Math.round(job.gpu * 100);
        if (used + demand <= 100 && memoryUsed + job.memory <= 16) {
          job.started = this.ticks;
          gpu.jobs.push(job);
          used += demand;
          memoryUsed += job.memory;
          this.queue.splice(this.queue.indexOf(job), 1);
        }
      }
      for (const job of gpu.jobs) {
        job.remaining--;
        if (job.remaining === 0) {
          this.completed++;
          this.totalWait += job.started! - job.submitted;
        }
      }
      gpu.jobs = gpu.jobs.filter(job => job.remaining > 0);
    }
    this.ticks++;
  }

  getState() {
    const round = (value: number) => Math.round(value * 100) / 100;
    const serialize = ({ id, gpu, memory, duration, remaining }: QueuedJob): Job =>
      ({ id, gpu, memory, duration, remaining });
    const gpus = this.gpus.map(gpu => ({
      id: gpu.id,
      used: round(gpu.jobs.reduce((sum, job) => sum + job.gpu, 0)),
      memory_used: gpu.jobs.reduce((sum, job) => sum + job.memory, 0),
      jobs: gpu.jobs.map(serialize),
    }));
    return {
      queue: this.queue.map(serialize),
      gpus,
      mode: this.mode,
      metrics: {
        utilization: round(gpus.reduce((sum, gpu) => sum + gpu.used, 0) / gpus.length * 100),
        avg_wait_time: this.completed ? round(this.totalWait / this.completed) : 0,
        throughput: round(this.completed / Math.max(this.ticks, 1)),
        completed_jobs: this.completed,
        total_jobs: this.generated,
      },
    };
  }
}
