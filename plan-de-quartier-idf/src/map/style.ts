import latin400 from '@fontsource/fira-sans/files/fira-sans-latin-400-normal.woff2?url';
import latin600 from '@fontsource/fira-sans/files/fira-sans-latin-600-normal.woff2?url';
import latinExt400 from '@fontsource/fira-sans/files/fira-sans-latin-ext-400-normal.woff2?url';
import latinExt600 from '@fontsource/fira-sans/files/fira-sans-latin-ext-600-normal.woff2?url';
import type {
  ExpressionSpecification,
  FilterSpecification,
  LayerSpecification,
  StyleSpecification,
} from 'maplibre-gl';
import { TILEJSON } from '../app/offline.ts';
import type { PoiIcon } from './images.ts';
import { COLORS } from './theme.ts';

const REGULAR = ['Fira Sans Regular'];
const STRONG = ['Fira Sans SemiBold'];
const absolute = (url: string) => new URL(url, location.href).href;
const LATIN_EXT = ['U+0100-02BA', 'U+1E00-1EFF'];

const EMPTY = { type: 'FeatureCollection' as const, features: [] };

/** 随缩放指数增长，街道宽度才和地面比例一致 */
const scale = (...stops: [zoom: number, value: number][]): ExpressionSpecification =>
  ['interpolate', ['exponential', 2], ['zoom'], ...stops.flat()] as ExpressionSpecification;
const fade = (...stops: [zoom: number, value: number][]): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...stops.flat()] as ExpressionSpecification;

const isClass = (...classes: string[]): FilterSpecification =>
  ['in', ['get', 'class'], ['literal', classes]] as FilterSpecification;
const all = (...filters: FilterSpecification[]) => ['all', ...filters] as FilterSpecification;
const onGround: FilterSpecification = ['!=', ['get', 'brunnel'], 'tunnel'];
const isLine: FilterSpecification = ['==', ['geometry-type'], 'LineString'];

// OpenStreetMap 地点类型 → 图标。和海报一样只标公共设施，不标商店和餐馆。
const POI_BY_SUBCLASS: Record<string, PoiIcon> = {
  school: 'school',
  college: 'college',
  university: 'college',
  library: 'library',
  museum: 'museum',
  arts_centre: 'theatre',
  theatre: 'theatre',
  cinema: 'cinema',
  hospital: 'hospital',
  townhall: 'townHall',
  police: 'police',
  post_office: 'post',
  sports_centre: 'sport',
  stadium: 'sport',
  swimming_pool: 'swimming',
  swimming: 'swimming',
  christian: 'worship',
  muslim: 'worship',
  jewish: 'worship',
  buddhist: 'worship',
  place_of_worship: 'worship',
  toilets: 'toilet',
};
const poiIcon = [
  'match',
  ['get', 'subclass'],
  ...Object.entries(POI_BY_SUBCLASS).flatMap(([subclass, icon]) => [subclass, `poi|${icon}`]),
  '',
] as unknown as ExpressionSpecification;

const ROADS: { id: string; classes: string[]; minzoom: number; width: ExpressionSpecification }[] =
  [
    {
      id: 'path',
      classes: ['path', 'track'],
      minzoom: 15,
      width: scale([15, 0.6], [16, 1.2], [18, 4]),
    },
    { id: 'service', classes: ['service'], minzoom: 14, width: scale([14, 0.8], [18, 11]) },
    {
      id: 'minor',
      classes: ['minor', 'minor_construction', 'busway', 'raceway'],
      minzoom: 12,
      width: scale([12, 0.4], [14, 3], [16, 11], [18, 40]),
    },
    {
      id: 'medium',
      classes: ['tertiary', 'secondary'],
      minzoom: 10,
      width: scale([10, 0.5], [13, 2.4], [14, 4.5], [16, 15], [18, 54]),
    },
    {
      id: 'major',
      classes: ['primary', 'trunk', 'motorway'],
      minzoom: 7,
      width: scale([7, 0.5], [10, 1.2], [13, 3.4], [14, 6], [16, 19], [18, 66]),
    },
  ];

const roadLayers: LayerSpecification[] = ROADS.map(({ id, classes, minzoom, width }) => ({
  id: `road-${id}`,
  type: 'line',
  source: 'base',
  'source-layer': 'transportation',
  minzoom,
  filter: all(isLine, isClass(...classes), onGround),
  layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': COLORS.street, 'line-width': width },
}));

export function buildStyle(dataUrl: string): StyleSpecification {
  return {
    version: 8,
    'font-faces': {
      'Fira Sans Regular': [
        { url: absolute(latinExt400), 'unicode-range': LATIN_EXT },
        { url: absolute(latin400) },
      ],
      'Fira Sans SemiBold': [
        { url: absolute(latinExt600), 'unicode-range': LATIN_EXT },
        { url: absolute(latin600) },
      ],
    },
    sources: {
      base: { type: 'vector', url: TILEJSON },
      rail: {
        type: 'geojson',
        data: `${dataUrl}/rail.json`,
      },
      stations: { type: 'geojson', data: EMPTY },
      walk: { type: 'geojson', data: EMPTY },
      walkTags: { type: 'geojson', data: EMPTY },
      bus: { type: 'geojson', data: EMPTY },
      exits: { type: 'geojson', data: EMPTY },
      focus: { type: 'geojson', data: EMPTY },
      me: { type: 'geojson', data: EMPTY },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': [
            'interpolate',
            ['linear'],
            ['zoom'],
            11,
            COLORS.land,
            14,
            COLORS.block,
          ],
        },
      },
      {
        id: 'public-land',
        type: 'fill',
        source: 'base',
        'source-layer': 'landuse',
        minzoom: 13,
        filter: isClass('school', 'college', 'university', 'hospital', 'library', 'kindergarten'),
        paint: { 'fill-color': COLORS.public },
      },
      {
        id: 'green',
        type: 'fill',
        source: 'base',
        'source-layer': 'landcover',
        filter: isClass('wood', 'grass'),
        paint: { 'fill-color': COLORS.green, 'fill-opacity': fade([8, 0.5], [13, 0.75], [15, 1]) },
      },
      {
        id: 'green-land',
        type: 'fill',
        source: 'base',
        'source-layer': 'landuse',
        filter: isClass('cemetery', 'pitch', 'track', 'stadium', 'playground'),
        paint: { 'fill-color': COLORS.greenDark, 'fill-opacity': 0.8 },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'base',
        'source-layer': 'water',
        filter: onGround,
        paint: { 'fill-color': COLORS.water },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'base',
        'source-layer': 'waterway',
        minzoom: 12,
        filter: onGround,
        paint: { 'line-color': COLORS.water, 'line-width': scale([12, 0.5], [16, 5], [18, 14]) },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'base',
        'source-layer': 'building',
        minzoom: 15,
        paint: { 'fill-color': COLORS.building, 'fill-opacity': fade([15, 0], [16.5, 0.75]) },
      },
      {
        id: 'plaza',
        type: 'fill',
        source: 'base',
        'source-layer': 'transportation',
        minzoom: 13,
        filter: all(['!=', ['geometry-type'], 'LineString'], isClass('path', 'pedestrian')),
        paint: { 'fill-color': COLORS.street },
      },
      {
        id: 'rail-ground',
        type: 'line',
        source: 'base',
        'source-layer': 'transportation',
        minzoom: 12,
        filter: all(isLine, isClass('rail', 'transit'), onGround),
        paint: { 'line-color': COLORS.rail, 'line-width': fade([12, 0.4], [16, 1.6]) },
      },
      ...roadLayers,
      {
        id: 'pedestrian',
        type: 'line',
        source: 'base',
        'source-layer': 'transportation',
        minzoom: 14,
        filter: all(isLine, ['==', ['get', 'subclass'], 'pedestrian'], onGround),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': COLORS.street, 'line-width': scale([14, 2], [16, 8], [18, 28]) },
      },
      {
        id: 'rail-lines',
        type: 'line',
        source: 'rail',
        maxzoom: 14.5,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': fade([8, 1.2], [12, 3], [14, 4]),
          'line-opacity': fade([13, 0.9], [14.5, 0]),
        },
      },
      {
        id: 'walk-10',
        type: 'line',
        source: 'walk',
        filter: ['==', ['get', 'min'], 10],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': COLORS.walk,
          'line-opacity': 0.4,
          'line-width': fade([13, 2], [16, 5]),
        },
      },
      {
        id: 'walk-5',
        type: 'line',
        source: 'walk',
        filter: ['==', ['get', 'min'], 5],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': COLORS.walk,
          'line-opacity': 0.5,
          'line-width': fade([13, 3], [16, 11]),
        },
      },
      {
        id: 'parks',
        type: 'symbol',
        source: 'base',
        'source-layer': 'poi',
        minzoom: 14.5,
        filter: ['in', ['get', 'subclass'], ['literal', ['park', 'garden', 'cemetery']]],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': REGULAR,
          'text-size': 11,
          'text-max-width': 7,
          'text-padding': 8,
        },
        paint: {
          'text-color': COLORS.greenText,
          'text-halo-color': COLORS.green,
          'text-halo-width': 1.2,
        },
      },
      {
        id: 'pois',
        type: 'symbol',
        source: 'base',
        'source-layer': 'poi',
        minzoom: 15,
        filter: [
          'all',
          ['in', ['get', 'subclass'], ['literal', Object.keys(POI_BY_SUBCLASS)]],
          ['any', ['has', 'name'], ['==', ['get', 'subclass'], 'toilets']],
        ],
        layout: {
          'icon-image': poiIcon,
          'text-field': ['case', ['==', ['get', 'subclass'], 'toilets'], '', ['get', 'name']],
          'text-font': REGULAR,
          'text-size': 10.5,
          'text-anchor': 'top',
          'text-offset': [0, 0.95],
          'text-max-width': 8,
          'text-optional': true,
          'symbol-sort-key': ['get', 'rank'],
          'text-padding': 4,
        },
        paint: {
          'text-color': COLORS.text,
          'text-halo-color': COLORS.block,
          'text-halo-width': 1.2,
        },
      },
      {
        id: 'street-names',
        type: 'symbol',
        source: 'base',
        'source-layer': 'transportation_name',
        minzoom: 14.2,
        filter: [
          '!',
          [
            'in',
            ['get', 'subclass'],
            ['literal', ['corridor', 'platform', 'footway', 'steps', 'path', 'cycleway']],
          ],
        ],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 260,
          'text-field': ['get', 'name'],
          'text-font': REGULAR,
          'text-size': fade([14, 10], [16, 12], [18, 16]),
          'text-max-angle': 35,
          'text-padding': 3,
        },
        paint: {
          'text-color': COLORS.text,
          'text-halo-color': COLORS.street,
          'text-halo-width': 1.4,
        },
      },
      {
        id: 'house-numbers',
        type: 'symbol',
        source: 'base',
        'source-layer': 'housenumber',
        minzoom: 17,
        layout: {
          'text-field': ['get', 'housenumber'],
          'text-font': REGULAR,
          'text-size': 10,
          'text-padding': 3,
        },
        paint: { 'text-color': COLORS.textSoft },
      },
      {
        id: 'water-names',
        type: 'symbol',
        source: 'base',
        'source-layer': 'waterway',
        minzoom: 13,
        filter: onGround,
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 400,
          'text-field': ['get', 'name'],
          'text-font': REGULAR,
          'text-size': 12.5,
          'text-letter-spacing': 0.08,
        },
        paint: {
          'text-color': COLORS.waterText,
          'text-halo-color': COLORS.water,
          'text-halo-width': 1,
        },
      },
      {
        id: 'bus-dots',
        type: 'circle',
        source: 'bus',
        minzoom: 14,
        paint: {
          'circle-radius': fade([14, 2], [17, 4.5]),
          'circle-color': '#fff',
          'circle-stroke-color': COLORS.text,
          'circle-stroke-width': 1.5,
        },
      },
      {
        id: 'bus-signs',
        type: 'symbol',
        source: 'bus',
        minzoom: 15.2,
        layout: {
          'icon-image': ['get', 'image'],
          'icon-anchor': 'left',
          'icon-offset': [7, 0],
          'icon-padding': 1,
          'symbol-sort-key': ['get', 'order'],
        },
      },
      {
        id: 'walk-tags',
        type: 'symbol',
        source: 'walkTags',
        minzoom: 13,
        layout: {
          'icon-image': ['get', 'image'],
          'icon-allow-overlap': true,
          'icon-ignore-placement': false,
        },
      },
      {
        id: 'station-dots',
        type: 'circle',
        source: 'stations',
        paint: {
          'circle-radius': fade([8, 1.6], [11, 3.5], [14, 6]),
          'circle-color': '#fff',
          'circle-stroke-color': COLORS.navy,
          'circle-stroke-width': fade([8, 0.8], [12, 1.8]),
        },
      },
      {
        id: 'places',
        type: 'symbol',
        source: 'base',
        'source-layer': 'place',
        minzoom: 8,
        maxzoom: 12.5,
        filter: isClass('city', 'town'),
        layout: {
          'text-field': ['get', 'name'],
          'text-font': REGULAR,
          'text-size': fade([8, 11], [13, 15]),
          'symbol-sort-key': ['get', 'rank'],
          'text-padding': 12,
        },
        paint: {
          'text-color': COLORS.textSoft,
          'text-halo-color': COLORS.land,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'station-names',
        type: 'symbol',
        source: 'stations',
        minzoom: 11.5,
        maxzoom: 14,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': STRONG,
          'text-size': 11.5,
          'text-anchor': 'top',
          'text-offset': [0, 0.7],
          'text-max-width': 9,
          'symbol-sort-key': ['-', 0, ['get', 'lineCount']],
        },
        paint: {
          'text-color': COLORS.navy,
          'text-halo-color': COLORS.land,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'station-signs',
        type: 'symbol',
        source: 'stations',
        minzoom: 14,
        layout: {
          'icon-image': ['concat', 'station|', ['get', 'id']],
          'icon-anchor': 'bottom',
          'icon-offset': [0, -6],
          'symbol-sort-key': ['-', 0, ['get', 'lineCount']],
        },
      },
      {
        id: 'exit-names',
        type: 'symbol',
        source: 'exits',
        minzoom: 15,
        filter: ['has', 'name'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': STRONG,
          'text-size': 11.5,
          'text-max-width': 14,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
          'text-radial-offset': 1.75,
          'text-justify': 'auto',
          'icon-image': 'plate',
          'icon-text-fit': 'both',
          'icon-text-fit-padding': [1, 3, 1, 3],
          'text-padding': 1,
          'icon-padding': 1,
          'symbol-sort-key': ['get', 'order'],
        },
        paint: { 'text-color': '#fff' },
      },
      {
        id: 'current-sign',
        type: 'symbol',
        source: 'stations',
        minzoom: 11,
        filter: ['==', ['get', 'id'], -1],
        layout: {
          // 图片、方向由 MapView 的 #placeSign 设置
          'icon-allow-overlap': true,
        },
      },
      {
        id: 'exit-signs',
        type: 'symbol',
        source: 'exits',
        minzoom: 14.5,
        layout: {
          'icon-image': ['concat', 'exit|', ['get', 'n']],
          'icon-size': fade([14.5, 0.7], [16, 1]),
          'icon-allow-overlap': true,
          'symbol-sort-key': ['-', 0, ['get', 'order']],
        },
      },
      {
        id: 'focus',
        type: 'circle',
        source: 'focus',
        paint: {
          'circle-radius': 19,
          'circle-color': 'rgb(214 51 108 / 0.12)',
          'circle-stroke-color': COLORS.me,
          'circle-stroke-width': 3,
        },
      },
      {
        id: 'me',
        type: 'circle',
        source: 'me',
        paint: {
          'circle-radius': 7.5,
          'circle-color': COLORS.me,
          'circle-stroke-color': '#fff',
          'circle-stroke-width': 3,
        },
      },
    ],
  };
}
