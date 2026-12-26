import { useId, useRef, useState } from 'preact/hooks';
import { lineHref, stationHref } from '../app/route.ts';
import { linesOf, search } from '../app/state.ts';
import type { Result } from '../domain/search.ts';
import { t } from '../i18n/index.ts';
import { CloseIcon, SearchIcon } from './icons.tsx';
import { LineBadge, LineBadges } from './LineBadge.tsx';

const hrefOf = (r: Result) => (r.type === 'line' ? lineHref(r.line.id) : stationHref(r.station));

export function SearchBox() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  const results = search.value(query);
  const showList = open && query.trim() !== '';

  const go = (result: Result | undefined) => {
    if (!result) return;
    location.hash = hrefOf(result);
    setQuery('');
    setOpen(false);
    input.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing) return; // 中文输入法选词时不处理
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      if (results.length > 0) setActive((active + step + results.length) % results.length);
    } else if (e.key === 'Enter') {
      go(results[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div class="search">
      <SearchIcon />
      <input
        ref={input}
        type="text"
        role="combobox"
        aria-label={t('search.label')}
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-activedescendant={showList && results[active] ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        placeholder={t('search.placeholder')}
        autocomplete="off"
        autocapitalize="off"
        spellcheck={false}
        enterkeyhint="go"
        value={query}
        onInput={(e) => {
          setQuery(e.currentTarget.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {query && (
        <button
          type="button"
          class="icon-button"
          aria-label={t('search.clear')}
          onClick={() => {
            setQuery('');
            input.current?.focus();
          }}
        >
          <CloseIcon />
        </button>
      )}
      {showList && (
        // 按下时不让输入框失去焦点，否则列表会在点击生效前消失
        <div class="search-results" onMouseDown={(e) => e.preventDefault()}>
          <ul id={`${id}-list`} role="listbox" aria-label={t('search.label')}>
            {results.map((r, i) => (
              <li
                key={hrefOf(r)}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r)}
              >
                {r.type === 'line' ? (
                  <>
                    <span class="name">{t(`line.${r.line.mode}`, { label: r.line.label })}</span>
                    <LineBadge line={r.line} />
                  </>
                ) : (
                  <>
                    <span class="name">
                      {r.station.name}
                      {r.station.town !== r.station.name && <small>{r.station.town}</small>}
                    </span>
                    <LineBadges lines={linesOf(r.station)} />
                  </>
                )}
              </li>
            ))}
          </ul>
          {results.length === 0 && <p role="status">{t('search.none', { query: query.trim() })}</p>}
        </div>
      )}
    </div>
  );
}
