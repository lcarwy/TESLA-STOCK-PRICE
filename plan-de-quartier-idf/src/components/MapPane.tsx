import { effect } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import 'maplibre-gl/dist/maplibre-gl.css';
import { stationHref } from '../app/route.ts';
import {
  currentLine,
  currentStation,
  focus,
  index,
  locate,
  online,
  plan,
  stationById,
} from '../app/state.ts';
import { lang, t } from '../i18n/index.ts';
import type { MapView } from '../map/MapView.ts';
import { MinusIcon, PlusIcon, RecenterIcon } from './icons.tsx';

export function MapPane() {
  const container = useRef<HTMLDivElement>(null);
  const view = useRef<MapView>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let stop = () => {};
    // 地图库较大，单独加载，列表先显示出来
    void import('../map/MapView.ts')
      .then(({ MapView }) => {
        if (cancelled) return;
        const map = new MapView({
          container: container.current!,
          dataUrl: `${import.meta.env.BASE_URL}data`,
          onStation: (id) => {
            const station = stationById.value.get(id);
            if (station) location.hash = stationHref(station);
          },
        });
        view.current = map;

        const effects = [
          effect(() => {
            if (typeof index.value !== 'string') {
              void map.setNetwork(index.value.stations, index.value.lines);
            }
          }),
          effect(() => {
            if (typeof index.value === 'string') return;
            if (currentStation.value) void map.showStation(currentStation.value);
            else void map.showOverview(currentLine.value);
          }),
          effect(() => {
            void lang.value; // 切换语言时重画"5 分钟"标签
            if (plan.value.status === 'ready') {
              void map.showPlan(plan.value.plan, (min) => t('map.walk', { min }));
            }
          }),
          effect(() => void map.focusOn(focus.value?.at)),
          effect(
            () =>
              void map.setPosition(locate.value.status === 'found' ? locate.value.at : undefined),
          ),
        ];
        const observer = new ResizeObserver(() => map.resize());
        observer.observe(container.current!);
        stop = () => {
          observer.disconnect();
          effects.forEach((dispose) => dispose());
          map.remove();
        };
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <>
      <div ref={container} class="map" role="region" aria-label={t('map.label')} />
      {failed ? (
        <p class="map-message">{t('map.unsupported')}</p>
      ) : (
        <div class="map-controls">
          <button type="button" aria-label={t('map.zoomIn')} onClick={() => view.current?.zoom(1)}>
            <PlusIcon />
          </button>
          <button
            type="button"
            aria-label={t('map.zoomOut')}
            onClick={() => view.current?.zoom(-1)}
          >
            <MinusIcon />
          </button>
          <button
            type="button"
            aria-label={t('map.recenter')}
            title={t('map.recenter')}
            onClick={() => {
              focus.value = undefined;
              view.current?.recenter();
            }}
          >
            <RecenterIcon />
          </button>
        </div>
      )}
      {!online.value && (
        <p class="offline-note" role="status">
          {t('app.offline')}
        </p>
      )}
    </>
  );
}
