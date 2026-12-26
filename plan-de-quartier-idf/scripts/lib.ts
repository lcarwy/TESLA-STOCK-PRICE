import polygonClipping from 'polygon-clipping';
import type { LonLat, Mode } from '../src/domain/types.ts';

/** 去掉零宽字符和多余空格 */
export function clean(text: string | null | undefined): string {
  return (text ?? '')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function round(value: number, digits = 5): number {
  return Number(value.toFixed(digits));
}

export function centroid(points: LonLat[]): LonLat {
  const sum = points.reduce<LonLat>((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
  return [round(sum[0] / points.length), round(sum[1] / points.length)];
}

/** Douglas-Peucker 抽稀，容差单位为米 */
export function simplify(points: LonLat[], tolerance: number): LonLat[] {
  if (points.length <= 2) return points;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let worst = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(points[i]!, first, last);
    if (d > worst) {
      worst = d;
      index = i;
    }
  }
  if (worst <= tolerance) return [first, last];
  return [
    ...simplify(points.slice(0, index + 1), tolerance).slice(0, -1),
    ...simplify(points.slice(index), tolerance),
  ];
}

function segmentDistance(p: LonLat, a: LonLat, b: LonLat): number {
  const kx = 111_320 * Math.cos((a[1] * Math.PI) / 180);
  const ky = 110_574;
  const bx = (b[0] - a[0]) * kx;
  const by = (b[1] - a[1]) * ky;
  const px = (p[0] - a[0]) * kx;
  const py = (p[1] - a[1]) * ky;
  const len = bx * bx + by * by;
  const t = len === 0 ? 0 : Math.min(1, Math.max(0, (px * bx + py * by) / len));
  return Math.hypot(px - t * bx, py - t * by);
}

const MODE_ORDER: Mode[] = ['METRO', 'RER', 'TRAIN', 'TRAMWAY', 'CABLE', 'VAL'];

/** 地铁 → RER → 火车 → 电车；同类按编号自然排序（3 < 3bis < 10） */
export function compareLines(
  a: { mode: Mode; label: string },
  b: { mode: Mode; label: string },
): number {
  return (
    MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode) ||
    a.label.localeCompare(b.label, 'fr', { numeric: true })
  );
}

const LABELS: Record<string, string> = {
  '3B': '3bis',
  '7B': '7bis',
  FUN: 'Funiculaire',
  ORLYVAL: 'Orlyval',
  'CDG VAL': 'CDGVAL',
};

export function lineLabel(shortName: string): string {
  return LABELS[shortName] ?? shortName;
}

/** 出现次数最多的写法作为站名，其余作为搜索别名 */
export function pickName(names: string[], groupName: string): { name: string; aliases: string[] } {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const name = [...counts].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0]![0];
  const aliases = [...counts.keys(), groupName].filter((n) => n !== name && n !== 'NC' && n !== '');
  return { name, aliases: [...new Set(aliases)] };
}

/** 数据源对没有名字的出口统一写 "Entrée / Sortie" 之类，显示出来没有意义 */
export function exitName(raw: string | null): string | undefined {
  const name = clean(raw);
  return /^(entr[ée]e|sortie|acc[èe]s|entr[ée]e\s*\/\s*sortie)?$/i.test(name) ? undefined : name;
}

/** 合并几个范围，只保留外轮廓（中间的空洞对步行圈没有意义） */
export function unionRings(rings: LonLat[][]): LonLat[][] {
  if (rings.length <= 1) return rings;
  const [first, ...rest] = rings.map((ring) => [ring]);
  return polygonClipping
    .union(first!, ...rest)
    .map((polygon) => polygon[0]!.map(([x, y]): LonLat => [round(x), round(y)]));
}
