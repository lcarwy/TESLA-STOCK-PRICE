import { expect, it } from 'vitest';
import { placeSign, SIGN_GAP } from './placement.ts';

const sign = { width: 110, height: 48 };
const above = { x: 0, y: -30 };
const below = { x: 5, y: 40 };
const right = { x: 60, y: 0 };
const left = { x: -60, y: 0 };

it('没有遮挡时站牌放在上方', () => {
  expect(placeSign([], sign)).toEqual({ side: 'top', gap: SIGN_GAP });
  expect(placeSign([below], sign).side).toBe('top');
});

it('上方有出口时换到没有出口的一侧', () => {
  expect(placeSign([above], sign).side).toBe('bottom');
  expect(placeSign([above, below], sign).side).toBe('right');
  expect(placeSign([above, below, right], sign).side).toBe('left');
});

it('四面都有出口时抬高站牌，越过上方的出口', () => {
  const { side, gap } = placeSign([above, below, right, left], sign);
  expect(side).toBe('top');
  expect(gap).toBeGreaterThanOrEqual(30 + 11);
  expect(gap).toBeLessThan(60);
});
