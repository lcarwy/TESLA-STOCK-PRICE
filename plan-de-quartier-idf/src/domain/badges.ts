import type { Mode } from './types.ts';

/** 线路标志：地铁是圆形，其他是圆角方块 */
export interface Badge {
  label: string;
  color: string;
  text: string;
  mode?: Mode;
}

/** 同类同名的只留一个（TER 有好几条线路都叫 TER） */
export function uniqueBadges<T extends Badge>(badges: readonly T[]): T[] {
  return [...new Map(badges.map((b) => [`${b.mode ?? ''}${b.label}`, b])).values()];
}
