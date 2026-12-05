// Growth99 customization: the ring of the Usage page's limit cards (design V6): how much of a limit is left, coloured as
// the bars are (plenty, getting low, out).
import { toneOf } from "./limits-left";

export function ringDash(left: number, size: number, stroke = 12): { radius: number; dash: string } {
  const radius = size / 2 - stroke / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, left)) / 100) * circumference;
  return { radius, dash: `${filled.toFixed(1)} ${circumference.toFixed(1)}` };
}

export function RingGauge({ left, size, caption, label }: { left: number; size: 140 | 124; caption: string; label: string }) {
  const { radius, dash } = ringDash(left, size);
  const center = size / 2;
  return (
    <span role="img" aria-label={label} className="g99-u-ring" data-size={size} data-tone={toneOf(left)}>
      <svg aria-hidden="true" width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={center} cy={center} r={radius} className="g99-u-ring-track" />
        {left > 0 && <circle cx={center} cy={center} r={radius} className="g99-u-ring-fill" strokeDasharray={dash} />}
      </svg>
      <span className="g99-u-ring-text">
        <span className="g99v-num">{`${Math.round(left)}%`}</span>
        <span>{caption}</span>
      </span>
    </span>
  );
}
