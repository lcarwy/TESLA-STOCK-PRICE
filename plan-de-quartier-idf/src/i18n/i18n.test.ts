import { afterEach, expect, it } from 'vitest';
import { formatDistance, lang, pickLang, t } from './index.ts';
import { fr } from './fr.ts';
import { zh } from './zh.ts';

afterEach(() => {
  lang.value = 'fr';
});

it('优先用保存的语言，其次按浏览器语言顺序', () => {
  expect(pickLang('zh', ['fr-FR'])).toBe('zh');
  expect(pickLang(null, ['en-US', 'zh-CN', 'fr'])).toBe('zh');
  expect(pickLang(null, ['fr-FR', 'zh'])).toBe('fr');
  expect(pickLang('xx', ['en'])).toBe('fr');
});

it('两种语言的占位符一致', () => {
  const holes = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(String).sort();
  for (const key of Object.keys(fr) as (keyof typeof fr)[]) {
    expect(holes(zh[key]), key).toEqual(holes(fr[key]));
  }
});

it('替换占位符、切换语言', () => {
  expect(t('station.exit', { n: 3 })).toBe('Sortie 3');
  lang.value = 'zh';
  expect(t('station.exit', { n: 3 })).toBe('3 号出口');
});

it('距离：米取整十，公里保留一位', () => {
  const plain = (m: number) => formatDistance(m).replace(/\s/g, ' ');
  expect(plain(243)).toBe('240 m');
  expect(plain(960)).toBe('1 km');
  expect(plain(1250)).toBe('1,3 km');
  expect(plain(42_300)).toBe('42 km');
});
