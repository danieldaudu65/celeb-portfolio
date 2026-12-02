import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';

// Two separate apps: the public portfolio and the admin page (/admin).
const Site = lazy(() => import('./site/Site.jsx'));
const Admin = lazy(() => import('./admin/Admin.jsx'));

const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}>{isAdmin ? <Admin /> : <Site />}</Suspense>
  </StrictMode>,
);
