export type Policy = "fifo" | "smart";
export type JobType = "inference" | "training" | "finetune";
export type Load = "light" | "normal" | "heavy";

export type Job = {
  id: number;
  type: JobType;
  gpu: number;
  memory: number;
  duration: number;
  remaining: number;
  submit_tick: number;
  start_tick: number | null;
  wait: number;
};

export type GPU = {
  id: number;
  capacity: number;
  memory_capacity: number;
  used: number;
  memory_used: number;
  jobs: Job[];
};

export type Metrics = {
  utilization: number;
  utilization_avg: number;
  memory_utilization: number;
  stranded: number;
  avg_wait_time: number;
  p95_wait_time: number;
  oldest_wait: number;
  throughput: number;
  completed_jobs: number;
  running_jobs: number;
  queued_jobs: number;
  jobs_per_gpu: number;
  dropped_jobs: number;
  total_jobs: number;
};

export type HistoryPoint = {
  tick: number;
  utilization: number;
  memory: number;
  queue: number;
  completed: number;
};

export type Cluster = {
  policy: Policy;
  label: string;
  summary: string;
  gpus: GPU[];
  queue: Job[];
  metrics: Metrics;
  history: HistoryPoint[];
};

export type SimState = {
  tick: number;
  seed: number;
  paused: boolean;
  speed: number;
  load: Load;
  options: { speeds: number[]; loads: Load[] };
  clusters: Record<Policy, Cluster>;
};

export const POLICIES: Policy[] = ["fifo", "smart"];

export const JOB_TYPE_LABEL: Record<JobType, string> = {
  inference: "Inference",
  training: "Training",
  finetune: "Fine-tune",
};
