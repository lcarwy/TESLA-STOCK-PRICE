import { computed, effect, signal } from '@preact/signals';
import { nearest } from '../domain/geo.ts';
import { createSearch } from '../domain/search.ts';
import type { Line, LonLat, Station, StationIndex, StationPlan } from '../domain/types.ts';
import { t } from '../i18n/index.ts';
import { keepOffline } from './offline.ts';
import { parseRoute, stationHref } from './route.ts';
import { safeLocalStorage } from './storage.ts';

const DATA = `${import.meta.env.BASE_URL}data`;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return (await res.json()) as T;
}

// —— 车站索引 ——
export const index = signal<StationIndex | 'loading' | 'error'>('loading');

export async function loadIndex(): Promise<void> {
  index.value = 'loading';
  try {
    index.value = await getJson<StationIndex>(`${DATA}/stations.json`);
  } catch {
    index.value = 'error';
  }
}

const ready = computed(() => (typeof index.value === 'string' ? undefined : index.value));
export const stations = computed<readonly Station[]>(() => ready.value?.stations ?? []);
export const lines = computed<readonly Line[]>(() => ready.value?.lines ?? []);
export const lineById = computed(() => new Map(lines.value.map((l) => [l.id, l])));
export const stationById = computed(() => new Map(stations.value.map((s) => [s.id, s])));
export const search = computed(() => createSearch(lines.value, stations.value));

export const linesOf = (station: Station): Line[] =>
  station.lines.flatMap((id) => lineById.value.get(id) ?? []);

// —— 网址 ——
export const route = signal(parseRoute(location.hash));

export const currentStation = computed(() =>
  route.value.page === 'station' ? stationById.value.get(route.value.id) : undefined,
);
export const currentLine = computed(() =>
  route.value.page === 'line' ? lineById.value.get(route.value.id) : undefined,
);

// —— 当前车站的街区图 ——
export type PlanState =
  | { status: 'none' }
  | { status: 'loading' | 'error'; id: number }
  | { status: 'ready'; id: number; plan: StationPlan };

export const plan = signal<PlanState>({ status: 'none' });
/** 已确认能离线打开的车站 */
export const savedStation = signal<number | undefined>(undefined);

export async function loadPlan(station: Station): Promise<void> {
  const { id } = station;
  const stillHere = () => currentStation.peek()?.id === id;
  plan.value = { status: 'loading', id };
  try {
    const url = `${DATA}/plans/${id}.json`;
    const data = await getJson<StationPlan>(url);
    if (!stillHere()) return;
    plan.value = { status: 'ready', id, plan: data };
    remember(id);
    if ((await keepOffline(station.at, url)) && stillHere()) savedStation.value = id;
  } catch {
    if (stillHere()) plan.value = { status: 'error', id };
  }
}

// —— 最近看过 ——
const RECENT_KEY = 'plan-de-quartier.recent';
const RECENT_MAX = 6;

function readRecent(): number[] {
  try {
    const value: unknown = JSON.parse(safeLocalStorage()?.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

const recentIds = signal(readRecent());
export const recent = computed(() =>
  recentIds.value.flatMap((id) => stationById.value.get(id) ?? []),
);

function remember(id: number): void {
  recentIds.value = [id, ...recentIds.peek().filter((r) => r !== id)].slice(0, RECENT_MAX);
  try {
    safeLocalStorage()?.setItem(RECENT_KEY, JSON.stringify(recentIds.value));
  } catch {
    // 存储已满：只影响"最近看过"
  }
}

// —— 定位（位置只留在浏览器里，不发送到任何服务器）——
export type LocateState =
  { status: 'idle' | 'busy' | 'denied' | 'failed' } | { status: 'found'; at: LonLat };

export const locate = signal<LocateState>({ status: 'idle' });

export const nearby = computed(() =>
  locate.value.status === 'found' ? nearest(stations.value, locate.value.at, { count: 4 }) : [],
);

export function openNearest(): void {
  if (!navigator.geolocation) {
    locate.value = { status: 'failed' };
    return;
  }
  locate.value = { status: 'busy' };
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      locate.value = { status: 'found', at: [coords.longitude, coords.latitude] };
      const closest = nearby.value[0];
      if (closest) location.hash = stationHref(closest.item);
    },
    (error) => {
      locate.value = { status: error.code === error.PERMISSION_DENIED ? 'denied' : 'failed' };
    },
    { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
  );
}

// —— 地图焦点：点列表里的出口或公交站时，地图移过去 ——
export const focus = signal<{ at: LonLat } | undefined>(undefined);

// —— 网络状态 ——
export const online = signal(navigator.onLine);

export function initState(): void {
  window.addEventListener('hashchange', () => {
    route.value = parseRoute(location.hash);
  });
  window.addEventListener('online', () => (online.value = true));
  window.addEventListener('offline', () => (online.value = false));

  effect(() => {
    const station = currentStation.value;
    focus.value = undefined;
    savedStation.value = undefined;
    if (station) void loadPlan(station);
    else plan.value = { status: 'none' };
  });

  effect(() => {
    const line = currentLine.value;
    const name =
      currentStation.value?.name ?? (line && t(`line.${line.mode}`, { label: line.label }));
    document.title = name ? `${name} – ${t('app.name')}` : t('app.title');
  });

  void loadIndex();
}
