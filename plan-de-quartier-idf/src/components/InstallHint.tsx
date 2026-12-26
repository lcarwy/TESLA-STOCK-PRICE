import { useState } from 'preact/hooks';
import { safeLocalStorage } from '../app/storage.ts';
import { t } from '../i18n/index.ts';
import { CloseIcon } from './icons.tsx';

const KEY = 'plan-de-quartier.iosHintDismissed';

/** iOS 没有"安装应用"提示，需要文字引导；已安装时不显示 */
function shouldShow(): boolean {
  const isIos =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS 13+ 伪装成 Mac
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone =
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !standalone && safeLocalStorage()?.getItem(KEY) !== '1';
}

export function InstallHint() {
  const [visible, setVisible] = useState(shouldShow);
  if (!visible) return null;
  return (
    <div class="install-hint" role="note">
      <p>{t('install.ios')}</p>
      <button
        type="button"
        class="icon-button"
        aria-label={t('install.dismiss')}
        onClick={() => {
          safeLocalStorage()?.setItem(KEY, '1');
          setVisible(false);
        }}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
