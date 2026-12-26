import { normalize } from './text.ts';
import type { Line, Station } from './types.ts';

export type Result = { type: 'line'; line: Line } | { type: 'station'; station: Station };

interface Entry {
  station: Station;
  names: string[];
  town: string;
}

const LINE_WORDS =
  /\b(ligne|line|metro|rer|tram|tramway|train|transilien|m)\b|地铁|电车|火车|号线|线|号/gu;

export function createSearch(lines: readonly Line[], stations: readonly Station[]) {
  const entries: Entry[] = stations.map((station) => ({
    station,
    names: [station.name, ...(station.aliases ?? [])].map(normalize),
    town: normalize(station.town),
  }));

  return (query: string, limit = 8): Result[] => {
    const q = normalize(query);
    if (!q) return [];

    const label = q.replace(LINE_WORDS, ' ').replace(/ /g, '');
    // 只输入一个字母时，用户多半在打站名，但也可能是 RER A，所以线路放在前面、最多 3 条
    const foundLines = label
      ? lines.filter((l) => l.label !== 'TER' && normalize(l.label).replace(/ /g, '') === label)
      : [];

    const foundStations = entries
      .map((entry) => ({ entry, rank: rank(entry, q) }))
      .filter(({ rank }) => rank > 0)
      .sort(
        (a, b) =>
          b.rank - a.rank ||
          b.entry.station.lines.length - a.entry.station.lines.length ||
          a.entry.station.name.localeCompare(b.entry.station.name, 'fr'),
      )
      .map(({ entry }): Result => ({ type: 'station', station: entry.station }));

    return [
      ...foundLines.slice(0, 3).map((line): Result => ({ type: 'line', line })),
      ...foundStations,
    ].slice(0, limit);
  };
}

function rank({ names, town }: Entry, q: string): number {
  let best = 0;
  for (const name of names) {
    if (name === q) return 5;
    if (name.startsWith(q)) best = Math.max(best, 4);
    else if (` ${name}`.includes(` ${q}`)) best = Math.max(best, 3);
    // 每个词都能对上某个词的开头："arts met" → Arts et Métiers
    else if (q.split(' ').every((w) => ` ${name}`.includes(` ${w}`))) best = Math.max(best, 2);
  }
  if (best === 0 && q.length >= 3 && town.startsWith(q)) return 1;
  return best;
}
