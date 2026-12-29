import { lazyPage } from '@/lib/lazyPage';

// Loaded on demand, so a delegate on a phone does not download the administration screens.
export const ProfilePage = lazyPage(() => import('@/features/profile/ProfilePage'), 'ProfilePage');
export const ConfigurationsPage = lazyPage(
  () => import('@/features/configurations/ConfigurationsPage'),
  'ConfigurationsPage',
);
export const CheckInPage = lazyPage(() => import('@/features/voting/CheckInPage'), 'CheckInPage');
export const GuestVotePage = lazyPage(
  () => import('@/features/voting/GuestVotePage'),
  'GuestVotePage',
);
export const ManageSessionPage = lazyPage(
  () => import('@/features/voting/manage/ManageSessionPage'),
  'ManageSessionPage',
);
export const StartingOrganisationPage = lazyPage(
  () => import('@/features/starting-organisation/StartingOrganisationPage'),
  'StartingOrganisationPage',
);
export const StartingOrganisationProjectorPage = lazyPage(
  () => import('@/features/starting-organisation/StartingOrganisationProjectorPage'),
  'StartingOrganisationProjectorPage',
);
export const VotingListPage = lazyPage(
  () => import('@/features/voting/VotingListPage'),
  'VotingListPage',
);
export const VotingSearchPage = lazyPage(
  () => import('@/features/voting/VotingSearchPage'),
  'VotingSearchPage',
);
export const VotingSessionPage = lazyPage(
  () => import('@/features/voting/VotingSessionPage'),
  'VotingSessionPage',
);
export const CheckInProjectorPage = lazyPage(
  () => import('@/features/voting/manage/CheckInProjectorPage'),
  'CheckInProjectorPage',
);
export const VotingWeightsPage = lazyPage(
  () => import('@/features/voting/weights/VotingWeightsPage'),
  'VotingWeightsPage',
);
export const NowPage = lazyPage(() => import('@/features/agenda/NowPage'), 'NowPage');
export const DelegatesPage = lazyPage(
  () => import('@/features/delegations/DelegatesPage'),
  'DelegatesPage',
);
export const DelegationFormPage = lazyPage(
  () => import('@/features/delegations/DelegationFormPage'),
  'DelegationFormPage',
);
export const AgendaChangesPage = lazyPage(
  () => import('@/features/agenda/AgendaChangesPage'),
  'AgendaChangesPage',
);
export const AgendaPage = lazyPage(() => import('@/features/agenda/AgendaPage'), 'AgendaPage');
export const AgendaProjectorPage = lazyPage(
  () => import('@/features/agenda/AgendaProjectorPage'),
  'AgendaProjectorPage',
);
export const ProposalsPage = lazyPage(
  () => import('@/features/proposals/ProposalsPage'),
  'ProposalsPage',
);
export const ProposalPage = lazyPage(
  () => import('@/features/proposals/ProposalPage'),
  'ProposalPage',
);
export const NewProposalPage = lazyPage(
  () => import('@/features/proposals/ProposalFormPage'),
  'NewProposalPage',
);
export const EditProposalPage = lazyPage(
  () => import('@/features/proposals/ProposalFormPage'),
  'EditProposalPage',
);
export const NotificationsPage = lazyPage(
  () => import('@/features/notifications/NotificationsPage'),
  'NotificationsPage',
);
export const DecisionsPage = lazyPage(
  () => import('@/features/decisions/DecisionsPage'),
  'DecisionsPage',
);
export const DecisionPage = lazyPage(
  () => import('@/features/decisions/DecisionPage'),
  'DecisionPage',
);
export const NewDecisionPage = lazyPage(
  () => import('@/features/decisions/DecisionFormPage'),
  'NewDecisionPage',
);
export const EditDecisionPage = lazyPage(
  () => import('@/features/decisions/DecisionFormPage'),
  'EditDecisionPage',
);
export const TopicsListPage = lazyPage(
  () => import('@/features/topics/TopicsListPage'),
  'TopicsListPage',
);
export const TopicSearchPage = lazyPage(
  () => import('@/features/topics/TopicSearchPage'),
  'TopicSearchPage',
);
export const QaOverviewPage = lazyPage(
  () => import('@/features/topics/QaOverviewPage'),
  'QaOverviewPage',
);
export const TopicRedirectPage = lazyPage(
  () => import('@/features/topics/TopicRedirectPage'),
  'TopicRedirectPage',
);
export const StandardTopicPage = lazyPage(
  () => import('@/features/topics/standard/StandardTopicPage'),
  'StandardTopicPage',
);
export const LiveTopicPage = lazyPage(
  () => import('@/features/topics/live/LiveTopicPage'),
  'LiveTopicPage',
);
export const ProjectorPage = lazyPage(
  () => import('@/features/topics/live/ProjectorPage'),
  'ProjectorPage',
);
export const NewTopicPage = lazyPage(
  () => import('@/features/topics/edit/TopicFormPage'),
  'NewTopicPage',
);
export const EditTopicPage = lazyPage(
  () => import('@/features/topics/edit/TopicFormPage'),
  'EditTopicPage',
);
export const OpportunitiesListPage = lazyPage(
  () => import('@/features/opportunities/OpportunitiesListPage'),
  'OpportunitiesListPage',
);
export const OpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityPage'),
  'OpportunityPage',
);
export const OpportunitySearchPage = lazyPage(
  () => import('@/features/opportunities/OpportunitySearchPage'),
  'OpportunitySearchPage',
);
export const NewOpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityFormPage'),
  'NewOpportunityPage',
);
export const EditOpportunityPage = lazyPage(
  () => import('@/features/opportunities/OpportunityFormPage'),
  'EditOpportunityPage',
);
export const StatisticsPage = lazyPage(
  () => import('@/features/statistics/StatisticsPage'),
  'StatisticsPage',
);
export const UsefulLinksPage = lazyPage(
  () => import('@/features/dashboard/UsefulLinksPage'),
  'UsefulLinksPage',
);
export const LegalPage = lazyPage(() => import('@/features/legal/LegalPage'), 'LegalPage');
export const LegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentPage'),
  'LegalDocumentPage',
);
export const NewLegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentFormPage'),
  'NewLegalDocumentPage',
);
export const EditLegalDocumentPage = lazyPage(
  () => import('@/features/legal/LegalDocumentFormPage'),
  'EditLegalDocumentPage',
);
export const CalendarPage = lazyPage(
  () => import('@/features/calendar/CalendarPage'),
  'CalendarPage',
);
export const CalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarEntryPage'),
  'CalendarEntryPage',
);
export const NewCalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarFormPage'),
  'NewCalendarEntryPage',
);
export const EditCalendarEntryPage = lazyPage(
  () => import('@/features/calendar/CalendarFormPage'),
  'EditCalendarEntryPage',
);
export const NewsPage = lazyPage(() => import('@/features/news/NewsPage'), 'NewsPage');
export const NewsFront = lazyPage(() => import('@/features/news/NewsPage'), 'NewsFront');
export const ArticlePage = lazyPage(() => import('@/features/news/ArticlePage'), 'ArticlePage');
export const NewsSearchPage = lazyPage(
  () => import('@/features/news/NewsSearchPage'),
  'NewsSearchPage',
);
export const NewArticlePage = lazyPage(
  () => import('@/features/news/ArticleFormPage'),
  'NewArticlePage',
);
export const EditArticlePage = lazyPage(
  () => import('@/features/news/ArticleFormPage'),
  'EditArticlePage',
);
