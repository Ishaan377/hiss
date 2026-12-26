import '@fontsource-variable/archivo/wght.css';
import '@fontsource-variable/besley/wght.css';
import '@fontsource/yellowtail/latin-400.css';
import './styles/base.css';
import './styles/art.css';
import './styles/home.css';
import './styles/flow.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
}
