import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { ModulePlaceholderPage } from '@/components/layout/ModulePlaceholderPage';
import { RequireAdmin, RequireAuth, RequireModuleEnabled } from '@/components/layout/RouteGuards';
import { ToastProvider } from '@/components/ui/toast';
import { AuthErrorPage } from '@/features/auth/AuthErrorPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ConfigurationsPage } from '@/features/configurations/ConfigurationsPage';
import { ProfilePlaceholderPage } from '@/features/profile/ProfilePlaceholderPage';
import { AuthProvider } from '@/lib/AuthContext';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { queryClient } from '@/lib/queryClient';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <PublicConfigProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/auth" element={<LoginPage />} />
                <Route path="/login" element={<Navigate to="/auth" replace />} />
                <Route
                  path="/auth/restricted"
                  element={<AuthErrorPage defaultCode="LOGIN_RESTRICTED" />}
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
                        <ModulePlaceholderPage moduleKey="voting" />
                      </RequireModuleEnabled>
                    }
                  />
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
            </BrowserRouter>
          </AuthProvider>
        </PublicConfigProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
