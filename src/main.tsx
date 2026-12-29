import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { inject } from '@vercel/analytics';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { installUnlock } from './audio/context';
import '@fontsource/anton/latin-400.css';
import './styles.css';

installUnlock();
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js').catch(() => {});
// Cookieless page counts and real-user Web Vitals (LCP, CLS, INP) per route.
if (import.meta.env.PROD) {
  inject();
  injectSpeedInsights();
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
