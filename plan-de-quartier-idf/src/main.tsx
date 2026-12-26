import '@fontsource/fira-sans/latin-400.css';
import '@fontsource/fira-sans/latin-ext-400.css';
import '@fontsource/fira-sans/latin-500.css';
import '@fontsource/fira-sans/latin-ext-500.css';
import '@fontsource/fira-sans/latin-700.css';
import '@fontsource/fira-sans/latin-ext-700.css';
import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/App.tsx';
import { initInstall } from './app/install.ts';
import { initState } from './app/state.ts';
import { initLang } from './i18n/index.ts';
import './styles/app.css';

registerSW({ immediate: true });
initLang();
initInstall();
initState();

const root = document.getElementById('app');
if (root) render(<App />, root);
