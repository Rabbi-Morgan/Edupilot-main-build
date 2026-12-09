// "Core subjects · pupil vs class average" (Figma A07.3c page 2): one pair of bars per subject
// group or ungrouped subject. Plain SVG, no chart library. Values are printed on the bars, so
// the chart still reads in black and white.
import type { CardUnit } from "../card-calc";
import styles from "./report-card.module.css";

const WIDTH = 420;
const HEIGHT = 170;
const LEFT = 24;
const TOP = 12;
const BOTTOM = 22;
const PLOT = HEIGHT - TOP - BOTTOM;

const y = (value: number) => TOP + PLOT - (Math.min(100, Math.max(0, value)) / 100) * PLOT;

export function ScoreChart({ units }: { units: CardUnit[] }) {
  if (units.length === 0) return <p className={styles.small}>No scored subjects yet.</p>;
  const slot = (WIDTH - LEFT) / units.length;
  const bar = Math.min(26, slot / 3);
  return (
    <figure style={{ margin: 0 }}>
      <svg className={styles.chart} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Pupil average and class average per subject group">
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line className={styles.axis} x1={LEFT} x2={WIDTH} y1={y(tick)} y2={y(tick)} />
            <text className={styles.chartText} x={LEFT - 4} y={y(tick) + 2.5} textAnchor="end">
              {tick}
            </text>
          </g>
        ))}
        {units.map((u, i) => {
          const x = LEFT + i * slot + slot / 2;
          return (
            <g key={u.name}>
              {u.pupil !== null && (
                <>
                  <rect className={styles.barPupil} x={x - bar - 1} y={y(u.pupil)} width={bar} height={y(0) - y(u.pupil)} />
                  <text className={styles.chartValue} x={x - bar / 2 - 1} y={y(u.pupil) - 2} textAnchor="middle">
                    {u.pupil}
                  </text>
                </>
              )}
              {u.classAverage !== null && (
                <>
                  <rect className={styles.barClass} x={x + 1} y={y(u.classAverage)} width={bar} height={y(0) - y(u.classAverage)} />
                  <text className={styles.chartText} x={x + bar / 2 + 1} y={y(u.classAverage) - 2} textAnchor="middle">
                    {u.classAverage}
                  </text>
                </>
              )}
              <text className={styles.chartText} x={x} y={HEIGHT - 8} textAnchor="middle">
                {u.name.length > 14 ? `${u.name.slice(0, 13)}…` : u.name}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className={styles.legend}>
        <span>
          <span className={styles.swatch} style={{ background: "var(--brand-primary)" }} />
          Pupil
        </span>
        <span>
          <span className={styles.swatch} style={{ background: "var(--color-border-strong)" }} />
          Class average
        </span>
      </figcaption>
    </figure>
  );
}
