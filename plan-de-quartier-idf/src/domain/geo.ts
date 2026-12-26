import type { LonLat } from './types.ts';

/** 两点距离（米）；在几十公里范围内用平面近似足够 */
export function distance(a: LonLat, b: LonLat): number {
  const lat = (((a[1] + b[1]) / 2) * Math.PI) / 180;
  return Math.hypot((a[0] - b[0]) * 111_320 * Math.cos(lat), (a[1] - b[1]) * 110_574);
}

/** 离 from 最近的若干项，按距离排序 */
export function nearest<T extends { at: LonLat }>(
  items: readonly T[],
  from: LonLat,
  { count, within = Infinity }: { count: number; within?: number },
): { item: T; meters: number }[] {
  return items
    .map((item) => ({ item, meters: distance(item.at, from) }))
    .filter(({ meters }) => meters <= within)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, count);
}

export type Bounds = [west: number, south: number, east: number, north: number];

export function boundsOf(points: readonly LonLat[]): Bounds {
  const lon = points.map((p) => p[0]);
  const lat = points.map((p) => p[1]);
  return [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)];
}

/** 以 at 为中心、半径 meters 的外接矩形 */
export function around(at: LonLat, meters: number): Bounds {
  const dy = meters / 110_574;
  const dx = meters / (111_320 * Math.cos((at[1] * Math.PI) / 180));
  return [at[0] - dx, at[1] - dy, at[0] + dx, at[1] + dy];
}

/** 点是否在任意一个闭合环里（射线法） */
export function isInside([x, y]: LonLat, rings: readonly (readonly LonLat[])[]): boolean {
  return rings.some((ring) => {
    let inside = false;
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1]!;
      const [x2, y2] = ring[i]!;
      if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
    }
    return inside;
  });
}

/** 把闭合折线磨圆（Chaikin）：IGN 返回的步行范围只有十来个顶点 */
export function smoothRing(ring: readonly LonLat[], iterations = 3): LonLat[] {
  let points = ring.slice(0, -1); // 去掉重复的终点
  for (let i = 0; i < iterations; i++) {
    points = points.flatMap((p, k): LonLat[] => {
      const q = points[(k + 1) % points.length]!;
      return [
        [p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25],
        [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75],
      ];
    });
  }
  return [...points, points[0]!];
}

/** 覆盖某个范围的瓦片编号 */
export function tilesIn([west, south, east, north]: Bounds, z: number): [number, number, number][] {
  const n = 2 ** z;
  const x = (lon: number) => Math.floor(((lon + 180) / 360) * n);
  const y = (lat: number) =>
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  const tiles: [number, number, number][] = [];
  for (let tx = x(west); tx <= x(east); tx++) {
    for (let ty = y(north); ty <= y(south); ty++) tiles.push([z, tx, ty]);
  }
  return tiles;
}
