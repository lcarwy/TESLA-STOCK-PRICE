import { expect, it } from 'vitest';
import { lineHref, parseRoute, stationHref } from './route.ts';

it('车站链接可读，且能解析回编号', () => {
  const href = stationHref({ id: 71293, name: 'Arts et Métiers' });
  expect(href).toBe('#/arts-et-metiers-71293');
  expect(parseRoute(href)).toEqual({ page: 'station', id: 71293 });
});

it('站名里带数字也不会混淆', () => {
  const href = stationHref({ id: 73696, name: 'La Courneuve 8 Mai 1945' });
  expect(parseRoute(href)).toEqual({ page: 'station', id: 73696 });
});

it('站名改了，旧链接仍然有效', () => {
  expect(parseRoute('#/ancien-nom-71293')).toEqual({ page: 'station', id: 71293 });
  expect(parseRoute('#/71293')).toEqual({ page: 'station', id: 71293 });
});

it('线路页与首页', () => {
  expect(parseRoute(lineHref('C01371'))).toEqual({ page: 'line', id: 'C01371' });
  for (const hash of ['', '#', '#/', '#/ligne/', '#/n-importe-quoi']) {
    expect(parseRoute(hash)).toEqual({ page: 'home' });
  }
});
