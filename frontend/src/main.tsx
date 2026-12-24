import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { boot, readHash } from './lib/store';
import './styles.css';

readHash();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
void boot();
