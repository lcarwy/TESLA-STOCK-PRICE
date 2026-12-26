import { useEffect, useState } from 'preact/hooks';
import { HOME } from '../app/route.ts';
import {
  focus,
  linesOf,
  loadPlan,
  locate,
  nearby,
  plan,
  savedStation,
  stations,
} from '../app/state.ts';
import { distance, nearest } from '../domain/geo.ts';
import type { BusStop, Exit, LonLat, Station, StationPlan } from '../domain/types.ts';
import { formatDistance, t } from '../i18n/index.ts';
import { BackIcon, CheckIcon, ExitIcon, ShareIcon } from './icons.tsx';
import { LineBadges } from './LineBadge.tsx';
import { StationList } from './StationList.tsx';

const NEIGHBOUR_RADIUS = 1200;

export function StationContent({ station }: { station: Station }) {
  const neighbours = nearest(
    stations.value.filter((s) => s.id !== station.id),
    station.at,
    { count: 5, within: NEIGHBOUR_RADIUS },
  );
  const state = plan.value;

  return (
    <article>
      <a href={HOME} class="back">
        <BackIcon />
        {t('nav.home')}
      </a>
      <h1 class="station-name">{station.name}</h1>
      <div class="station-meta">
        <LineBadges lines={linesOf(station)} />
        <span class="muted">{station.town}</span>
      </div>
      <div class="station-actions">
        <ShareButton key={station.id} name={station.name} />
        {savedStation.value === station.id && (
          <span class="saved">
            <CheckIcon />
            {t('station.saved')}
          </span>
        )}
      </div>

      <NearbyNote station={station} />

      {state.status === 'ready' && state.id === station.id ? (
        <PlanDetails station={station} plan={state.plan} />
      ) : state.status === 'error' ? (
        <div class="notice" role="alert">
          <p>{t('station.unavailable')}</p>
          <button type="button" class="ghost" onClick={() => void loadPlan(station)}>
            {t('app.retry')}
          </button>
        </div>
      ) : (
        <p class="muted" role="status">
          {t('station.loading')}
        </p>
      )}

      {neighbours.length > 0 && (
        <section>
          <h2>{t('station.neighbours')}</h2>
          <StationList items={neighbours.map(({ item, meters }) => ({ station: item, meters }))} />
        </section>
      )}
    </article>
  );
}

/** 用过定位后：显示离这个车站多远，以及附近的其他车站 */
function NearbyNote({ station }: { station: Station }) {
  if (locate.value.status !== 'found') return null;
  const meters = distance(locate.value.at, station.at);
  const isClosest = nearby.value[0]?.item.id === station.id;
  const others = nearby.value.filter(({ item }) => item.id !== station.id).slice(0, 3);
  return (
    <section class="nearby">
      <p>
        {t(isClosest && meters > 5000 ? 'locate.far' : 'locate.here', {
          distance: formatDistance(meters),
        })}
      </p>
      {isClosest && meters <= 5000 && others.length > 0 && (
        <>
          <p class="muted">{t('locate.others')}</p>
          <StationList
            items={others.map(({ item, meters: m }) => ({ station: item, meters: m }))}
          />
        </>
      )}
    </section>
  );
}

function PlanDetails({ station, plan }: { station: Station; plan: StationPlan }) {
  const surface = linesOf(station).every((l) => l.mode === 'TRAMWAY');
  return (
    <>
      <section>
        <h2>{t('station.exits')}</h2>
        {plan.exits.length > 0 ? (
          <ul class="rows exits">
            {plan.exits.map((exit, i) => (
              <li key={i}>
                <button type="button" onClick={() => showOnMap(exit.at)}>
                  <span class="exit-number">{exit.n ?? <ExitIcon />}</span>
                  <span class="name">
                    {exitTitle(exit)}
                    {exit.only && (
                      <small>
                        {t(exit.only === 'in' ? 'station.exitOnlyIn' : 'station.exitOnlyOut')}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p class="muted">{t(surface ? 'station.noExitsSurface' : 'station.noExits')}</p>
        )}
      </section>
      <section>
        <h2>{t('station.bus')}</h2>
        {plan.bus.length > 0 ? (
          <ul class="rows">
            {groupStops(plan.bus).map((stop) => (
              <li key={stop.name}>
                <button type="button" class="bus-row" onClick={() => showOnMap(stop.at)}>
                  <span class="name">{stop.name}</span>
                  <span class="distance">{formatDistance(distance(stop.at, station.at))}</span>
                  <LineBadges lines={stop.lines.flatMap((id) => plan.busLines[id] ?? [])} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p class="muted">{t('station.noBus')}</p>
        )}
      </section>
    </>
  );
}

function exitTitle(exit: Exit): string {
  if (exit.name) return exit.name;
  return exit.n ? t('station.exit', { n: exit.n }) : t('station.exitUnnamed');
}

function showOnMap(at: LonLat): void {
  focus.value = { at };
}

/** 同名公交站（来回两个方向）合并成一行；数据已按距离排序，位置取最近的那个 */
function groupStops(stops: readonly BusStop[]): BusStop[] {
  const groups = new Map<string, BusStop>();
  for (const stop of stops) {
    const known = groups.get(stop.name);
    groups.set(
      stop.name,
      known ? { ...known, lines: [...new Set([...known.lines, ...stop.lines])] } : stop,
    );
  }
  return [...groups.values()];
}

function ShareButton({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    const data = { title: `${name} – ${t('app.name')}`, url: location.href };
    // 手机用系统分享面板，电脑直接复制链接
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share(data).catch(() => undefined); // 用户取消
      return;
    }
    await navigator.clipboard.writeText(data.url).then(
      () => setCopied(true),
      () => undefined,
    );
  };

  return (
    <button type="button" class="ghost" onClick={() => void share()}>
      <ShareIcon />
      <span role="status">{t(copied ? 'station.copied' : 'station.share')}</span>
    </button>
  );
}
