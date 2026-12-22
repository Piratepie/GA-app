import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { ModulePlaceholderPage } from '@/components/layout/ModulePlaceholderPage';
import { RequireAdmin, RequireAuth, RequireModuleEnabled } from '@/components/layout/RouteGuards';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastProvider } from '@/components/ui/toast';
import { AuthErrorPage } from '@/features/auth/AuthErrorPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ProfilePlaceholderPage } from '@/features/profile/ProfilePlaceholderPage';
import { AuthProvider } from '@/lib/AuthContext';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { queryClient } from '@/lib/queryClient';

// Loaded on demand, so a delegate on a phone does not download the administration screens.
const ConfigurationsPage = lazy(() =>
  import('@/features/configurations/ConfigurationsPage').then((module) => ({
    default: module.ConfigurationsPage,
  })),
);
const CheckInPage = lazy(() =>
  import('@/features/voting/CheckInPage').then((module) => ({ default: module.CheckInPage })),
);
const GuestVotePage = lazy(() =>
  import('@/features/voting/GuestVotePage').then((module) => ({ default: module.GuestVotePage })),
);
const ManageSessionPage = lazy(() =>
  import('@/features/voting/manage/ManageSessionPage').then((module) => ({
    default: module.ManageSessionPage,
  })),
);
const VotingListPage = lazy(() =>
  import('@/features/voting/VotingListPage').then((module) => ({ default: module.VotingListPage })),
);
const VotingSessionPage = lazy(() =>
  import('@/features/voting/VotingSessionPage').then((module) => ({
    default: module.VotingSessionPage,
  })),
);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PublicConfigProvider>
          <AuthProvider>
            <BrowserRouter>
              <Suspense fallback={<Skeleton className="h-screen w-full" />}>
                <Routes>
                  <Route path="/auth" element={<LoginPage />} />
                  <Route path="/login" element={<Navigate to="/auth" replace />} />
                  <Route
                    path="/auth/restricted"
                    element={<AuthErrorPage defaultCode="LOGIN_RESTRICTED" />}
                  />
                  <Route
                    path="/vote/:sessionId"
                    element={
                      <RequireModuleEnabled moduleKey="voting">
                        <GuestVotePage />
                      </RequireModuleEnabled>
                    }
                  />
                  <Route path="/auth/error" element={<AuthErrorPage />} />

                  <Route
                    element={
                      <RequireAuth>
                        <AppShell />
                      </RequireAuth>
                    }
                  >
                    <Route index element={<Navigate to="/dashboard" replace />} />
                    <Route
                      path="/dashboard"
                      element={<ModulePlaceholderPage moduleKey="dashboard" />}
                    />
                    <Route
                      path="/topics"
                      element={
                        <RequireModuleEnabled moduleKey="topics">
                          <ModulePlaceholderPage moduleKey="topics" />
                        </RequireModuleEnabled>
                      }
                    />
                    <Route
                      path="/opportunities"
                      element={
                        <RequireModuleEnabled moduleKey="opportunities">
                          <ModulePlaceholderPage moduleKey="opportunities" />
                        </RequireModuleEnabled>
                      }
                    />
                    <Route
                      path="/voting"
                      element={
                        <RequireModuleEnabled moduleKey="voting">
                          <Outlet />
                        </RequireModuleEnabled>
                      }
                    >
                      <Route index element={<VotingListPage />} />
                      <Route path=":id" element={<VotingSessionPage />} />
                      <Route path=":id/manage" element={<ManageSessionPage />} />
                      <Route path=":id/check-in" element={<CheckInPage />} />
                    </Route>
                    <Route path="/profile" element={<ProfilePlaceholderPage />} />
                    <Route
                      path="/configurations"
                      element={
                        <RequireAdmin>
                          <ConfigurationsPage />
                        </RequireAdmin>
                      }
                    />
                    <Route
                      path="/configurations/:section"
                      element={
                        <RequireAdmin>
                          <ConfigurationsPage />
                        </RequireAdmin>
                      }
                    />
                  </Route>

                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
          </AuthProvider>
        </PublicConfigProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
