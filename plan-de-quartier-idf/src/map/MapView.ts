import type { Feature, FeatureCollection, Position } from 'geojson';
import {
  type FilterSpecification,
  type GeoJSONSource,
  Map as MapLibreMap,
  type MapLayerMouseEvent,
  Popup,
  setWorkerUrl,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { around, boundsOf, type Bounds, smoothRing } from '../domain/geo.ts';
import type { Exit, Line, LonLat, Station, StationPlan } from '../domain/types.ts';
import {
  busImageId,
  busSign,
  exitSign,
  PIXEL_RATIO,
  PLATE,
  poiSign,
  signSize,
  stationSign,
  walkSign,
} from './images.ts';
import { type Placement, placeSign, type Side, SIGN_GAP } from './placement.ts';
import { buildStyle } from './style.ts';
import { FONT } from './theme.ts';

setWorkerUrl(workerUrl);

/** 总览图的初始范围：巴黎和近郊 */
const PARIS: Bounds = [2.2, 48.79, 2.48, 48.93];
const NONE: FilterSpecification = ['==', ['get', 'id'], -1];
const FIT = { padding: { top: 48, bottom: 56, left: 32, right: 32 }, maxZoom: 16.5 };
const SIGN_LAYERS = ['station-signs', 'station-dots', 'station-names'];

const CREDITS = [
  '<a href="https://data.iledefrance-mobilites.fr" target="_blank" rel="noopener">Île-de-France Mobilités</a>',
  '<a href="https://geoservices.ign.fr" target="_blank" rel="noopener">IGN</a>',
];

interface Options {
  container: HTMLElement;
  dataUrl: string;
  onStation: (id: number) => void;
}

const point = (at: LonLat, properties: Feature['properties'] = {}): Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates: at },
});
const collection = (features: Feature[]): FeatureCollection => ({
  type: 'FeatureCollection',
  features,
});

export class MapView {
  readonly #map: MapLibreMap;
  /** 样式和字体都就绪后才能操作图层、画站牌 */
  readonly #ready: Promise<void>;
  #stations = new Map<number, Station>();
  #lines = new Map<string, Line>();
  #home: Bounds = PARIS;
  #popup: Popup | undefined;
  #settled = false;
  #current: { station: Station; exits: readonly Exit[] } | undefined;
  #sign = '';

  constructor({ container, dataUrl, onStation }: Options) {
    const map = new MapLibreMap({
      container,
      style: buildStyle(dataUrl),
      bounds: PARIS,
      minZoom: 7,
      maxZoom: 19,
      maxBounds: [0.3, 47.2, 4.7, 50.2],
      // 和墙上的海报一样，永远正北朝上
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      attributionControl: { compact: true, customAttribution: CREDITS },
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    this.#map = map;

    const fonts = Promise.all([
      document.fonts.load(`700 14px ${FONT}`, 'Éœ'),
      document.fonts.load(`500 14px ${FONT}`, 'min'),
    ]).catch(() => undefined); // 字体加载失败就用系统字体画

    map.setMissingStyleImageResolver(async (id) => {
      await fonts;
      this.#drawImage(id);
    });
    this.#ready = Promise.all([
      new Promise<void>((resolve) => map.once('style.load', () => resolve())),
      fonts,
    ]).then(() => undefined);

    map.on('zoomend', () => this.#placeCurrentSign());
    // 小屏幕上来源说明会挡住地图：显示几秒后收成 ⓘ 按钮，点开仍可查看
    if (container.clientWidth < 600) {
      setTimeout(() => {
        const credits = container.querySelector('.maplibregl-ctrl-attrib');
        credits?.classList.remove('maplibregl-compact-show');
        credits?.removeAttribute('open');
      }, 6000);
    }

    for (const layer of SIGN_LAYERS) {
      map.on('click', layer, (e: MapLayerMouseEvent) => {
        const id: unknown = e.features?.[0]?.properties.id;
        if (typeof id === 'number') onStation(id);
      });
    }
    map.on('click', 'bus-dots', (e) => this.#showStop(e));
    map.on('click', 'bus-signs', (e) => this.#showStop(e));
    for (const layer of [...SIGN_LAYERS, 'bus-dots', 'bus-signs']) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }
  }

  #drawImage(id: string): void {
    const map = this.#map;
    if (map.hasImage(id)) return;
    if (id === 'plate') {
      map.addImage(id, PLATE.image(), PLATE.options());
      return;
    }
    const [kind, value = '', side, tip] = id.split('|');
    const station = kind === 'station' || kind === 'current' ? this.#stations.get(+value) : null;
    const image = station
      ? stationSign(
          station,
          this.#linesOf(station),
          kind === 'current',
          side as Side | undefined,
          tip ? +tip : undefined,
        )
      : kind === 'bus'
        ? busSign(id)
        : kind === 'exit'
          ? exitSign(value)
          : kind === 'walk'
            ? walkSign(value)
            : kind === 'poi'
              ? poiSign(value)
              : undefined;
    if (image) map.addImage(id, image, { pixelRatio: PIXEL_RATIO });
  }

  #linesOf(station: Station): Line[] {
    return station.lines.flatMap((id) => this.#lines.get(id) ?? []);
  }

  #set(source: string, features: Feature[]): void {
    this.#map.getSource<GeoJSONSource>(source)?.setData(collection(features));
  }

  async setNetwork(stations: readonly Station[], lines: readonly Line[]): Promise<void> {
    this.#stations = new Map(stations.map((s) => [s.id, s]));
    this.#lines = new Map(lines.map((l) => [l.id, l]));
    await this.#ready;
    this.#set(
      'stations',
      stations.map((s) =>
        point(s.at, { id: s.id, name: s.name, lineCount: s.lines.length, lines: s.lines }),
      ),
    );
  }

  /** 总览图；给出线路时只突出这条线 */
  async showOverview(line?: Line): Promise<void> {
    await this.#ready;
    this.#clearStation();
    const map = this.#map;
    const onLine: FilterSpecification = line
      ? (['in', line.id, ['get', 'lines']] as FilterSpecification)
      : ['has', 'id'];
    for (const layer of SIGN_LAYERS) map.setFilter(layer, onLine);
    map.setFilter('rail-lines', line ? ['==', ['get', 'line'], line.id] : null);
    const served = line
      ? [...this.#stations.values()].filter((s) => s.lines.includes(line.id)).map((s) => s.at)
      : [];
    this.#home = served.length > 0 ? boundsOf(served) : PARIS;
    this.recenter();
  }

  /** 先放大到车站；街区图数据到了再调用 showPlan */
  async showStation(station: Station): Promise<void> {
    await this.#ready;
    this.#clearStation();
    const map = this.#map;
    for (const layer of SIGN_LAYERS) map.setFilter(layer, ['!=', ['get', 'id'], station.id]);
    map.setFilter('rail-lines', null);
    this.#current = { station, exits: [] };
    this.#setSign({ side: 'top', gap: SIGN_GAP });
    map.setFilter('current-sign', ['==', ['get', 'id'], station.id]);
    this.#home = around(station.at, 330);
    this.recenter();
  }

  async showPlan(plan: StationPlan, walkLabel: (minutes: number) => string): Promise<void> {
    await this.#ready;
    if (this.#current?.station.id === plan.id) {
      this.#current.exits = plan.exits;
      // 此时地图可能还在移动，用移动结束后的缩放级别计算
      this.#placeCurrentSign(this.#map.cameraForBounds(this.#home, FIT)?.zoom);
    }
    this.#set(
      'exits',
      plan.exits.map((e, order) =>
        point(e.at, { order, n: e.n ? String(e.n) : '', ...(e.name && { name: e.name }) }),
      ),
    );
    this.#set(
      'bus',
      plan.bus.map((stop, order) =>
        point(stop.at, {
          order,
          name: stop.name,
          image: busImageId(stop.lines.flatMap((id) => plan.busLines[id] ?? [])),
        }),
      ),
    );
    const zones = ([5, 10] as const).map((min) => ({
      min,
      rings: (plan[`walk${min}`] ?? []).map((ring) => smoothRing(ring)),
    }));
    this.#set(
      'walk',
      zones.map(({ min, rings }) => ({
        type: 'Feature',
        properties: { min },
        geometry: { type: 'MultiLineString', coordinates: rings as Position[][] },
      })),
    );
    // 和海报一样，在圈的最北和最南各放一个标签
    this.#set(
      'walkTags',
      zones.flatMap(({ min, rings }) => {
        const byLat = rings.flat().sort((a, b) => a[1] - b[1]);
        const image = `walk|${walkLabel(min)}`;
        return byLat.length > 0 ? [byLat[0]!, byLat.at(-1)!].map((at) => point(at, { image })) : [];
      }),
    );
  }

  /** 按当前缩放级别给站牌找一个不挡出口的位置；缩放后出口间距变了，要重新找 */
  #placeCurrentSign(zoom = this.#map.getZoom()): void {
    if (!this.#current) return;
    const { station, exits } = this.#current;
    const [lon, lat] = station.at;
    const perDegree = (512 * 2 ** zoom) / 360; // 每一度经度的像素数
    const points = exits.map(({ at }) => ({
      x: (at[0] - lon) * perDegree,
      y: ((lat - at[1]) * perDegree) / Math.cos((lat * Math.PI) / 180),
    }));
    this.#setSign(placeSign(points, signSize(station, this.#linesOf(station))));
  }

  #setSign({ side, gap }: Placement): void {
    const margin = 8; // 尖角和车站圆点之间留空
    const offsets: Record<Side, [number, number]> = {
      top: [0, -margin],
      bottom: [0, margin],
      left: [-margin, 0],
      right: [margin, 0],
    };
    // anchor 是图片贴着车站的那条边，所以和站牌所在的方向相反
    const anchors = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
    const image = `|${side}|${gap - margin}`;
    if (image === this.#sign) return;
    this.#sign = image;
    const map = this.#map;
    map.setLayoutProperty('current-sign', 'icon-image', [
      'concat',
      'current|',
      ['get', 'id'],
      image,
    ]);
    map.setLayoutProperty('current-sign', 'icon-anchor', anchors[side]);
    map.setLayoutProperty('current-sign', 'icon-offset', offsets[side]);
  }

  #clearStation(): void {
    this.#current = undefined;
    this.#popup?.remove();
    this.#map.setFilter('current-sign', NONE);
    for (const source of ['exits', 'bus', 'walk', 'walkTags', 'focus']) this.#set(source, []);
  }

  recenter(): void {
    // 第一次直接就位，之后才用动画
    const animate = this.#settled && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.#settled = true;
    this.#map.resize();
    this.#map.fitBounds(this.#home, {
      ...FIT,
      animate,
      duration: 900,
    });
  }

  async focusOn(at: LonLat | undefined): Promise<void> {
    await this.#ready;
    this.#set('focus', at ? [point(at)] : []);
    if (at) this.#map.easeTo({ center: at, zoom: Math.max(this.#map.getZoom(), 17) });
  }

  async setPosition(at: LonLat | undefined): Promise<void> {
    await this.#ready;
    this.#set('me', at ? [point(at)] : []);
  }

  zoom(delta: number): void {
    this.#map.easeTo({ zoom: this.#map.getZoom() + delta, duration: 200 });
  }

  resize(): void {
    this.#map.resize();
  }

  #showStop(e: MapLayerMouseEvent): void {
    const feature = e.features?.[0];
    if (feature?.geometry.type !== 'Point') return;
    const content = document.createElement('p');
    content.textContent = String(feature.properties.name);
    this.#popup?.remove();
    this.#popup = new Popup({ closeButton: false, offset: 10, maxWidth: '220px' })
      .setLngLat(feature.geometry.coordinates as LonLat)
      .setDOMContent(content)
      .addTo(this.#map);
  }

  remove(): void {
    this.#map.remove();
  }
}
