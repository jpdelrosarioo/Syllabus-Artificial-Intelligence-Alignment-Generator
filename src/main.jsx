import React from 'react';
import { createRoot } from 'react-dom/client';
import { initAppearance } from "./lib/appearance.js";
import App from './App.jsx';
import NotFound from './views/NotFound.jsx';
import ErrorBoundary from './views/ErrorBoundary.jsx';
import { navItems } from './data/initialData.js';
import { isKnownAppPath } from './lib/builderRoute.js';
import './tailwind.css'; // Tailwind (prefixed, no reset) plus styles.css and theme.css in the legacy layer

initAppearance();

const KNOWN_PAGES = new Set(navItems.map(([key]) => key));

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {isKnownAppPath(window.location.pathname, KNOWN_PAGES) ? <ErrorBoundary><App /></ErrorBoundary> : <NotFound />}
  </React.StrictMode>,
);
