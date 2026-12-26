import { around, tilesIn } from '../domain/geo.ts';
import type { LonLat } from '../domain/types.ts';

export const TILEJSON = 'https://tiles.openfreemap.org/planet';
/** 离线保存车站周围多大范围的底图（米） */
const RADIUS = 700;

/**
 * 把一个车站的街区图存进缓存：重新请求一遍数据和底图瓦片，service worker 会存下来。
 * 地图刚加载过的瓦片都在浏览器的 HTTP 缓存里，所以几乎不多花流量。
 * 返回 true 表示全部存好，断网也能打开。
 */
export async function keepOffline(at: LonLat, planUrl: string): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !(await controlled())) return false;
  try {
    const res = await fetch(TILEJSON);
    const template = ((await res.json()) as { tiles: string[] }).tiles[0]!;
    const area = around(at, RADIUS);
    const tiles = [12, 13, 14].flatMap((z) => tilesIn(area, z));
    const urls = tiles.map(([z, x, y]) =>
      template.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`),
    );
    const responses = await Promise.all([planUrl, ...urls].map((url) => fetch(url)));
    return responses.every((r) => r.ok);
  } catch {
    return false;
  }
}

/** 首次访问时 service worker 还在安装，等它接管页面（开发模式下没有，超时放弃） */
function controlled(): Promise<boolean> {
  if (navigator.serviceWorker.controller) return Promise.resolve(true);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 20_000);
    navigator.serviceWorker.addEventListener(
      'controllerchange',
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      { once: true },
    );
  });
}
