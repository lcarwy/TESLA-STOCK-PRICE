import { useState } from 'preact/hooks';
import { InstallHint } from '../components/InstallHint.tsx';
import { MapPane } from '../components/MapPane.tsx';
import { Panel } from '../components/Panel.tsx';
import { ChevronIcon } from '../components/icons.tsx';
import { t } from '../i18n/index.ts';

export function App() {
  // 只在手机上有用：地图和列表上下分屏，按钮切换谁占大头
  const [expanded, setExpanded] = useState(false);

  return (
    <div class={`layout${expanded ? ' panel-expanded' : ''}`}>
      <main class="map-area">
        <MapPane />
      </main>
      <aside class="panel">
        <button
          type="button"
          class="panel-handle"
          aria-expanded={expanded}
          aria-label={expanded ? t('panel.collapse') : t('panel.expand')}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronIcon />
        </button>
        <Panel />
        <InstallHint />
      </aside>
    </div>
  );
}
