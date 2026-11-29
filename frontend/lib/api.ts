import type { Load, SimState } from "./types";

export const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";

async function request(path: string, init?: RequestInit): Promise<SimState> {
  const res = await fetch(`${BASE_URL}${path}`, {
    cache: "no-store",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Request failed: ${res.status}`);
  }
  return res.json();
}

export const fetchState = () => request("/state");

export const control = (body: { paused?: boolean; speed?: number; load?: Load }) =>
  request("/control", { method: "POST", body: JSON.stringify(body) });

export const stepOnce = () => request("/step", { method: "POST" });

export const resetSimulation = (seed?: number) =>
  request("/reset", {
    method: "POST",
    body: JSON.stringify(seed === undefined ? {} : { seed }),
  });
