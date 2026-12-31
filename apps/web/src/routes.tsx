import { type ModuleKey, type Permission, REHEARSAL_PATH } from '@ga-app/shared';
import { type ReactNode, Suspense, useEffect } from 'react';
import { type Location, Navigate, Outlet, Route, useParams, useSearchParams } from 'react-router';
import { EditorDialog } from '@/components/layout/editor-route';
import { SETTINGS_PERMISSIONS } from '@/components/layout/navRegistry';
import {
  RequireAuth,
  RequireModuleEnabled,
  RequirePermission,
} from '@/components/layout/RouteGuards';
import { Skeleton } from '@/components/ui/skeleton';
import { AuthErrorPage } from '@/features/auth/AuthErrorPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { LegalLayout } from '@/features/legal/LegalLayout';
import { PracticePeoplePage } from '@/features/rehearsal';
import { IS_REHEARSAL } from '@/lib/basePath';
import {
  AgendaHistoryPage,
  AgendaPage,
  AgendaProjectorPage,
  ArticlePage,
  CalendarEntryPage,
  CalendarPage,
  CheckInPage,
  CheckInProjectorPage,
  ConfigurationsPage,
  DecisionPage,
  DecisionsPage,
  DelegatesPage,
  DelegationFormPage,
  EditArticlePage,
  EditCalendarEntryPage,
  EditDecisionPage,
  EditLegalDocumentPage,
  EditOpportunityPage,
  EditProposalPage,
  EditTopicPage,
  GuestVotePage,
  LegalDocumentPage,
  LegalPage,
  ManageSessionPage,
  NewArticlePage,
  NewCalendarEntryPage,
  NewDecisionPage,
  NewLegalDocumentPage,
  NewOpportunityPage,
  NewProposalPage,
  NewsFront,
  NewsPage,
  NewsSearchPage,
  NewTopicPage,
  NotificationsPage,
  NowPage,
  OldTopicAddress,
  OpportunitiesListPage,
  OpportunityPage,
  OpportunitySearchPage,
  ProfilePage,
  ProjectorPage,
  ProposalPage,
  ProposalsPage,
  QaOverviewPage,
  StartingOrganisationPage,
  StartingOrganisationProjectorPage,
  StatisticsPage,
  TopicPage,
  TopicSearchPage,
  TopicsListPage,
  UsefulLinksPage,
  VotersPage,
  VotingListPage,
  VotingSearchPage,
  VotingSessionPage,
} from './pages';

// Loaded on demand, so a delegate on a phone does not download the administration screens.

/** E-mails sent before news had its own section link to this address. */
function OldArticleAddress() {
  const { id = '' } = useParams();
  return <Navigate to={`/news/${id}`} replace />;
}

/** The name of the page before it had every version. */
function OldAgendaChanges() {
  const [params] = useSearchParams();
  return <Navigate to={`/agenda/history?${params}`} replace />;
}

/** Signing in can lead to an address of the practice GA, which is another load of this app. */
function LoadRehearsal() {
  useEffect(() => window.location.reload(), []);
  return null;
}

export const signedIn = (page: ReactNode) => <RequireAuth>{page}</RequireAuth>;

const inModule = (moduleKey: ModuleKey, page: ReactNode) => (
  <RequireModuleEnabled moduleKey={moduleKey}>{page}</RequireModuleEnabled>
);

const allowed = (anyOf: readonly Permission[], page: ReactNode) => (
  <RequirePermission anyOf={anyOf}>{page}</RequirePermission>
);

/** Forms: above the page they were opened from, or a page of their own after a reload. */
export const editorRoutes = [
  {
    path: '/topics/new',
    element: inModule('topics', allowed(['topics.manage'], <NewTopicPage />)),
  },
  {
    path: '/topics/:id/edit',
    element: inModule('topics', allowed(['topics.manage'], <EditTopicPage />)),
  },
  {
    path: '/proposals/new',
    element: inModule('proposals', allowed(['proposals.submit'], <NewProposalPage />)),
  },
  {
    path: '/proposals/:id/edit',
    element: inModule('proposals', <EditProposalPage />),
  },
  {
    path: '/opportunities/new',
    element: inModule('opportunities', <NewOpportunityPage />),
  },
  {
    path: '/opportunities/:id/edit',
    element: inModule('opportunities', <EditOpportunityPage />),
  },
  { path: '/news/new', element: <NewArticlePage /> },
  { path: '/news/:id/edit', element: <EditArticlePage /> },
  {
    path: '/decisions/new',
    element: allowed(['decisions.manage'], <NewDecisionPage />),
  },
  {
    path: '/decisions/:id/edit',
    element: allowed(['decisions.manage'], <EditDecisionPage />),
  },
  { path: '/legal/new', element: <NewLegalDocumentPage /> },
  { path: '/legal/:id/edit', element: <EditLegalDocumentPage /> },
  { path: '/calendar/new', element: <NewCalendarEntryPage /> },
  { path: '/calendar/:id/edit', element: <EditCalendarEntryPage /> },
  {
    path: '/voting/delegates/edit',
    element: inModule('voting', allowed(['delegations.submit'], <DelegationFormPage />)),
  },
];

/** Also for somebody who is not signed in. */
export const openRoutes = (
  <>
    <Route path="/auth" element={IS_REHEARSAL ? <PracticePeoplePage /> : <LoginPage />} />
    <Route path="/login" element={<Navigate to="/auth" replace />} />
    <Route path="/auth/restricted" element={<AuthErrorPage defaultCode="LOGIN_RESTRICTED" />} />
    <Route path="/vote/:sessionId" element={inModule('voting', <GuestVotePage />)} />
    <Route path="/auth/error" element={<AuthErrorPage />} />
    <Route path="/legal" element={<LegalLayout />}>
      <Route index element={<LegalPage />} />
      <Route path=":id" element={<LegalDocumentPage />} />
    </Route>
    <Route path={`${REHEARSAL_PATH}/*`} element={<LoadRehearsal />} />
  </>
);

/** One screen without the menu, for the beamer. */
export const projectorRoutes = (
  <>
    <Route path="/topics/:id/projector" element={signedIn(inModule('topics', <ProjectorPage />))} />
    <Route path="/topics/:id/live/projector" element={<OldTopicAddress />} />
    <Route
      path="/agenda/projector"
      element={signedIn(inModule('agenda', <AgendaProjectorPage />))}
    />
    <Route
      path="/voting/:id/projector"
      element={signedIn(inModule('voting', <CheckInProjectorPage />))}
    />
    <Route
      path="/voting/starting-country/projector"
      element={signedIn(inModule('voting', <StartingOrganisationProjectorPage />))}
    />
  </>
);

/** Something to read in a window, above the page where somebody chose it. */
export const readingRoutes = [{ path: '/news/:id', element: <ArticlePage /> }];

const NEWS: Location = { pathname: '/news', search: '', hash: '', state: null, key: 'news' };

/** What is there to read and to know. */
export const informationRoutes = (
  <>
    <Route path="/dashboard" element={<DashboardPage />} />
    <Route path="/links" element={<UsefulLinksPage />} />
    <Route path="/calendar" element={<CalendarPage />} />
    {/* Pages before, and now windows over the calendar. */}
    <Route path="/calendar/subscribe" element={<Navigate to="/calendar?connect=mine" replace />} />
    <Route path="/calendar/google" element={<Navigate to="/calendar?connect=app" replace />} />
    <Route path="/calendar/:id" element={<CalendarEntryPage />} />
    <Route path="/news" element={<NewsPage />} />
    <Route path="/news/search" element={<NewsSearchPage />} />
    <Route
      path="/news/:id"
      element={
        <>
          <NewsFront />
          <EditorDialog background={NEWS} isReading>
            <Suspense fallback={<Skeleton className="h-24 w-full" />}>
              <ArticlePage />
            </Suspense>
          </EditorDialog>
        </>
      }
    />
    <Route path="/communications/:id" element={<OldArticleAddress />} />
  </>
);

/** The work of the assembly. Each part can be switched off. */
export const assemblyRoutes = (
  <>
    <Route path="/now" element={inModule('agenda', <NowPage />)} />
    <Route path="/agenda" element={inModule('agenda', <AgendaPage />)} />
    <Route path="/agenda/plenary" element={<Navigate to="/now" replace />} />
    <Route path="/agenda/history" element={inModule('agenda', <AgendaHistoryPage />)} />
    <Route path="/agenda/changes" element={<OldAgendaChanges />} />
    <Route path="/proposals" element={inModule('proposals', <Outlet />)}>
      <Route index element={<ProposalsPage />} />
      <Route path=":id" element={<ProposalPage />} />
    </Route>
    <Route path="/decisions" element={<DecisionsPage />} />
    <Route path="/decisions/:id" element={<DecisionPage />} />
    <Route path="/topics" element={inModule('topics', <Outlet />)}>
      <Route index element={<TopicsListPage />} />
      <Route path="search" element={<TopicSearchPage />} />
      <Route path="overview" element={<QaOverviewPage />} />
      <Route path=":id" element={<TopicPage />} />
      <Route path=":id/standard" element={<OldTopicAddress />} />
      <Route path=":id/live" element={<OldTopicAddress />} />
    </Route>
    <Route path="/opportunities" element={inModule('opportunities', <Outlet />)}>
      <Route index element={<OpportunitiesListPage />} />
      <Route path="search" element={<OpportunitySearchPage />} />
      <Route path=":id" element={<OpportunityPage />} />
    </Route>
    <Route
      path="/voting/starting-country"
      element={inModule('voting', <StartingOrganisationPage />)}
    />
    <Route path="/voting" element={inModule('voting', <Outlet />)}>
      <Route index element={<VotingListPage />} />
      <Route path="search" element={<VotingSearchPage />} />
      <Route path="delegates" element={<DelegatesPage />} />
      <Route path="voters" element={allowed(['voting.view'], <VotersPage />)} />
      <Route path=":id" element={<VotingSessionPage />} />
      <Route path=":id/manage" element={<ManageSessionPage />} />
      <Route path=":id/check-in" element={<CheckInPage />} />
    </Route>
  </>
);

/** Of one person, and of those who run the app. */
export const ownRoutes = (
  <>
    <Route path="/statistics" element={allowed(['statistics.view'], <StatisticsPage />)} />
    <Route path="/notifications" element={<NotificationsPage />} />
    <Route path="/profile" element={<ProfilePage />} />
    <Route path="/configurations" element={allowed(SETTINGS_PERMISSIONS, <ConfigurationsPage />)} />
    <Route
      path="/configurations/:section"
      element={allowed(SETTINGS_PERMISSIONS, <ConfigurationsPage />)}
    />
  </>
);
