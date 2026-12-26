import { stationHref } from '../app/route.ts';
import { linesOf } from '../app/state.ts';
import type { Station } from '../domain/types.ts';
import { formatDistance } from '../i18n/index.ts';
import { LineBadges } from './LineBadge.tsx';

interface Props {
  items: { station: Station; meters?: number }[];
  /** 在线路页里不重复显示这条线 */
  hideLine?: string;
}

export function StationList({ items, hideLine }: Props) {
  return (
    <ul class="rows">
      {items.map(({ station, meters }) => (
        <li key={station.id}>
          <a href={stationHref(station)}>
            <span class="name">{station.name}</span>
            <LineBadges lines={linesOf(station).filter((l) => l.id !== hideLine)} />
            {meters !== undefined && <span class="distance">{formatDistance(meters)}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
