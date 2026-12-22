/**
 * Contour-wave geometry for the topographic strata backdrop.
 *
 * Each wave is stored as the twelve numbers of an absolute
 * `M x y C x y x y x y S x y x y` path, so the same data can be
 * re-emitted as a deformed path without parsing strings.
 */
export type WaveTone = 'primary' | 'secondary' | 'muted';

export interface WaveSpec {
  /** x0 y0 c1x c1y c2x c2y x3 y3 s4x s4y s5x s5y */
  points: readonly number[];
  tone: WaveTone;
  width: number;
  opacity: number;
  /** Idle drift duration in seconds. */
  drift: number;
}

export interface WaveInfluence {
  x: number;
  y: number;
  energy: number;
  /** Reach in backdrop units; the pointer reaches further than a star. */
  reach?: number;
}

const W = (
  points: readonly number[],
  tone: WaveTone,
  width: number,
  opacity: number,
  drift: number,
): WaveSpec => ({ points, tone, width, opacity, drift });

const round = (value: number) => Math.round(value * 10) / 10;

export function buildWavePath(points: readonly number[]): string {
  return (
    `M ${round(points[0])} ${round(points[1])}` +
    ` C ${round(points[2])} ${round(points[3])} ${round(points[4])} ${round(points[5])} ${round(points[6])} ${round(points[7])}` +
    ` S ${round(points[8])} ${round(points[9])} ${round(points[10])} ${round(points[11])}`
  );
}

/**
 * Bend a wave around one or two influences. Only points near an influence
 * move, and the lift decays with vertical distance so far lines stay still.
 */
export function deformWave(
  base: readonly number[],
  influences: readonly WaveInfluence[],
): string {
  const active = influences.filter((item) => item.energy > 0.002);
  if (active.length === 0) return buildWavePath(base);

  const out: number[] = new Array(12);
  for (let i = 0; i < 12; i += 2) {
    const x = base[i];
    const y = base[i + 1];
    let lift = 0;

    for (const item of active) {
      const reach = item.reach ?? 300;
      const distanceX = (x - item.x) / reach;
      const distanceY = (item.y - y) / (reach * 0.87);
      const falloff = Math.exp(-(distanceX * distanceX)) * Math.exp(-(distanceY * distanceY));
      lift += (item.y - y) * 0.12 * falloff * item.energy;
    }

    out[i] = x;
    out[i + 1] = y + Math.max(-14, Math.min(14, lift));
  }
  return buildWavePath(out);
}

export const WAVE_FIELD: readonly WaveSpec[] = [
  W([-160, 568, 120, 526, 350, 668, 650, 634, 1140, 568, 1730, 610], 'muted', 0.65, 0.24, 52),
  W([-150, 598, 110, 558, 340, 700, 640, 664, 1140, 596, 1720, 638], 'secondary', 0.72, 0.34, 46),
  W([-140, 632, 170, 592, 400, 700, 700, 672, 1200, 604, 1720, 656], 'primary', 0.9, 0.42, 58),
  W([-150, 662, 120, 618, 360, 690, 620, 668, 1120, 618, 1720, 665], 'muted', 0.7, 0.3, 39),
  W([-120, 694, 180, 642, 380, 730, 660, 700, 1180, 642, 1720, 700], 'primary', 1.05, 0.54, 64),
  W([-140, 724, 160, 672, 420, 760, 720, 730, 1220, 672, 1720, 725], 'secondary', 0.75, 0.4, 51),
  W([-130, 748, 140, 698, 400, 782, 690, 755, 1200, 700, 1720, 748], 'muted', 0.78, 0.32, 43),
  W([-120, 762, 200, 706, 460, 796, 760, 765, 1240, 706, 1730, 760], 'primary', 0.95, 0.58, 68),
  W([-145, 796, 220, 742, 500, 834, 800, 807, 1280, 748, 1720, 800], 'secondary', 0.72, 0.38, 47),
  W([-140, 812, 180, 766, 470, 852, 770, 826, 1260, 772, 1720, 820], 'muted', 0.8, 0.34, 55),
  W([-120, 842, 240, 792, 540, 876, 840, 849, 1320, 792, 1720, 842], 'primary', 0.82, 0.46, 61),
  W([-130, 872, 260, 828, 560, 906, 860, 884, 1340, 830, 1720, 878], 'secondary', 0.68, 0.34, 41),
];
