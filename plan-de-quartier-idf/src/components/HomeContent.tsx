import { HOME, lineHref } from '../app/route.ts';
import { lines, recent, stations } from '../app/state.ts';
import type { Line, Mode } from '../domain/types.ts';
import { t } from '../i18n/index.ts';
import { BackIcon } from './icons.tsx';
import { LineBadge } from './LineBadge.tsx';
import { StationList } from './StationList.tsx';

const MODES: Mode[] = ['METRO', 'RER', 'TRAIN', 'TRAMWAY', 'CABLE', 'VAL'];

export function HomeContent() {
  return (
    <>
      <p class="intro">{t('app.intro', { count: stations.value.length })}</p>
      {recent.value.length > 0 && (
        <section>
          <h2>{t('home.recent')}</h2>
          <StationList items={recent.value.map((station) => ({ station }))} />
        </section>
      )}
      <section>
        <h2>{t('home.lines')}</h2>
        <dl class="modes">
          {MODES.map((mode) => {
            // TER 有十几条同名线路，按线路选没有意义，搜索站名即可
            const list = lines.value.filter((l) => l.mode === mode && l.label !== 'TER');
            if (list.length === 0) return null;
            return (
              <div key={mode}>
                <dt>{t(`mode.${mode}`)}</dt>
                <dd>
                  {list.map((line) => (
                    <a
                      key={line.id}
                      href={lineHref(line.id)}
                      aria-label={t(`line.${mode}`, { label: line.label })}
                    >
                      <LineBadge line={line} />
                    </a>
                  ))}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </>
  );
}

export function LineContent({ line }: { line: Line }) {
  const served = stations.value.filter((s) => s.lines.includes(line.id));
  return (
    <>
      <a href={HOME} class="back">
        <BackIcon />
        {t('nav.home')}
      </a>
      <h1 class="line-title">
        <LineBadge line={line} />
        {t(`line.${line.mode}`, { label: line.label })}
      </h1>
      <p class="muted">{t('line.count', { count: served.length })}</p>
      <StationList items={served.map((station) => ({ station }))} hideLine={line.id} />
    </>
  );
}
