import { Simulation, type Mode } from "./simulation";

// An explicit API URL retains support for the original Python backend.
// Without one, GitHub Pages runs a separate simulation for each visitor.
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
let simulation: Simulation | undefined;

function localSimulation() {
  if (!simulation) {
    simulation = new Simulation();
    simulation.step();
    window.setInterval(() => simulation!.step(), 1000);
  }
  return simulation;
}

async function request(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE_URL}${path}`, { cache: "no-store", ...init });
  if (!res.ok) throw new Error(`Request failed: ${res.status}`);
  return res.json();
}

export async function fetchState() {
  return BASE_URL ? request("/state") : localSimulation().getState();
}

export async function setMode(mode: Mode) {
  if (BASE_URL) return request(`/mode/${mode}`, { method: "POST" });
  localSimulation().setMode(mode);
}

export async function resetSimulation() {
  if (BASE_URL) return request("/reset", { method: "POST" });
  localSimulation();
  simulation = new Simulation();
  simulation.step();
}
