/** 站牌放在车站的哪一侧 */
export type Side = 'top' | 'bottom' | 'left' | 'right';
const SIDES: readonly Side[] = ['top', 'bottom', 'right', 'left'];

/** 站牌边缘到车站中心的默认距离（像素） */
export const SIGN_GAP = 14;

interface Size {
  width: number;
  height: number;
}

/** gap 是站牌边缘到车站中心的距离：四面都会挡住出口时，站牌往上抬高 */
export interface Placement {
  side: Side;
  gap: number;
}

const MAX_GAP = 90;

/** 站牌相对车站中心占据的矩形，y 轴向下 */
function rect(
  { side, gap }: Placement,
  { width: w, height: h }: Size,
): [number, number, number, number] {
  switch (side) {
    case 'top':
      return [-w / 2, -gap - h, w / 2, -gap];
    case 'bottom':
      return [-w / 2, gap, w / 2, gap + h];
    case 'left':
      return [-gap - w, -h / 2, -gap, h / 2];
    case 'right':
      return [gap, -h / 2, gap + w, h / 2];
  }
}

/**
 * 找一个不挡出口的位置：先依次试上、下、右、左；都不行就放在上方并逐步抬高，
 * 实在找不到再选挡得最少的。
 */
export function placeSign(
  exits: readonly { x: number; y: number }[],
  sign: Size,
  exitRadius = 11,
): Placement {
  const covered = (placement: Placement) => {
    const [x0, y0, x1, y1] = rect(placement, sign);
    return exits.filter(
      ({ x, y }) =>
        x > x0 - exitRadius && x < x1 + exitRadius && y > y0 - exitRadius && y < y1 + exitRadius,
    ).length;
  };
  const candidates: Placement[] = SIDES.map((side) => ({ side, gap: SIGN_GAP }));
  for (let gap = SIGN_GAP + 6; gap <= MAX_GAP; gap += 6) candidates.push({ side: 'top', gap });
  return candidates.reduce((best, p) => (covered(p) < covered(best) ? p : best));
}
