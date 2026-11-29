export default function Legend() {
  return (
    <div className="legend" aria-label="Legend">
      <span className="legend-item">
        <span className="swatch swatch-job" aria-hidden /> Running job
      </span>
      <span className="legend-item">
        <span className="swatch swatch-idle" aria-hidden /> Idle
      </span>
      <span className="legend-item">
        <span className="swatch swatch-stranded" aria-hidden /> Idle while jobs wait
      </span>
    </div>
  );
}
