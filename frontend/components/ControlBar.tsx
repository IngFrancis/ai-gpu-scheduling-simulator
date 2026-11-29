"use client";

import type { Load, SimState } from "../lib/types";
import { formatClock } from "../lib/format";

type Props = {
  state: SimState | null;
  online: boolean;
  busy: boolean;
  onTogglePause: () => void;
  onStep: () => void;
  onSpeed: (speed: number) => void;
  onLoad: (load: Load) => void;
  onReset: () => void;
};

const LOAD_LABEL: Record<Load, string> = { light: "Light", normal: "Normal", heavy: "Heavy" };

function Segmented<T extends string | number>({
  label,
  value,
  options,
  format,
  onChange,
  disabled,
}: {
  label: string;
  value: T | undefined;
  options: T[];
  format: (v: T) => string;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="control-group">
      <span className="control-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((opt) => (
          <button
            key={String(opt)}
            role="radio"
            aria-checked={opt === value}
            className={opt === value ? "is-active" : ""}
            onClick={() => onChange(opt)}
            disabled={disabled}
          >
            {format(opt)}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ControlBar({
  state,
  online,
  busy,
  onTogglePause,
  onStep,
  onSpeed,
  onLoad,
  onReset,
}: Props) {
  const paused = state?.paused ?? false;
  const status = !online ? "offline" : paused ? "paused" : "live";
  const disabled = !online || busy || !state;

  return (
    <div className="controlbar">
      <div className={`status-pill status-${status}`} aria-live="polite">
        <span className="status-dot" aria-hidden />
        <span className="status-text">
          {status === "live" ? "Live" : status === "paused" ? "Paused" : "Offline"}
        </span>
        <span className="status-clock" title="Simulated time (1 tick = 1 s)">
          {state ? formatClock(state.tick) : "--:--"}
        </span>
      </div>

      <div className="control-group">
        <span className="control-label">Playback</span>
        <div className="button-row">
          <button className="btn btn-primary" onClick={onTogglePause} disabled={disabled}>
            {paused ? "▶ Play" : "❚❚ Pause"}
          </button>
          <button
            className="btn"
            onClick={onStep}
            disabled={disabled || !paused}
            title="Advance one simulated second"
          >
            Step
          </button>
        </div>
      </div>

      <Segmented
        label="Speed"
        value={state?.speed}
        options={state?.options.speeds ?? [0.5, 1, 2, 4, 8]}
        format={(v) => `${v}×`}
        onChange={onSpeed}
        disabled={disabled}
      />

      <Segmented
        label="Arrival load"
        value={state?.load}
        options={state?.options.loads ?? ["light", "normal", "heavy"]}
        format={(v) => LOAD_LABEL[v]}
        onChange={onLoad}
        disabled={disabled}
      />

      <div className="control-group">
        <span className="control-label">Run</span>
        <button className="btn" onClick={onReset} disabled={!online || busy}>
          ↺ Reset
        </button>
      </div>
    </div>
  );
}
