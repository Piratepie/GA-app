import { QueryClientProvider } from '@tanstack/react-query';
import { Suspense } from 'react';
import {
  createBrowserRouter,
  matchPath,
  Navigate,
  Route,
  Routes,
  ScrollRestoration,
  useLocation,
} from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { EditorDialog } from '@/components/layout/editor-route';
import { UnknownPage } from '@/components/layout/PageProblem';
import { RequireAuth } from '@/components/layout/RouteGuards';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastProvider } from '@/components/ui/toast';
import { RehearsalBar } from '@/features/rehearsal';
import { AuthProvider } from '@/lib/AuthContext';
import { BASE_PATH, IS_REHEARSAL } from '@/lib/basePath';
import { CoveredPage } from '@/lib/coveredPage';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { queryClient } from '@/lib/queryClient';

import {
  assemblyRoutes,
  editorRoutes,
  informationRoutes,
  openRoutes,
  ownRoutes,
  projectorRoutes,
  readingRoutes,
  signedIn,
} from './routes';

function AppRoutes() {
  const location = useLocation();
  const previous = location.state?.editorBackground;
  const background =
    previous &&
    [...editorRoutes, ...readingRoutes].some(({ path }) => matchPath(path, location.pathname))
      ? previous
      : undefined;
  return (
    <ErrorBoundary>
      <Suspense fallback={<Skeleton className="h-screen w-full" />}>
        <CoveredPage.Provider value={Boolean(background)}>
          <Routes location={background ?? location}>
            {openRoutes}
            {projectorRoutes}
            <Route element={signedIn(<AppShell />)}>
              <Route index element={<Navigate to="/dashboard" replace />} />
              {informationRoutes}
              {assemblyRoutes}
              {ownRoutes}
              {editorRoutes.map(({ path, element }) => (
                <Route key={path} path={path} element={element} />
              ))}
              <Route path="*" element={<UnknownPage />} />
            </Route>
          </Routes>
        </CoveredPage.Provider>
        {background && (
          <Routes>
            {[...editorRoutes, ...readingRoutes].map((route) => (
              <Route
                key={route.path}
                path={route.path}
                element={
                  <RequireAuth>
                    <EditorDialog background={background} isReading={readingRoutes.includes(route)}>
                      <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                        {route.element}
                      </Suspense>
                    </EditorDialog>
                  </RequireAuth>
                }
              />
            ))}
          </Routes>
        )}
      </Suspense>
    </ErrorBoundary>
  );
}

/** The bar stays outside the error boundary, so that it is also there when a page fails. */
function Screen() {
  return (
    <>
      {IS_REHEARSAL && <RehearsalBar />}
      <AppRoutes />
      <ScrollRestoration />
    </>
  );
}

/** One catch-all route: the pages are listed above. A data router is what lets a page hold up the back button. */
const router = createBrowserRouter([{ path: '*', element: <Screen /> }], {
  basename: BASE_PATH || '/',
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PublicConfigProvider>
          <AuthProvider>
            <RouterProvider router={router} />
          </AuthProvider>
        </PublicConfigProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
