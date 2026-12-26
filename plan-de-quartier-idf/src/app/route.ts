import { slugify } from '../domain/text.ts';
import type { Station } from '../domain/types.ts';

export type Route =
  { page: 'home' } | { page: 'line'; id: string } | { page: 'station'; id: number };

/** 网址只认最后的编号，前面的站名给人看；站名改了旧链接仍然有效 */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#?\/?/, '');
  const line = /^ligne\/(C\d+)$/.exec(path);
  if (line) return { page: 'line', id: line[1]! };
  const station = /(?:^|-)(\d+)$/.exec(path);
  if (station) return { page: 'station', id: Number(station[1]) };
  return { page: 'home' };
}

export const stationHref = (station: Pick<Station, 'id' | 'name'>) =>
  `#/${slugify(station.name)}-${station.id}`;
export const lineHref = (id: string) => `#/ligne/${id}`;
export const HOME = '#/';
