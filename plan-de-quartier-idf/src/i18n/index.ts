import { effect, signal } from '@preact/signals';
import { safeLocalStorage } from '../app/storage.ts';
import { fr, type MessageKey } from './fr.ts';
import { zh } from './zh.ts';

export type { MessageKey };
export type Lang = 'fr' | 'zh';

const KEY = 'plan-de-quartier.lang';
const MESSAGES: Record<Lang, Record<MessageKey, string>> = { fr, zh };
const LOCALES: Record<Lang, string> = { fr: 'fr-FR', zh: 'zh-CN' };

export function pickLang(saved: string | null, browser: readonly string[]): Lang {
  if (saved === 'fr' || saved === 'zh') return saved;
  // 浏览器语言列表里先出现哪个就用哪个，都没有则用法语
  for (const tag of browser) {
    if (tag.toLowerCase().startsWith('zh')) return 'zh';
    if (tag.toLowerCase().startsWith('fr')) return 'fr';
  }
  return 'fr';
}

export const lang = signal<Lang>(
  pickLang(safeLocalStorage()?.getItem(KEY) ?? null, globalThis.navigator?.languages ?? []),
);

export function setLang(value: Lang): void {
  lang.value = value;
  safeLocalStorage()?.setItem(KEY, value);
}

export function initLang(): void {
  effect(() => {
    document.documentElement.lang = LOCALES[lang.value];
  });
}

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  return MESSAGES[lang.value][key].replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

export function formatDistance(meters: number): string {
  const km = meters >= 950;
  const value = km ? meters / 1000 : Math.round(meters / 10) * 10;
  return new Intl.NumberFormat(LOCALES[lang.value], {
    style: 'unit',
    unit: km ? 'kilometer' : 'meter',
    unitDisplay: lang.value === 'zh' ? 'long' : 'short',
    maximumFractionDigits: km && meters < 10_000 ? 1 : 0,
  }).format(value);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(LOCALES[lang.value], { dateStyle: 'long' }).format(
    new Date(`${iso}T12:00:00`),
  );
}
