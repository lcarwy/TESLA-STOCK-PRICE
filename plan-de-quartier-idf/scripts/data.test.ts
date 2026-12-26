// 检查仓库里的数据文件：更新后如果有问题，部署前就会失败。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { distance, isInside } from '../src/domain/geo.ts';
import type { StationIndex, StationPlan } from '../src/domain/types.ts';

const DATA = join(import.meta.dirname, '../public/data');
const read = <T>(file: string) => JSON.parse(readFileSync(join(DATA, file), 'utf8')) as T;
const index = read<StationIndex>('stations.json');
const plans = new Map(index.stations.map((s) => [s.id, read<StationPlan>(`plans/${s.id}.json`)]));
const byName = (name: string) => index.stations.find((s) => s.name === name)!;

describe('车站索引', () => {
  it('编号唯一，每站都有名字、城市、线路和街区图文件', () => {
    expect(new Set(index.stations.map((s) => s.id)).size).toBe(index.stations.length);
    const lines = new Set(index.lines.map((l) => l.id));
    for (const s of index.stations) {
      expect(s.name && s.town, String(s.id)).toBeTruthy();
      expect(s.lines.length, s.name).toBeGreaterThan(0);
      expect(
        s.lines.every((id) => lines.has(id)),
        s.name,
      ).toBe(true);
      expect(existsSync(join(DATA, `plans/${s.id}.json`)), s.name).toBe(true);
    }
    expect(readdirSync(join(DATA, 'plans')).length).toBe(index.stations.length);
  });

  it('颜色都是六位十六进制', () => {
    for (const l of index.lines) {
      expect(`${l.color}${l.text}`, l.label).toMatch(/^[0-9a-f]{12}$/i);
    }
  });
});

describe('街区图', () => {
  it('出口和公交站都在车站附近', () => {
    for (const s of index.stations) {
      const plan = plans.get(s.id)!;
      for (const stop of plan.bus) {
        expect(distance(stop.at, s.at), `${s.name} / ${stop.name}`).toBeLessThanOrEqual(651);
        expect(
          stop.lines.every((id) => id in plan.busLines),
          s.name,
        ).toBe(true);
      }
      for (const exit of plan.exits) {
        expect(distance(exit.at, s.at), `${s.name} / ${exit.name}`).toBeLessThan(1500);
      }
    }
  });

  it('绝大多数车站都有步行范围', () => {
    const withWalk = [...plans.values()].filter((p) => p.walk5 && p.walk10).length;
    expect(withWalk / plans.size).toBeGreaterThan(0.95);
  });

  it('出口几乎都在 5 分钟步行圈内', () => {
    const outside = [...plans.values()].flatMap((p) =>
      p.exits.filter((e) => !isInside(e.at, p.walk5 ?? [])),
    );
    expect(outside.length).toBeLessThan(40);
  });

  // 2026-12-26 与站内海报逐项核对过，完全一致。这里只检查结构：
  // 公交改线、出口改名是正常变化，不应该挡住每周的数据更新。
  it('Arts et Métiers 有带编号和街名的出口，附近有公交', () => {
    const plan = plans.get(byName('Arts et Métiers').id)!;
    expect(plan.exits.length).toBeGreaterThanOrEqual(4);
    expect(plan.exits.filter((e) => e.n && e.name).length).toBeGreaterThanOrEqual(4);
    expect(plan.bus.length).toBeGreaterThan(5);
  });
});
