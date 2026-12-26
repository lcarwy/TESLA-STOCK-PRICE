// 从 IDFM 开放数据平台和 IGN 生成网站数据：
//   public/data/stations.json     全部车站 + 线路（搜索、总览图）
//   public/data/rail.json         轨道线路走向（总览图）
//   public/data/plans/<id>.json   每站的出口、公交站、步行范围
//   data/walk.json                IGN 步行范围的缓存，车站没有移动就不重新请求
//
// 运行：npm run data
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  BusStop,
  Exit,
  Line,
  LonLat,
  Mode,
  Station,
  StationIndex,
  StationPlan,
} from '../src/domain/types.ts';
import { distance, isInside } from '../src/domain/geo.ts';
import {
  centroid,
  clean,
  compareLines,
  exitName,
  lineLabel,
  pickName,
  round,
  simplify,
  unionRings,
} from './lib.ts';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'public/data');
const PLANS = join(OUT, 'plans');
const WALK_CACHE = join(ROOT, 'data/walk.json');
const IDFM = 'https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets';
const IGN = 'https://data.geopf.fr/navigation/isochrone';

/** 街区图上显示多远以内的公交站（米） */
const BUS_RADIUS = 650;
/** 车站移动超过这个距离才重新计算步行范围（米） */
const MOVED = 25;

interface RawStation {
  geo_point_2d: { lon: number; lat: number };
  nom_gares: string;
  id_ref_zdc: number;
  nom_zdc: string;
  id_ref_zda: number;
  idrefligc: string;
  mode: Mode;
}
interface RawLine {
  id_line: string;
  shortname_line: string;
  transportmode: string;
  transportsubmode: string | null;
  type: string | null;
  colourweb_hexa: string | null;
  textcolourweb_hexa: string | null;
}
interface RawAccess {
  accid: string;
  accname: string | null;
  accshortname: number | string | null;
  accisentry: string;
  accisexit: string;
  accgeopoint: { lon: number; lat: number } | null;
}
interface RawStop {
  id: string;
  stop_id: string;
  stop_name: string;
  stop_lon: string;
  stop_lat: string;
}
interface RawTrace {
  geo_shape: { geometry: { type: string; coordinates: unknown } };
  idrefligc: string;
}
interface Walk {
  /** 计算时车站的位置 */
  at: LonLat;
  /** 另外从哪些出口计算过 */
  from?: LonLat[];
  walk5?: LonLat[][];
  walk10?: LonLat[][];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} ${url}`);
    this.status = status;
  }
}

async function getJson<T>(url: string, attempts = 6): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new HttpError(res.status, url);
      return (await res.json()) as T;
    } catch (error) {
      // 4xx（限流除外）重试也没用
      const fatal = error instanceof HttpError && error.status < 500 && error.status !== 429;
      if (fatal || i >= attempts) throw error;
      // 被限流时等一秒就够；其他错误（断线、5xx）等待时间逐次加倍
      const limited = error instanceof HttpError && error.status === 429;
      if (!limited) console.warn(`Nouvel essai (${i}) : ${String(error)}`);
      await sleep(limited ? 1000 : 500 * 2 ** i);
    }
  }
}

function dataset<T>(name: string, fields?: string): Promise<T[]> {
  const select = fields ? `?select=${encodeURIComponent(fields)}` : '';
  return getJson<T[]>(`${IDFM}/${name}/exports/json${select}`);
}

async function readJson<T>(path: string): Promise<T | undefined> {
  return existsSync(path) ? (JSON.parse(await readFile(path, 'utf8')) as T) : undefined;
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

/** 数据源偶尔会返回残缺数据：比上次明显变少时中止，保留线上的旧数据 */
function guard(what: string, now: number, before: number | undefined, minimum: number): void {
  console.log(`${what}: ${now}${before === undefined ? '' : ` (avant : ${before})`}`);
  if (now < minimum || (before !== undefined && now < before * 0.9)) {
    throw new Error(`${what} : chute anormale (${before ?? '—'} → ${now}), données conservées`);
  }
}

/** IGN 限流（官方上限每秒 5 次）：所有请求排队，匀速发出 */
const IGN_INTERVAL = 350;
let nextSlot = 0;
async function ignSlot(): Promise<void> {
  const now = Date.now();
  nextSlot = Math.max(now, nextSlot + IGN_INTERVAL);
  await sleep(nextSlot - now);
}

async function isochrone(at: LonLat, seconds: number): Promise<LonLat[] | undefined> {
  const query = new URLSearchParams({
    resource: 'bdtopo-valhalla',
    point: at.join(','),
    costType: 'time',
    costValue: String(seconds),
    timeUnit: 'second',
    profile: 'pedestrian',
    direction: 'departure',
    geometryFormat: 'geojson',
  });
  await ignSlot();
  try {
    const res = await getJson<{ geometry: { type: string; coordinates: LonLat[][] } }>(
      `${IGN}?${query}`,
      12,
    );
    const ring = res.geometry.type === 'Polygon' ? res.geometry.coordinates[0] : undefined;
    return ring && ring.length >= 4 ? ring.map(([x, y]) => [round(x), round(y)]) : undefined;
  } catch (error) {
    if (error instanceof HttpError && error.status < 500) return undefined; // 超出 IGN 覆盖范围
    throw error;
  }
}

/**
 * 步行范围从车站中心算起。但中心点可能被 IGN 吸附到铁轨另一侧的路上，主出口反而落在圈外；
 * 遇到圈外的出口，就从那个出口再算一次，合并进来。
 */
async function updateWalks(
  stations: Station[],
  exitsOf: (id: number) => Exit[],
): Promise<Record<string, Walk>> {
  const cache = (await readJson<Record<string, Walk>>(WALK_CACHE)) ?? {};
  const known = (s: Station): Walk | undefined => {
    const walk = cache[s.id];
    return walk && distance(walk.at, s.at) <= MOVED ? walk : undefined;
  };
  const missingExit = (s: Station, walk: Walk): LonLat | undefined =>
    exitsOf(s.id).find(
      ({ at }) =>
        !isInside(at, walk.walk5 ?? []) && !walk.from?.some((o) => distance(o, at) <= MOVED),
    )?.at;
  const extend = async (walk: Walk, origin: LonLat): Promise<void> => {
    const [w5, w10] = await Promise.all([isochrone(origin, 300), isochrone(origin, 600)]);
    if (w5) walk.walk5 = unionRings([...(walk.walk5 ?? []), w5]);
    if (w10) walk.walk10 = unionRings([...(walk.walk10 ?? []), w10]);
  };

  const todo = stations.filter((s) => {
    const walk = known(s);
    return !walk || missingExit(s, walk);
  });
  console.log(`Isochrones à calculer : ${todo.length} stations`);
  const save = () => writeFile(WALK_CACHE, toLines(cache));
  let done = 0;
  const worker = async () => {
    for (let s = todo.pop(); s; s = todo.pop()) {
      let walk = known(s);
      if (!walk) {
        walk = { at: s.at };
        await extend(walk, s.at);
      }
      for (let at = missingExit(s, walk); at; at = missingExit(s, walk)) {
        await extend(walk, at);
        (walk.from ??= []).push(at);
      }
      cache[s.id] = walk;
      if (++done % 50 === 0) {
        console.log(`  ${done}`);
        await save(); // 中断后可以接着算
      }
    }
  };
  await Promise.all([worker(), worker()]);
  const ids = new Set(stations.map((s) => String(s.id)));
  for (const id of Object.keys(cache)) if (!ids.has(id)) delete cache[id];
  await save();
  return cache;
}

/** 每个车站一行，git diff 才看得清 */
function toLines(record: Record<string, unknown>): string {
  const rows = Object.entries(record).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`);
  return `{\n${rows.join(',\n')}\n}\n`;
}

async function main(): Promise<void> {
  const [rawStations, rawLines, rawAccess, accessLinks, zones, rawStops, rawTraces] =
    await Promise.all([
      dataset<RawStation>('emplacement-des-gares-idf'),
      dataset<RawLine>('referentiel-des-lignes'),
      dataset<RawAccess>('acces'),
      dataset<{ zdaid: string; accid: string }>('relations-acces'),
      dataset<{ zdaid: string; zdatown: string }>('zones-d-arrets', 'zdaid,zdatown'),
      dataset<RawStop>('arrets-lignes', 'id,stop_id,stop_name,stop_lon,stop_lat'),
      dataset<RawTrace>('traces-du-reseau-ferre-idf', 'geo_shape,idrefligc'),
    ]);

  const lineById = new Map(rawLines.map((l) => [l.id_line, l]));
  const townByZone = new Map(zones.map((z) => [z.zdaid, clean(z.zdatown)]));

  // —— 线路 ——
  const lines: Line[] = [...groupBy(rawStations, (s) => s.idrefligc)].map(([id, group]) => {
    const raw = lineById.get(id);
    return {
      id,
      mode: group[0]!.mode,
      label: lineLabel(clean(raw?.shortname_line) || id),
      color: raw?.colourweb_hexa ?? '6b6b6b',
      text: raw?.textcolourweb_hexa ?? 'ffffff',
    };
  });
  lines.sort(compareLines);
  const lineOrder = new Map(lines.map((l, i) => [l.id, i]));

  // —— 车站（按换乘区 ZDC 合并各线路）——
  const groups = groupBy(rawStations, (s) => s.id_ref_zdc);
  const stations: Station[] = [...groups].map(([id, group]) => {
    const { name, aliases } = pickName(
      group.map((s) => clean(s.nom_gares)),
      clean(group[0]!.nom_zdc),
    );
    return {
      id,
      name,
      ...(aliases.length > 0 && { aliases }),
      town: townByZone.get(String(group[0]!.id_ref_zda)) ?? '',
      at: centroid(group.map((s) => [s.geo_point_2d.lon, s.geo_point_2d.lat])),
      lines: [...new Set(group.map((s) => s.idrefligc))].sort(
        (a, b) => lineOrder.get(a)! - lineOrder.get(b)!,
      ),
    };
  });
  stations.sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id - b.id);

  // —— 出口 ——
  const accessById = new Map(rawAccess.map((a) => [a.accid, a]));
  const accessByZone = groupBy(accessLinks, (l) => String(l.zdaid));
  const exitsOf = (id: number): Exit[] => {
    const ids = new Set(
      groups
        .get(id)!
        .flatMap((s) => accessByZone.get(String(s.id_ref_zda)) ?? [])
        .map((l) => l.accid),
    );
    const exits: Exit[] = [];
    for (const accid of ids) {
      const a = accessById.get(accid);
      if (!a?.accgeopoint) continue;
      const n = Number(a.accshortname);
      const name = exitName(a.accname);
      const entry = a.accisentry === 'true';
      const exit = a.accisexit === 'true';
      exits.push({
        ...(n > 0 && { n }),
        ...(name && { name }),
        at: [round(a.accgeopoint.lon), round(a.accgeopoint.lat)],
        ...(entry !== exit && { only: entry ? ('in' as const) : ('out' as const) }),
      });
    }
    return exits.sort(
      (a, b) => (a.n ?? 999) - (b.n ?? 999) || (a.name ?? '~').localeCompare(b.name ?? '~', 'fr'),
    );
  };

  // —— 公交站（不含预约公交、施工替代线路）——
  const busStops = [
    ...groupBy(
      rawStops.filter((s) => {
        const line = lineById.get(s.id.replace('IDFM:', ''));
        return (
          line?.transportmode === 'bus' &&
          line.transportsubmode !== 'demandAndResponseBus' &&
          line.type !== 'REPLACEMENT_LINE_TYPE'
        );
      }),
      (s) => s.stop_id,
    ).values(),
  ].map((rows) => ({
    name: clean(rows[0]!.stop_name),
    at: [round(Number(rows[0]!.stop_lon)), round(Number(rows[0]!.stop_lat))] as LonLat,
    lines: [...new Set(rows.map((r) => r.id.replace('IDFM:', '')))],
  }));
  // 0.01° 的网格索引，避免每站扫描全部公交站
  const cell = (at: LonLat, dx = 0, dy = 0) =>
    `${Math.floor(at[0] * 100) + dx},${Math.floor(at[1] * 100) + dy}`;
  const stopGrid = groupBy(busStops, (s) => cell(s.at));
  const busLabel = (id: string) => clean(lineById.get(id)?.shortname_line);
  const busOf = (at: LonLat): Pick<StationPlan, 'bus' | 'busLines'> => {
    const near = [-1, 0, 1]
      .flatMap((dx) => [-1, 0, 1].flatMap((dy) => stopGrid.get(cell(at, dx, dy)) ?? []))
      .map((s) => ({ s, d: distance(s.at, at) }))
      .filter(({ d }) => d <= BUS_RADIUS)
      .sort((a, b) => a.d - b.d);
    const busLines: StationPlan['busLines'] = {};
    const bus: BusStop[] = near.map(({ s }) => ({
      ...s,
      lines: s.lines.toSorted(
        (a, b) =>
          // 夜班车（N…）排在后面
          Number(/^N\d/.test(busLabel(a))) - Number(/^N\d/.test(busLabel(b))) ||
          busLabel(a).localeCompare(busLabel(b), 'fr', { numeric: true }),
      ),
    }));
    for (const id of new Set(bus.flatMap((s) => s.lines))) {
      const raw = lineById.get(id)!;
      busLines[id] = {
        label: busLabel(id),
        color: raw.colourweb_hexa ?? '6b6b6b',
        text: raw.textcolourweb_hexa ?? 'ffffff',
      };
    }
    return { bus, busLines };
  };

  // —— 与上次的数据比较，异常就中止 ——
  const previous = await readJson<StationIndex & { counts?: Record<string, number> }>(
    join(OUT, 'stations.json'),
  );
  const counts = {
    stations: stations.length,
    exits: stations.reduce((n, s) => n + exitsOf(s.id).length, 0),
    busStops: busStops.length,
  };
  guard('Gares et stations', counts.stations, previous?.counts?.stations, 900);
  guard('Accès', counts.exits, previous?.counts?.exits, 2000);
  guard('Arrêts de bus', counts.busStops, previous?.counts?.busStops, 20_000);

  const walks = await updateWalks(stations, exitsOf);

  // —— 写文件 ——
  await mkdir(PLANS, { recursive: true });
  const keep = new Set(stations.map((s) => `${s.id}.json`));
  for (const file of await readdir(PLANS)) if (!keep.has(file)) await rm(join(PLANS, file));
  await Promise.all(
    stations.map((s) => {
      const walk = walks[s.id];
      const plan: StationPlan = {
        id: s.id,
        exits: exitsOf(s.id),
        ...busOf(s.at),
        ...(walk?.walk5 && { walk5: walk.walk5 }),
        ...(walk?.walk10 && { walk10: walk.walk10 }),
      };
      return writeFile(join(PLANS, `${s.id}.json`), JSON.stringify(plan));
    }),
  );

  const rail = {
    type: 'FeatureCollection',
    features: [...groupBy(rawTraces, (t) => t.idrefligc)]
      .filter(([id]) => lineOrder.has(id))
      .map(([id, traces]) => ({
        type: 'Feature',
        properties: { line: id, color: `#${lines[lineOrder.get(id)!]!.color}` },
        geometry: {
          type: 'MultiLineString',
          coordinates: traces
            .flatMap(({ geo_shape: { geometry: g } }) =>
              g.type === 'LineString' ? [g.coordinates as LonLat[]] : (g.coordinates as LonLat[][]),
            )
            .map((path) => simplify(path, 12).map(([x, y]) => [round(x), round(y)])),
        },
      })),
  };
  await writeFile(join(OUT, 'rail.json'), JSON.stringify(rail));

  // 内容没变就保留旧日期，避免每周产生一个只改日期的提交
  const body = { counts, lines, stations };
  const { updated: oldDate, ...oldBody } = previous ?? { updated: undefined };
  const same = JSON.stringify(oldBody) === JSON.stringify(body);
  const updated = same && oldDate ? oldDate : new Date().toISOString().slice(0, 10);
  await writeFile(join(OUT, 'stations.json'), JSON.stringify({ updated, ...body }));
  console.log(`Terminé (${updated}).`);
}

await main();
