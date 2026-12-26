import { useEffect, useRef } from 'preact/hooks';
import { installPrompt, promptInstall } from '../app/install.ts';
import { HOME } from '../app/route.ts';
import {
  currentLine,
  currentStation,
  index,
  loadIndex,
  locate,
  openNearest,
  route,
} from '../app/state.ts';
import { formatDate, type Lang, lang, setLang, t } from '../i18n/index.ts';
import { HomeContent, LineContent } from './HomeContent.tsx';
import { LocateIcon } from './icons.tsx';
import { SearchBox } from './SearchBox.tsx';
import { StationContent } from './StationContent.tsx';

const REPO_URL = `https://github.com/lcarwy/${import.meta.env.BASE_URL.replaceAll('/', '')}`;
const LANGS: [Lang, string, string][] = [
  ['fr', 'FR', 'Français'],
  ['zh', '中', '中文'],
];

export function Panel() {
  const scroller = useRef<HTMLDivElement>(null);
  const { page } = route.value;
  const id = route.value.page === 'home' ? '' : route.value.id;

  // 换页后列表回到顶部
  useEffect(() => scroller.current?.scrollTo(0, 0), [page, id]);

  return (
    <>
      <header class="masthead">
        <a href={HOME} class="brand">
          <strong>{t('app.name')}</strong>
          <span>{t('app.region')}</span>
        </a>
        <div class="masthead-actions">
          {installPrompt.value && (
            <button type="button" class="ghost" onClick={() => void promptInstall()}>
              {t('install.button')}
            </button>
          )}
          <div class="langs" role="group" aria-label="Langue / 语言">
            {LANGS.map(([code, label, name]) => (
              <button
                key={code}
                type="button"
                lang={code}
                aria-label={name}
                aria-pressed={lang.value === code}
                onClick={() => setLang(code)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div class="finder">
        <SearchBox />
        <button
          type="button"
          class="locate"
          disabled={locate.value.status === 'busy' || typeof index.value === 'string'}
          onClick={openNearest}
        >
          <LocateIcon />
          {locate.value.status === 'busy' ? (
            t('locate.busy')
          ) : (
            <>
              <span class="wide-only">{t('locate.button')}</span>
              <span class="narrow-only">{t('locate.short')}</span>
            </>
          )}
        </button>
        {(locate.value.status === 'denied' || locate.value.status === 'failed') && (
          <p class="notice" role="alert">
            {t(`locate.${locate.value.status}`)}
          </p>
        )}
      </div>

      <div class="panel-scroll" ref={scroller}>
        <Content />
        <footer class="sources">
          <p>{t('footer.unofficial')}</p>
          <p>
            {typeof index.value !== 'string' && (
              <>{t('footer.data', { date: formatDate(index.value.updated) })} · </>
            )}
            <a href={`${REPO_URL}#sources`}>{t('footer.sources')}</a>
          </p>
          <p>{t('footer.walk')}</p>
        </footer>
      </div>
    </>
  );
}

function Content() {
  if (index.value === 'loading') return <div class="skeleton" aria-busy="true" />;
  if (index.value === 'error') {
    return (
      <div class="notice" role="alert">
        <p>{t('app.error')}</p>
        <button type="button" class="ghost" onClick={() => void loadIndex()}>
          {t('app.retry')}
        </button>
      </div>
    );
  }
  if (currentStation.value) return <StationContent station={currentStation.value} />;
  if (currentLine.value) return <LineContent line={currentLine.value} />;
  return (
    <>
      {route.value.page !== 'home' && (
        <p class="notice" role="alert">
          {t('station.unknown')}
        </p>
      )}
      <HomeContent />
    </>
  );
}
