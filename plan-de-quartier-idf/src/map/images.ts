// 地图上的站牌、出口牌、公交线路牌都用 canvas 现画：
// 图片名里带有全部内容，地图需要哪张时才画哪张（见 MapView 的 missing image resolver）。
import college from '@mapbox/maki/icons/college.svg?raw';
import cinema from '@mapbox/maki/icons/cinema.svg?raw';
import hospital from '@mapbox/maki/icons/hospital.svg?raw';
import library from '@mapbox/maki/icons/library.svg?raw';
import museum from '@mapbox/maki/icons/museum.svg?raw';
import police from '@mapbox/maki/icons/police.svg?raw';
import post from '@mapbox/maki/icons/post.svg?raw';
import school from '@mapbox/maki/icons/school.svg?raw';
import sport from '@mapbox/maki/icons/pitch.svg?raw';
import swimming from '@mapbox/maki/icons/swimming.svg?raw';
import theatre from '@mapbox/maki/icons/theatre.svg?raw';
import toilet from '@mapbox/maki/icons/toilet.svg?raw';
import townHall from '@mapbox/maki/icons/town-hall.svg?raw';
import worship from '@mapbox/maki/icons/place-of-worship.svg?raw';
import { type Badge, uniqueBadges } from '../domain/badges.ts';
import type { Line, Station } from '../domain/types.ts';
import type { Side } from './placement.ts';
import { COLORS, FONT } from './theme.ts';

const POI_ICONS = {
  college,
  cinema,
  hospital,
  library,
  museum,
  police,
  post,
  school,
  sport,
  swimming,
  theatre,
  toilet,
  townHall,
  worship,
} as const;
export type PoiIcon = keyof typeof POI_ICONS;

export const PIXEL_RATIO = Math.max(2, Math.ceil(globalThis.devicePixelRatio ?? 1));

type Draw = (ctx: CanvasRenderingContext2D) => void;

function paint(width: number, height: number, draw: Draw): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * PIXEL_RATIO);
  canvas.height = Math.ceil(height * PIXEL_RATIO);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);
  ctx.textBaseline = 'alphabetic';
  draw(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

let measureCtx: CanvasRenderingContext2D | undefined;
function textWidth(text: string, font: string): number {
  measureCtx ??= document.createElement('canvas').getContext('2d')!;
  measureCtx.font = font;
  return measureCtx.measureText(text).width;
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

const badgeFont = (h: number) => `700 ${h * 0.66}px ${FONT}`;

/** 地铁线路是圆形，其他是圆角方块 */
function badgeWidth(badge: Badge, h: number): number {
  const w = textWidth(badge.label, badgeFont(h));
  return badge.mode === 'METRO' ? h : Math.max(h, w + h * 0.5);
}

function drawBadge(ctx: CanvasRenderingContext2D, badge: Badge, x: number, y: number, h: number) {
  const w = badgeWidth(badge, h);
  ctx.fillStyle = `#${badge.color}`;
  box(ctx, x, y, w, h, badge.mode === 'METRO' ? h / 2 : h * 0.2);
  const small = badge.mode === 'METRO' && badge.label.length > 2; // 3bis、7bis
  ctx.font = small ? `700 ${h * 0.42}px ${FONT}` : badgeFont(h);
  ctx.fillStyle = `#${badge.text}`;
  ctx.textAlign = 'center';
  ctx.fillText(badge.label, x + w / 2, y + h * (small ? 0.64 : 0.735));
}

function rows(badges: readonly Badge[], h: number, gap: number, maxWidth: number): Badge[][] {
  const result: Badge[][] = [[]];
  let x = 0;
  for (const badge of badges) {
    const w = badgeWidth(badge, h);
    if (x > 0 && x + w > maxWidth) {
      result.push([]);
      x = 0;
    }
    result.at(-1)!.push(badge);
    x += w + gap;
  }
  return result;
}

const rowWidth = (row: Badge[], h: number, gap: number) =>
  row.reduce((sum, b) => sum + badgeWidth(b, h) + gap, -gap);

function drawRows(
  ctx: CanvasRenderingContext2D,
  lines: Badge[][],
  { x, y, h, gap }: { x: number; y: number; h: number; gap: number },
) {
  lines.forEach((row, i) => {
    let left = x;
    for (const badge of row) {
      drawBadge(ctx, badge, left, y + i * (h + gap), h);
      left += badgeWidth(badge, h) + gap;
    }
  });
}

const TIP = 6;

function signLayout(station: Station, lines: readonly Line[], large: boolean) {
  const size = large ? 14 : 11.5;
  const font = `700 ${size}px ${FONT}`;
  const pad = size * 0.55;
  const h = size * 1.25;
  const gap = 3;
  const nameWidth = textWidth(station.name, font);
  const badgeRows = rows(uniqueBadges(lines), h, gap, Math.max(nameWidth, 110));
  const width = Math.max(nameWidth, ...badgeRows.map((r) => rowWidth(r, h, gap))) + pad * 2;
  const top = size * 1.7;
  const height = top + badgeRows.length * (h + gap) - gap + pad;
  return { size, font, pad, h, gap, badgeRows, width, top, height };
}

/** 当前车站的站牌大小，用来决定放在哪一侧 */
export function signSize(station: Station, lines: readonly Line[]) {
  const { width, height } = signLayout(station, lines, true);
  return { width, height };
}

/** 站牌：上面深蓝底站名，下面白底线路标志；尖角指向车站。side 是站牌在车站的哪一侧，tip 是尖角长度 */
export function stationSign(
  station: Station,
  lines: readonly Line[],
  large: boolean,
  side: Side = 'top',
  tip = TIP,
): ImageData {
  const layout = signLayout(station, lines, large);
  const { size, font, pad, h, gap, badgeRows, width, top, height } = layout;
  const beside = side === 'left' || side === 'right';
  return paint(width + (beside ? tip : 0), height + (beside ? 0 : tip), (ctx) => {
    ctx.translate(side === 'right' ? tip : 0, side === 'bottom' ? tip : 0);
    // 尖角：先画在朝下的位置，再转到对应的边
    const [x, y, angle] = {
      top: [width / 2, height, 0],
      bottom: [width / 2, 0, Math.PI],
      left: [width, height / 2, -Math.PI / 2],
      right: [0, height / 2, Math.PI / 2],
    }[side] as [number, number, number];
    ctx.fillStyle = COLORS.navy;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-TIP, -1);
    ctx.lineTo(0, tip);
    ctx.lineTo(TIP, -1);
    ctx.fill();
    ctx.restore();

    box(ctx, 0, 0, width, height, 3);
    ctx.fillStyle = '#fff';
    box(ctx, 1.5, top, width - 3, height - top - 1.5, 2);
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.fillText(station.name, pad, top - size * 0.52);
    drawRows(ctx, badgeRows, { x: pad, y: top + pad / 2 - 0.75, h, gap });
  });
}

const BUS_MAX = 9;

/** 公交站牌的图片名：线路内容直接写在名字里 */
export function busImageId(lines: readonly Badge[]): string {
  return `bus|${lines.map((l) => [l.label, l.color, l.text].join('~')).join(';')}`;
}

export function busSign(id: string): ImageData {
  const all = id
    .slice(4)
    .split(';')
    .map((part): Badge => {
      const [label = '', color = '', text = ''] = part.split('~');
      return { label, color, text };
    });
  const shown =
    all.length > BUS_MAX
      ? [
          ...all.slice(0, BUS_MAX - 1),
          { label: `+${all.length - BUS_MAX + 1}`, color: 'ffffff', text: '3b3135' },
        ]
      : all;
  const h = 13;
  const gap = 1.5;
  const lines = rows(shown, h, gap, 62);
  const width = Math.max(...lines.map((r) => rowWidth(r, h, gap)));
  return paint(width + 3, lines.length * (h + gap) - gap + 3, (ctx) => {
    ctx.fillStyle = 'rgb(255 255 255 / 0.9)';
    box(ctx, 0, 0, width + 3, lines.length * (h + gap) - gap + 3, 3);
    drawRows(ctx, lines, { x: 1.5, y: 1.5, h, gap });
  });
}

/** 出口：青绿色方块，有编号写编号，没有编号画一个向上的箭头 */
export function exitSign(n: string): ImageData {
  const s = 20;
  return paint(s, s, (ctx) => {
    ctx.fillStyle = '#fff';
    box(ctx, 0, 0, s, s, 4.5);
    ctx.fillStyle = COLORS.teal;
    box(ctx, 1.5, 1.5, s - 3, s - 3, 3);
    if (n) {
      ctx.fillStyle = '#fff';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(n, s / 2, 14.6);
      return;
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 14.5);
    ctx.lineTo(10, 6);
    ctx.moveTo(6.5, 9.5);
    ctx.lineTo(10, 6);
    ctx.lineTo(13.5, 9.5);
    ctx.stroke();
  });
}

/** 可拉伸的深蓝底，衬在出口街名后面 */
export const PLATE = {
  image: () =>
    paint(12, 12, (ctx) => {
      ctx.fillStyle = COLORS.navy;
      box(ctx, 0, 0, 12, 12, 3);
    }),
  options: () => {
    const p = PIXEL_RATIO;
    return {
      pixelRatio: p,
      stretchX: [[4 * p, 8 * p]] as [number, number][],
      stretchY: [[4 * p, 8 * p]] as [number, number][],
      content: [3 * p, 2 * p, 9 * p, 10 * p] as [number, number, number, number],
    };
  },
};

/** 步行圈上的标签："🚶 5 min"，小人用线条画 */
export function walkSign(label: string): ImageData {
  const font = `500 12px ${FONT}`;
  const width = textWidth(label, font) + 28;
  const h = 19;
  return paint(width, h, (ctx) => {
    ctx.fillStyle = COLORS.walk;
    box(ctx, 0, 0, width, h, 3);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(11.6, 4.2, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(11.2, 7.2); // 躯干和前腿
    ctx.lineTo(10.6, 11);
    ctx.lineTo(13, 13);
    ctx.lineTo(13.6, 16);
    ctx.moveTo(10.6, 11); // 后腿
    ctx.lineTo(9.8, 13.4);
    ctx.lineTo(7.6, 16);
    ctx.moveTo(7.6, 10); // 手臂
    ctx.lineTo(8.8, 7.8);
    ctx.lineTo(11.2, 7.2);
    ctx.lineTo(12.6, 9);
    ctx.lineTo(14.6, 9.6);
    ctx.stroke();
    ctx.font = font;
    ctx.textAlign = 'left';
    ctx.fillText(label, 20, 13.8);
  });
}

/** 周边地点：深色圆角方块 + Maki 图标（CC0） */
export function poiSign(icon: string): ImageData | undefined {
  const svg = POI_ICONS[icon as PoiIcon];
  if (!svg) return undefined;
  const s = 17;
  return paint(s, s, (ctx) => {
    ctx.fillStyle = COLORS.poi;
    box(ctx, 0, 0, s, s, 3);
    ctx.fillStyle = '#fff';
    ctx.translate(2.5, 2.5);
    ctx.scale(12 / 15, 12 / 15);
    for (const [, d] of svg.matchAll(/\sd="([^"]+)"/g)) {
      ctx.fill(new Path2D(d!.replace(/&#x\w+;/g, ' '))); // 有的图标在路径里夹着换行实体
    }
  });
}
