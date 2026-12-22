import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import { applyAppearance } from './lib/appearance';
import { initAppUpdate } from './lib/appUpdate';
import { routes } from './routes';
import { initSync } from './sync/controller';
import './styles.css';

// Ask the browser not to evict IndexedDB; Settings shows whether it agreed.
navigator.storage?.persist?.().catch(() => {});

applyAppearance();
initAppUpdate();
initSync();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={createBrowserRouter(routes)} />
  </StrictMode>,
);
