import { REHEARSAL_PATH } from '@ga-app/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect } from 'react';
import { createBrowserRouter, Navigate, Outlet, Route, Routes, useParams } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/layout/ErrorBoundary';
import { SETTINGS_PERMISSIONS } from '@/components/layout/navRegistry';
import { UnknownPage } from '@/components/layout/PageProblem';
import {
  RequireAuth,
  RequireModuleEnabled,
  RequirePermission,
} from '@/components/layout/RouteGuards';
import { Skeleton } from '@/components/ui/skeleton';
import { ToastProvider } from '@/components/ui/toast';
import { AuthErrorPage } from '@/features/auth/AuthErrorPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { LegalLayout } from '@/features/legal/LegalLayout';
import { PracticePeoplePage, RehearsalBar } from '@/features/rehearsal';
import { AuthProvider } from '@/lib/AuthContext';
import { BASE_PATH, IS_REHEARSAL } from '@/lib/basePath';
import { lazyPage } from '@/lib/lazyPage';
import { PublicConfigProvider } from '@/lib/PublicConfigContext';
import { queryClient } from '@/lib/queryClient';

const ProfilePage = lazyPage(() => import('@/features/profile/ProfilePage'), 'ProfilePage');

// Loaded on demand, so a delegate on a phone does not download the administration screens.
const ConfigurationsPage = lazyPage(
  () => import('@/features/configurations/ConfigurationsPage'),
  'ConfigurationsPage',
);
const CheckInPage = lazyPage(() => import('@/features/voting/CheckInPage'), 'CheckInPage');
const GuestVotePage = lazyPage(() => import('@/features/voting/GuestVotePage'), 'GuestVotePage');
const ManageSessionPage = lazyPage(
  () => import('@/features/voting/manage/ManageSessionPage'),
  'ManageSessionPage',
);
const StartingOrganisationPage = lazyPage(
  () => import('@/features/starting-organisation/StartingOrganisationPage'),
  'StartingOrganisationPage',
);
const VotingListPage = lazyPage(() => import('@/features/voting/VotingListPage'), 'VotingListPage');
const VotingSearchPage = lazyPage(
  () => import('@/features/voting/VotingSearchPage'),
  'VotingSearchPage',
);
const VotingSessionPage = lazyPage(
  () => import('@/features/voting/VotingSessionPage'),
  'VotingSessionPage',
);
const CheckInProjectorPage = lazyPage(
  () => import('@/features/voting/manage/CheckInProjectorPage'),
  'CheckInProjectorPage',
);
const VotingWeightsPage = lazyPage(
  () => import('@/features/voting/weights/VotingWeightsPage'),
  'VotingWeightsPage',
);

const NowPage = lazyPage(() => import('@/features/agenda/NowPage'), 'NowPage');
const DelegatesPage = lazyPage(
  () => import('@/features/delegations/DelegatesPage'),
  'DelegatesPage',
);
const DelegationFormPage = lazyPage(
  () => import('@/features/delegations/DelegationFormPage'),
  'DelegationFormPage',
);
const AgendaChangesPage = lazyPage(
  () => import('@/features/agenda/AgendaChangesPage'),
  'AgendaChangesPage',
);
const AgendaPage = lazyPage(() => import('@/features/agenda/AgendaPage'), 'AgendaPage');
const AgendaProjectorPage = lazyPage(
  () => import('@/features/agenda/AgendaProjectorPage'),
  'AgendaProjectorPage',
);
const ProposalsPage = lazyPage(() => import('@/features/proposals/ProposalsPage'), 'ProposalsPage');
const ProposalPage = lazyPage(() => import('@/features/proposals/ProposalPage'), 'ProposalPage');
const NewProposalPage = lazyPage(
  () => import('@/features/proposals/ProposalFormPage'),
  'NewProposalPage',
);
const EditProposalPage = lazyPage(
  () => import('@/features/proposals/ProposalFormPage'),
  'EditProposalPage',
);
const NotificationsPage = lazyPage(
  () => import('@/features/notifications/NotificationsPage'),
  'NotificationsPage',
);
const DecisionsPage = lazyPage(() => import('@/features/decisions/DecisionsPage'), 'DecisionsPage');
const DecisionPage = lazyPage(() => import('@/features/decisions/DecisionPage'), 'DecisionPage');
const NewDecisionPage = lazyPage(
  () => import('@/features/decisions/DecisionFormPage'),
  'NewDecisionPage',
);
const EditDecisionPage = lazyPage(
  () => import('@/features/decisions/DecisionFormPage'),
  'EditDecisionPage',
);
const TopicsListPage = lazyPage(() => import('@/features/topics/TopicsListPage'), 'TopicsListPage');
const TopicSearchPage = lazyPage(
  () => import('@/features/topics/TopicSearchPage'),
  'TopicSearchPage',
);
const QaOverviewPage = lazyPage(() => import('@/features/topics/QaOverviewPage'), 'QaOverviewPage');
const TopicRedirectPage = lazyPage(
  () => import('@/features/topics/TopicRedirectPage'),
  'TopicRedirectPage',
);
const StandardTopicPage = lazyPage(
  () => import('@/features/topics/standard/StandardTopicPage'),
  'StandardTopicPage',
);
const LiveTopicPage = lazyPage(
  () => import('@/features/topics/live/LiveTopicPage'),
  'LiveTopicPage',
);
const ProjectorPage = lazyPage(
  () => import('@/features/topics/live/ProjectorPage'),
  'ProjectorPage',
);
const NewTopicPage = lazyPage(() => import('@/features/topics/edit/TopicFormPage'), 'NewTopicPage');
const EditTopicPage = lazyPage(
  () => import('@/features/topics/edit/TopicFormPage'),
  'EditTopicPage',
);
const OpportunitiesListPage = lazyPage(
  () => import('@/features/opportunities/OpportunitiesListPage'),
  'OpportunitiesListPage',
);
const OpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityPage'),
  'OpportunityPage',
);
const OpportunitySearchPage = lazyPage(
  () => import('@/features/opportunities/OpportunitySearchPage'),
  'OpportunitySearchPage',
);
const NewOpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityFormPage'),
  'NewOpportunityPage',
);
const EditOpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityFormPage'),
  'EditOpportunityPage',
);

const StatisticsPage = lazyPage(
  () => import('@/features/statistics/StatisticsPage'),
  'StatisticsPage',
);
const UsefulLinksPage = lazyPage(
  () => import('@/features/dashboard/UsefulLinksPage'),
  'UsefulLinksPage',
);
const LegalPage = lazyPage(() => import('@/features/legal/LegalPage'), 'LegalPage');
const LegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentPage'),
  'LegalDocumentPage',
);
const NewLegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentFormPage'),
  'NewLegalDocumentPage',
);
const EditLegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentFormPage'),
  'EditLegalDocumentPage',
);
const CalendarPage = lazyPage(() => import('@/features/calendar/CalendarPage'), 'CalendarPage');
const CalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarEntryPage'),
  'CalendarEntryPage',
);
const CalendarSubscriptionPage = lazyPage(
  () => import('@/features/calendar/CalendarSubscriptionPage'),
  'CalendarSubscriptionPage',
);
const GoogleCalendarsPage = lazyPage(
  () => import('@/features/calendar/GoogleCalendarsPage'),
  'GoogleCalendarsPage',
);
const NewCalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarFormPage'),
  'NewCalendarEntryPage',
);
const EditCalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarFormPage'),
  'EditCalendarEntryPage',
);
const NewsPage = lazyPage(() => import('@/features/news/NewsPage'), 'NewsPage');
const ArticlePage = lazyPage(() => import('@/features/news/ArticlePage'), 'ArticlePage');
const NewsSearchPage = lazyPage(() => import('@/features/news/NewsSearchPage'), 'NewsSearchPage');
const NewArticlePage = lazyPage(() => import('@/features/news/ArticleFormPage'), 'NewArticlePage');
const EditArticlePage = lazyPage(
  () => import('@/features/news/ArticleFormPage'),
  'EditArticlePage',
);

/** E-mails sent before news had its own section link to this address. */
function OldArticleAddress() {
  const { id = '' } = useParams();
  return <Navigate to={`/news/${id}`} replace />;
}

/** Signing in can lead to an address of the practice GA, which is another load of this app. */
function LoadRehearsal() {
  useEffect(() => window.location.reload(), []);
  return null;
}

function AppRoutes() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Skeleton className="h-screen w-full" />}>
        <Routes>
          <Route path="/auth" element={IS_REHEARSAL ? <PracticePeoplePage /> : <LoginPage />} />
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
          <Route path="/legal" element={<LegalLayout />}>
            <Route index element={<LegalPage />} />
            <Route path=":id" element={<LegalDocumentPage />} />
          </Route>

          <Route
            path="/topics/:id/live/projector"
            element={
              <RequireAuth>
                <RequireModuleEnabled moduleKey="live">
                  <ProjectorPage />
                </RequireModuleEnabled>
              </RequireAuth>
            }
          />
          <Route
            path="/agenda/projector"
            element={
              <RequireAuth>
                <RequireModuleEnabled moduleKey="agenda">
                  <AgendaProjectorPage />
                </RequireModuleEnabled>
              </RequireAuth>
            }
          />
          <Route
            path="/voting/:id/projector"
            element={
              <RequireAuth>
                <RequireModuleEnabled moduleKey="voting">
                  <CheckInProjectorPage />
                </RequireModuleEnabled>
              </RequireAuth>
            }
          />
          <Route
            path="/voting/starting-country"
            element={
              <RequireAuth>
                <RequireModuleEnabled moduleKey="voting">
                  <StartingOrganisationPage />
                </RequireModuleEnabled>
              </RequireAuth>
            }
          />
          <Route
            element={
              <RequireAuth>
                <AppShell />
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route
              path="/now"
              element={
                <RequireModuleEnabled moduleKey="agenda">
                  <NowPage />
                </RequireModuleEnabled>
              }
            />
            <Route
              path="/agenda"
              element={
                <RequireModuleEnabled moduleKey="agenda">
                  <AgendaPage />
                </RequireModuleEnabled>
              }
            />
            <Route
              path="/agenda/changes"
              element={
                <RequireModuleEnabled moduleKey="agenda">
                  <AgendaChangesPage />
                </RequireModuleEnabled>
              }
            />
            <Route
              path="/proposals"
              element={
                <RequireModuleEnabled moduleKey="proposals">
                  <Outlet />
                </RequireModuleEnabled>
              }
            >
              <Route index element={<ProposalsPage />} />
              <Route
                path="new"
                element={
                  <RequirePermission anyOf={['proposals.submit']}>
                    <NewProposalPage />
                  </RequirePermission>
                }
              />
              <Route path=":id" element={<ProposalPage />} />
              <Route path=":id/edit" element={<EditProposalPage />} />
            </Route>
            <Route path="/decisions" element={<DecisionsPage />} />
            <Route
              path="/decisions/new"
              element={
                <RequirePermission anyOf={['decisions.manage']}>
                  <NewDecisionPage />
                </RequirePermission>
              }
            />
            <Route path="/decisions/:id" element={<DecisionPage />} />
            <Route
              path="/decisions/:id/edit"
              element={
                <RequirePermission anyOf={['decisions.manage']}>
                  <EditDecisionPage />
                </RequirePermission>
              }
            />
            <Route path="/links" element={<UsefulLinksPage />} />
            <Route path="/legal/new" element={<NewLegalDocumentPage />} />
            <Route path="/legal/:id/edit" element={<EditLegalDocumentPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/calendar/new" element={<NewCalendarEntryPage />} />
            <Route path="/calendar/subscribe" element={<CalendarSubscriptionPage />} />
            <Route path="/calendar/google" element={<GoogleCalendarsPage />} />
            <Route path="/calendar/:id" element={<CalendarEntryPage />} />
            <Route path="/calendar/:id/edit" element={<EditCalendarEntryPage />} />
            <Route path="/news" element={<NewsPage />} />
            <Route path="/news/search" element={<NewsSearchPage />} />
            <Route path="/news/new" element={<NewArticlePage />} />
            <Route path="/news/:id" element={<ArticlePage />} />
            <Route path="/news/:id/edit" element={<EditArticlePage />} />
            <Route path="/communications/:id" element={<OldArticleAddress />} />
            <Route
              path="/topics"
              element={
                <RequireModuleEnabled moduleKey="topics">
                  <Outlet />
                </RequireModuleEnabled>
              }
            >
              <Route index element={<TopicsListPage />} />
              <Route
                path="new"
                element={
                  <RequirePermission anyOf={['topics.manage']}>
                    <NewTopicPage />
                  </RequirePermission>
                }
              />
              <Route path="search" element={<TopicSearchPage />} />
              <Route path="overview" element={<QaOverviewPage />} />
              <Route path=":id" element={<TopicRedirectPage />} />
              <Route path=":id/standard" element={<StandardTopicPage />} />
              <Route path=":id/live" element={<LiveTopicPage />} />
              <Route
                path=":id/edit"
                element={
                  <RequirePermission anyOf={['topics.manage']}>
                    <EditTopicPage />
                  </RequirePermission>
                }
              />
            </Route>
            <Route
              path="/opportunities"
              element={
                <RequireModuleEnabled moduleKey="opportunities">
                  <Outlet />
                </RequireModuleEnabled>
              }
            >
              <Route index element={<OpportunitiesListPage />} />
              <Route path="search" element={<OpportunitySearchPage />} />
              <Route path="new" element={<NewOpportunityPage />} />
              <Route path=":id" element={<OpportunityPage />} />
              <Route path=":id/edit" element={<EditOpportunityPage />} />
            </Route>
            <Route
              path="/voting"
              element={
                <RequireModuleEnabled moduleKey="voting">
                  <Outlet />
                </RequireModuleEnabled>
              }
            >
              <Route index element={<VotingListPage />} />
              <Route path="search" element={<VotingSearchPage />} />
              <Route path="delegates" element={<DelegatesPage />} />
              <Route
                path="delegates/edit"
                element={
                  <RequirePermission anyOf={['delegations.submit']}>
                    <DelegationFormPage />
                  </RequirePermission>
                }
              />
              <Route path="weights" element={<VotingWeightsPage />} />
              <Route path=":id" element={<VotingSessionPage />} />
              <Route path=":id/manage" element={<ManageSessionPage />} />
              <Route path=":id/check-in" element={<CheckInPage />} />
            </Route>
            <Route
              path="/statistics"
              element={
                <RequirePermission anyOf={['statistics.view']}>
                  <StatisticsPage />
                </RequirePermission>
              }
            />
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route
              path="/configurations"
              element={
                <RequirePermission anyOf={SETTINGS_PERMISSIONS}>
                  <ConfigurationsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/configurations/:section"
              element={
                <RequirePermission anyOf={SETTINGS_PERMISSIONS}>
                  <ConfigurationsPage />
                </RequirePermission>
              }
            />
            <Route path="*" element={<UnknownPage />} />
          </Route>

          <Route path={`${REHEARSAL_PATH}/*`} element={<LoadRehearsal />} />
        </Routes>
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
