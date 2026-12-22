import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installUnlock } from './audio/context';
import '@fontsource/anton/latin-400.css';
import './styles.css';

installUnlock();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
