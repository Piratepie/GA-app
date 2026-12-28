# Architecture

One Node process serves the API, the web app and the background jobs. PostgreSQL holds all data, and uploaded files are on a volume. Caddy sits in front for HTTPS. There is one installation per organisation, so no data is shared between organisations.

```text
browser ── HTTPS ── Caddy ── app (Hono) ──┬── PostgreSQL 18  (data, login sessions, job queue)
                                          ├── /data/files    (uploads)
                                          ├── SMTP server
                                          └── ESN Accounts   (CAS and OAuth login)
```

What each of these parts does and why we chose it is in [tech-stack.md](./tech-stack.md), and the tables are in [data-model.md](./data-model.md).

**Run one app container.** Live updates go through memory (`core/realtime/hub.ts`) and so do rate limits, so a second container would miss events. One process handles a large assembly: see [load-tests](../load-tests/README.md).

## Words in the code

Some things have another name in the code than on the screen:

| In the code      | On the screen and in the Statutes                                    |
| ---------------- | -------------------------------------------------------------------- |
| `VotingSession`  | A vote, with one or more questions. A roll call is one too           |
| `VotingBallot`   | One question in a vote, with its options                             |
| `VotingTicket`   | A seat: the right to vote once, with a weight. Its holder can change |
| `Session`        | Being signed in. In the voting code, `session` is the vote           |
| `Motion`         | A procedural proposal, or point of order                             |
| `Proposal`       | A proposal or amendment that was sent in before a deadline           |
| `SpeakerRequest` | A place on the speakers' list                                        |
| `Communication`  | A news article                                                       |
| `LiveMessage`    | A question or an appreciation on the live wall                       |
| `GaEvent`        | An event, such as an assembly                                        |
| `Opportunity`    | A call: something that members can apply for                         |
| configurations   | Settings                                                             |
| dashboard        | The page Home                                                        |
| module           | A part of the app that administrators can switch off                 |

## A request

`app.ts` puts the middleware and the feature routers together. For each request:

1. The session cookie is looked up in the database, and the user's permissions are read fresh. A ban or a new role works at once.
2. The route's **policy** (`core/permissions/middleware.ts`) decides whether this user may go on, and its **module** whether the feature is switched on.
3. Zod checks the input with a schema from `packages/shared`.
4. `routes.ts` calls `service.ts` (the rules), which calls `repository.ts` (the database).
5. Errors all have the same shape: `{ error: { code, message, details? } }`.

The web app uses the same schemas and types from `packages/shared`.

## Signing in

People sign in through ESN Accounts. There are two ways, and `core/auth/sign-in.ts` is the last step of both:

- **CAS** (`cas-provider.ts`) is always on. It tells the username, section, country and roles.
- **OAuth 2.0 with PKCE** (`oauth-provider.ts`) is on when `OAUTH_CLIENT_ID` and `OAUTH_CLIENT_SECRET` are filled in. See [oauth-login.md](./oauth-login.md).

`oauth-account.ts` decides which account belongs to somebody who comes in with OAuth. The permanent ID of ESN Accounts (`users.oauth_subject`) goes first. Only the first time does it look at the username, and an account with personal data must then also have the same confirmed e-mail address. **Do not make this looser:** whoever is matched to an account gets its permissions and voting seats.

OAuth does not tell the section and country, so what CAS said earlier stays. Its roles have other names, such as `BODY:ga-chair` for `International.agmchair`. The app stores them as they are. The names we know are next to the older ones in `ESN_DEFAULT_ROLE_MAP`. Any other name gives no permissions until an administrator adds it under **Settings > Sign-in & Administrators**.

## Permissions

A **permission** is one thing somebody may do, such as `voting.run`. The list is in `packages/shared/src/permissions/catalog.ts`. A **role** is a set of permissions that administrators put together under **Settings > Team Roles**, so a new team needs no new code.

- Somebody has a role as a member, because of an ESN role, or as a **helper** in one vote only. Roles add up. Administrators have every permission.
- Scrutineers of a vote have all permissions that exist for a single vote (`SESSION_PERMISSIONS`).
- `core/permissions/effective.ts` works out what a user may do, on every request. Routes ask for it with `requirePermission` or `requireSessionPermission`, never for the name of a role.
- The web app gets the result in `user.permissions` and `session.myPermissions`, and hides what somebody cannot do. The server decides.
- Members of the GA Chairing Team are administrators because the team runs the assembly (Statutes 50.3). `core/permissions/administrators.ts` works this out from their ESN role on every request and stores nothing, so it ends with the role. ESN Accounts tells the roles only at login, so they have to sign in again after 30 days. Whoever also has a role in the International Board does not get it. `ga_ct_are_administrators` switches it off. `users.is_admin` is only for administrators who were added by name or through `BOOTSTRAP_ADMIN`, so do not use it alone to ask who is an administrator.
- Somebody with `opportunities.create` becomes a manager of the calls they open, and sees no applications for others. `opportunities.manage` is for all calls.
- Only administrators can change roles and the general settings. Otherwise a role could give itself more.
- The ten ready-made roles come from migrations, the first five from `0005_permission_roles`. They are examples that can be changed or deleted. Only the badges for teams look at who is in one of them (`core/badges/counters.ts`).

**To add a permission:** add it to the catalog, use it in the policy of the routes, add its label and hint under `permissions` in the translation file, and add its routes to `apps/api/tests/invariants/matrix/permissions.ts`.

## Settings

- `PATCH /api/v1/configurations` changes only what was sent, also inside the rules and the role mapping. The people who may do something, the blocked members and the countries and sections that may sign in are changed by name: `{ add, remove }`. So two administrators who save at the same time do not undo each other's work. Whoever takes the last country and section away has to confirm that everybody may sign in (`openLoginConfirmed`).
- A form keeps only what somebody changed and shows it over the saved settings. Do not copy the settings into the state of a form: the copy gets old, and saving it would undo what somebody else did.

## Voting

- A **session** has ballots (questions) and **tickets** (seats). A ticket belongs to a user or a guest and has a weight.
- Casting a vote is one database transaction. It marks the ticket as used only if it was not used yet, then adds the weight to the totals. Fifty identical requests at once still count once, and a retry gets the same receipt.
- For a secret session only the totals are stored, never who chose what.
- PostgreSQL itself stamps each row with the transaction that wrote it, which links a seat to the totals it changed. `features/voting/vote-trails.ts` erases that within about a minute after a secret vote ends, and before one is deleted. Until then, somebody with access to the database could find out who chose what, so keep that access to as few people as possible. Copies of the whole disk made during a vote keep the trace; `backup.sh` does not.
- A session is open or ended by the server clock on each request. No job has to close it.
- "Publish now" and "open for 30 minutes" go to the server like that: `publishedSince: 'now'` and `minutes`. The server fills in the times, so a laptop with a wrong clock cannot shorten a vote. The browser sends a time only when somebody typed one.
- A session cannot be archived or deleted while it is open. Deleting one that may have votes takes an extra step on the screen; it stays possible, because it is the only way to take a guest out of a finished vote.
- A vote can also open by itself (`features/voting/planned-opening.ts`). The plan (`will_start_at`, `will_end_at`) is kept apart from `starts_at` and `ends_at`, because opening also fixes the ballots, the voters, the majorities and the quorum. So this does need a job, which uses the same code as the start button. Starting, extending and stopping by hand always work. Planning a draft also needs `voting.setup`, because opening publishes it.
- A planned vote that cannot open (no ballots, no voters, or less than the shortest duration left after the server was down) stays closed. Whoever planned it, the scrutineers, helpers who may run votes and administrators get a notification. While voting is switched off nothing opens. A missing quorum does not stop it.
- Every organisation makes its own majorities (`packages/shared/src/schemas/majorities.ts`), and each ballot keeps a copy (`voting_ballots.majority`). Saving the settings updates the copies of votes that did not start yet. Starting, publishing and saving ballots lock the row with the settings (`lockMajorities`), so that such a change comes before or after them and never halfway.
- Majorities are calculated with exact fractions in `packages/shared/src/voting`.
- The **quorum** comes from the roll call of the same event in which somebody was checked in last (`features/voting/quorum.ts`). A vote without an event has no quorum to check. Seats are matched by their voter identifier. The app warns but never blocks, because the chair decides. What it was when voting started is stored with the results. Without a quorum, the results, the register of decisions and the draft minutes say so instead of naming a winner (Statutes 33.6), unless some seats were not on the roll call at all.
- Several people represent a National Organisation, and one of them votes. The others see who (`countryVoter`), but not whether that person has voted.
- Guests sign in with a one-time code. Only a hash of it is stored.

## National Organisations

- The list is under **Settings > National Organisations** and has the two values that a voting weight depends on: the number of Sections and the right to vote.
- `code` is what section codes start with, such as `BE`. `findOwnOrganisation` in `packages/shared` finds the organisation of a member with it.
- Everybody signed in can read the list. Changing it needs the permission `organisations.manage`.

## Starting country

- For each event, one National Organisation with the right to vote is picked at random. Quorum checks, and shows of hands that are counted per seat, list the seats by name from there (`callingOrder` in `packages/shared`). Statutes 38.7(a) ask for this when votes are called out; for the quorum check it is a choice of the GA team. The order never changes a count.
- The server picks (`features/starting-organisation`), and the wheel on `/voting/starting-country` only shows the result. Everybody signed in can watch; `agenda.manage` or `voting.run` is needed to pick.
- A new pick is a new row with a reason. The newest counts, and all of them stay visible, each with the list it was picked from.

## Voting weights

- `calculateVotingWeights` in `packages/shared/src/voting/weights.ts` turns the list into weights. One part of all votes is shared equally and the rest by number of Sections. Both are half in Statutes 38.2; **Settings > Assembly Rules** can change it (`equalVoteShare` in `ga_rules`). With 1/1 everybody has the same weight, and with 0/1 the host fills in the weights as numbers of Sections. The weights are whole numbers with exactly the right proportions, so nothing is rounded before or during a vote. Only percentages on the screen are.
- Publishing stores a copy for one event in `published_voting_weights`. Later changes of the list or the rule do not change it. The dates of Statutes 38.3 are settings in `ga_rules`.
- The voter list of a vote is filled from the published weights of its event. Those seats have the code of the organisation as `voter_identifier`. Filling again updates the weights and keeps the holders, until voting starts. It never removes a seat that is not in the published weights, such as a seat added by hand or of an organisation deleted from the list; the Voters tab warns about those.

## Agenda

- An event has one agenda with items. At most one item is the current one, and each item has its own speakers' list.
- Every change locks the row of the agenda first (`withLockedAgenda`), so two taps or two chairs cannot get in each other's way. The answer is always the whole agenda.
- The order of the speakers' list is worked out when it is read: responses first, then the others, each in the order of asking.
- Whoever asks for the floor chooses a question, a comment or a discussion (`kind`, which does not change the order), and gives a title, and context if they want. Everybody can unfold the context in the list. It opens by itself for the current speaker, also on the projector, so that the presenter can read along. A response, or somebody the chair adds by name, needs neither.
- Somebody can wait with several requests, one for each question. Each has its own place in the order of asking, so requests that follow each other also get the floor after each other. The same title twice is refused, because it is a second tap, and so is a second response. One person can have 10 requests for an item that wait or were covered (`MAX_REQUESTS`), and can still respond when named.
- A question that somebody covered already leaves the list without getting the floor (`covered_by`). The chair and whoever asked it can say so, and have to fill in who covered it. Everybody can see that, and it goes into the draft minutes.
- The chair can reject a question that is in bad faith or not relevant, and has to give a reason (`rejection_reason`). Only whoever asked it and people with `agenda.manage` get to see it, and it stays out of the draft minutes. The chair can reject a covered question too, but cannot just remove a question of somebody else.
- The speaking time counts from the clock of the server, so every screen shows the same.
- The projector shows an open vote with the time left. The number of people who voted appears only when somebody who manages the vote runs the projector, because the server sends all seats only to them. It never shows who voted.
- A **procedural proposal** (point of order) is a `Motion` in the code, because "proposal" already means something else. It goes `WAITING`, `OPEN` (people can object), `VOTING` if needed, then `ADOPTED` or `REJECTED`. The chair can also dismiss it, and its author can withdraw it. The rules are in `features/agenda/motions.ts`.
- Who may make one or object depends on the event: its confirmed delegates (`isConfirmedDelegate` in `core/delegations.ts`) and whoever has `agenda.propose`. The route cannot know that, so `AgendaMotions` checks it.
- The agenda goes out **twice**: first the provisional one, so that people can react, and then the final one. `features/agenda/publications.ts` keeps a copy of each publication with its date, and sends everybody a notification. `agendas.is_published` only says whether members can see the agenda. They always see the agenda as it is now, and `/agenda/changes` compares it with the copies. So an agenda that is visible without a publication has no stage, such as that of a rehearsal.
- While the last publication is the provisional one, people can propose **amendments** (`features/agenda/amendments.ts`), about one item or the whole agenda. These are not the amendments to a proposal. Whoever may make procedural proposals can do it, and also the national boards (`delegations.submit`), because most of them did not register their delegates yet 30 days ahead. Everybody who sees the agenda can read the amendments and the answers. Accepting one does not change the agenda: the team edits the items. An amendment without an answer does not block the final agenda. Without a final agenda, they close when the assembly begins.
- How many days before the assembly each one has to go out is a setting (`gaRules`, with the 30 and 7 days of Statutes 37.5). An organisation without a provisional agenda leaves the first one empty. A deadline only warns the chair, on the agenda and with a notification a week and a day ahead (`features/agenda/jobs.ts`). It never blocks, because a late agenda is better than none.
- Changing the agenda keeps the previous one. When the chair takes up such a motion, `agenda_changes` gets a copy of the items. Adopting it adds the text and the date to that copy; any other end deletes the copy. The new agenda is not stored: it is the copy of the next change, or else the agenda as it is now. So what the chair changes later without a vote also shows under the last change. The other routes keep no versions, and the activity log has every small step.
- One motion is open at a time. It suspends the speakers' list, and whoever was speaking gets that time back.
- A proposal to exclude somebody names a person. Until the chair takes it up only the chair and its author see it. The projector never shows the name.
- The clock times are worked out in the web app (`itemTimes` in `features/agenda/times.ts`). An item starts when it really did (`started_at`), else at the time the chair filled in, else when the item before it ends. So a late agenda moves along by itself, until the next time that was filled in. Once a break has started, its end does not move, because people count on it.
- An agenda of several days has a tab for each day, and opens on the day of the current item, else on today (`agendaDays`). An item without a time belongs to the day of the item before it. The order and the numbers go through all days. A new item with a time goes before the first one that starts later, and so does an item whose new time is out of order.
- An item has a short plain `description`, which also goes into the minutes, and a `context`: rich text with an explanation and links. The chair writes it, and so can whoever submitted the proposal of the item. It has its own route, because the agenda itself is sent to everybody after every change.
- The **live stream** is made elsewhere; the app only shows it. The chair pastes its address (`agendas.stream_url`). `packages/shared/src/stream/player.ts` turns a YouTube or Vimeo address into its player, and any other address becomes a button that opens it. To allow another player, add it there; the content policy follows.

The **Now** page (`/now`, `features/agenda/NowPage.tsx`) is the page to keep open during a plenary, and the chair leads from it. The **Agenda** page is only the programme: read an item, or prepare it. Do not show the same thing on both.

On Now one thing has the frame: a vote (from when it opens until the chair goes on), else an open procedural proposal, else who speaks. Everything else is a closed `Disclosure` row under it. A new part for the plenary is a new row, unless everybody has to act on it at once. To save connections, changes of a vote also arrive on the stream of the agenda of its event, as `voting.updated`. That event has no name or status of the vote, because everybody can listen to the stream.

## Proposals

- An amendment is a proposal with a `parentId`. Its current text is the text of that proposal.
- Status: `SUBMITTED`, then `RETURNED` or `PUBLISHED`, or `WITHDRAWN`. Until it is published, only its submitter and people with `proposals.manage` can see it.
- Deadlines are worked out from the first day of the event and the settings in `app_configurations.ga_rules` (`packages/shared/src/proposals/deadlines.ts`). Without a first day, only the team can submit. People with `proposals.manage` are not held to a deadline.
- A new setting of this kind needs no migration: add it to `GaRulesSchema` and `DEFAULT_GA_RULES`, and to `AssemblyRulesTab.tsx`.
- The app prepares the vote, but does not take over its result. A person records the decision.

## Rehearsal

A rehearsal is a practice GA with made-up people, to train on. It is the same app a second time in the same process (`apps/api/src/rehearsal/host.ts`), with a **database of its own** next to the real one, called `<name>_rehearsal`. So no query, export or statistic of the real app can ever include a practice vote.

- It also has its own files, live updates and session cookie. It has no mail server and no background jobs. Only planned votes need something to open them, which `host.ts` does every ten seconds.
- The web app is opened below `/rehearsal` and then sends its requests to `/rehearsal/api` (`apps/web/src/lib/basePath.ts`). Use `apiUrl` or `lib/api.ts` for every address of the API; a fixed `/api/v1/...` would reach the real app.
- The real app checks on every request whether somebody has `rehearsal.join`. After that they choose a practice person, and the permissions of that person count.
- Starting one copies the settings and permission roles, never people. `sample-ga.ts` fills it through the ordinary API, so the example follows the same rules as a real GA.
- The buttons for the other delegates sign in as the practice people that nobody plays (`practice-service.ts`).
- Starting over drops the database. A restart of the app keeps the rehearsal, but an update with new migrations ends it. The backup leaves it out.

## Draft minutes

- `GET /api/v1/minutes/:eventId` makes a document from the agenda, the speakers' lists, the proposals and the votes of one event. Nothing is stored: a new download has what is known at that moment.
- It is for whoever may lead the agenda. Everything in it is on record already: only votes with published results, and names of voters only for public votes and shows of hands.
- `features/minutes/document.ts` decides what is in it, in blocks such as headings and tables. `core/markdown.ts` writes them as Markdown (the default) and `core/word.ts` as a .docx file (`?format=docx`). For another format, add a writer next to them.
- API features do not import each other, so `app.ts` passes the votes to it (`features/voting/vote-records.ts`).

## Badges

- `AUTOMATIC_BADGES` in `packages/shared` lists the badges the app gives by itself, each with a default goal. `core/badges/counters.ts` says what is counted. A feature calls `badges.awardIfEligible` after somebody did something that counts.
- People with `badges.manage` can change a goal or switch a badge to "only by hand". That is stored in `badges.goal` and `badges.is_automatic`; no goal means the default.
- The team can see who has which badge. So a badge must never depend on something private: taking part in a vote, an anonymous message or an application.

- `MEMBERSHIP_BADGE_IDS` are for being in a team, such as the Audit Commission. They are checked at login and when a permission role is saved. Being in a team is public, and the badge stays afterwards. The two badges for scrutineers also count published votes.

**To add an automatic badge:** add it to `AUTOMATIC_BADGES` and `BUILT_IN_BADGES`, write its counter, call `awardIfEligible`, add its rule under `badges.rules` in the translation file, and draw `apps/web/public/badges/<ID>.svg`.

## Following and notifications

- `deps.notifier` (`core/notifications/notifier.ts`) tells people something: `notify` for people you name, `notifyFollowers` for everybody who follows it. It stores a line for the bell at the top and never fails the action itself.
- The events are in `NOTIFICATION_EVENTS` in `packages/shared`. **For a new one**, add it there and to `notifications.events` in the translation file, and call the notifier.
- **To make something else followable**, add it to `FollowTargetTypeSchema` and `follow-targets.ts`, show `<FollowButton>` on its page, and call `notifier.forget` where it is deleted.
- While a notification is unread, the same event about the same thing only raises its count, so a busy topic is one line.
- A title is read by everybody who gets it. Never put a draft, the author of a message or a vote in it.
- People switch groups off on the page of the bell. After 90 days notifications are deleted.
- **On a phone or laptop while the app is closed** (web push): `core/push/sender.ts` sends the same news to the devices on which somebody switched it on. The browser shows it with `apps/web/public/sw.js`.
  - Google, Apple, Mozilla or Microsoft delivers it. The text is encrypted for the device, so they see when a device gets something, but not what. The server only calls addresses of these four (`core/push/services.ts`).
  - The keys that prove who sends it are made on first use and kept in `push_keys`. Without that table (for example in a new database) everybody has to switch it on again.
  - A device belongs to one person. Signing out removes it, and so does somebody else who opens the app on it.
  - An iPhone or iPad only allows this for an app on the home screen (iOS 16.4 or newer).
  - Administrators switch it off for everybody in **Settings > Parts of the App**.

## Installing the app

People can put the app on their home screen, dock or desktop (`apps/web/public/manifest.webmanifest`). It then opens in its own window. It does not work without internet, because an old copy of a vote or a speakers' list would mislead people.

- `lib/install.ts` knows how this browser installs. Chrome, Edge and Samsung Internet have a window of their own, which they offer after some use. Safari and Firefox on Android need steps, which we show. Other browsers get no hint.
- `InstallHint` is on the home page. It hides while somebody still has to vote, in a rehearsal and in the installed app. Who closes it sees it again after 30 days, or once in the week before an assembly. After three times it stays away. The rules are in `features/install/hint.ts`, and the browser remembers it.
- The hint says something else each time somebody opens the home page: a reason, then a joke, then the next reason. It never changes while somebody reads it. The last line is always the practical one. To add a text, add its name to `texts.ts` and the words to `install.hint` in the translation file. A joke must be clear to somebody who learned English at school, and never about a country or a person.
- `InstallRow` stays available in the profile and on the page of the bell.
- On an iPhone the installed app and Safari do not share what they remember, so Safari cannot see that the app is installed. That is why the steps end with "I have added it".

## Navigation

The menu is the list in `apps/web/src/components/layout/navRegistry.ts`. A phone and a laptop both have room for seven places, "More" included. The items with the lowest `priority` get them, and the others move under **More** by themselves. So a new page only needs an entry with a priority.

## Lists and search

A list first shows only what matters now. Everything else stays within reach, but not in the way. Do the same for a new list:

- `/topics` shows the current assembly (`core/current-event.ts`): the one that is going on, or else the next, or else the last. The agenda, proposals, delegates and voting weights use the same function when nobody chose an event, and `GET /events` gives its answer to the web app as `currentEventId`. Do not make a second rule. `/voting` does the same, and always shows a vote that is open or has no event (`features/voting/mattersNow.ts`), because nobody may miss one.
- `/opportunities` and `/news` show what is current.
- Search, filters and older things of these four are on a page of their own, such as `/topics/search`, with a link below the list.
- On the calendar, the decisions and the overview of questions and answers, the filters are behind a button (`FilterPanel` with `alwaysFolds`).

## News

- In the API and the database an article is a **communication**; people see it as news at `/news`.
- Members see an article from its date on, unless it is a draft. A later date schedules it. Nothing has to run for that: it is checked on each request.
- The e-mail about an article waits until members can read it.
- `news.manage` is enough to write. `dashboard.manage` includes it.

## Calendar

- `calendar_entries` holds what the team writes: events, deadlines and tasks. `calendar_links` connects an entry to calls, topics, proposals, votes and articles, and those pages show it.
- Dates that the app already knows are **not** stored. `apps/api/src/features/calendar/automatic.ts` works them out on each request: the first day of an assembly, the last days for proposals, when calls and topics open and close, and when live topics start. Drafts, archived things and hidden modules stay out.
- An entry for whole days has 00:00 UTC of its first and last day, so it is the same day in every time zone. Everything else is shown in the time zone of the app.
- Members do not get the name of a linked draft. Only people with `calendar.manage` see that it is linked.
- `calendar.manage` is enough to change entries. `dashboard.manage` includes it.

**Linked Google Calendars** (`google_calendars`, `/calendar/google`). Whoever has `calendar.manage` pastes the address in iCal format, and everybody sees the events. The app only reads them.

- `google-address.ts` takes the calendar ID out of what somebody pasted and makes a path at Google from it. The server only calls Google and follows no redirects, so an address cannot lead to something else in its network.
- **A secret address opens the whole calendar.** Never put `google_calendars.path` in an answer, a log, an error or the activity log. To change it, unlink the calendar and link it again.
- A job copies the events every 15 minutes, from a year back to two years ahead, with a row for each time of a repeating event. When Google does not answer, the copy stays for two weeks, and the team gets a warning on the calendar page.
- Google does not say what is a deadline, so the team chooses one label for a whole calendar: event, deadline or to do.
- `ical-worker.ts` reads the file in a thread of its own. A large file would otherwise make a vote wait, and some rules for repeating events never end.
- Private and cancelled events, guests and pictures stay out.
- A practice GA cannot link a calendar.

**The calendar in other calendar apps** (`calendar_subscriptions`, `/calendar/subscribe`). Everybody can get one personal address that Google Calendar, Apple Calendar or Outlook reads again and again.

- Those apps cannot sign in, so **the address is the key**. `core/loggable-path.ts` keeps it out of the log of the app. Caddy can still write it when it cannot reach the app. Whoever stops it and starts again gets a new one.
- The file has what a member without extra rights sees, also for an administrator: no drafts and no names of linked drafts. Reading it does not count in the statistics.
- An address stops for people who may not sign in any more (allowed countries and sections), and for people who have not signed in for a year. It works again after they do.
- Everybody gets the same file, which stays in memory for a minute.
- `feed.ts` writes the file. The titles of automatic dates are in `texts.ts`, because the server cannot use the translation file of the web app; a test checks that they are the same.
- Google decides when it looks again, and that can take a day. The app cannot speed it up.
- A practice GA has no addresses.

## Register of decisions

- `/decisions` lists what every assembly decided, for everybody who is signed in. `features/decisions/register.ts` puts it together on each request, so nothing is stored twice.
- It has every ballot with published results (`features/voting/decisions.ts`, which `app.ts` passes to it), every published proposal with a decision, and what the team entered or imported (`past_decisions`). This is the same rule as for the draft minutes.
- A ballot and a proposal become one entry when the ballot has the name of the proposal, or when both are the only one in that vote. Otherwise the register does not guess and links to the whole vote.
- A ballot with `is_approval` is a yes or no question: its first option adopts the proposal and the second one rejects it (`approvalOutcome` in `packages/shared`). The results, the register and the draft minutes then say "Adopted" or "Rejected". Do not look at the names of the options for this, because a team can write them in its own language.
- Only totals: it never has who voted what, not even for a public vote. The page of the vote has that.
- Somebody with `decisions.manage` can leave out a ballot, such as a test vote, and say what kind of decision it was. These are two columns of `voting_ballots`. They do not change the vote.
- An import is all or nothing. A decision with the same day, assembly and title is skipped.

## Delegates and proxies

- The vote belongs to a National Organisation. For each event it registers its delegates and who casts its vote: its own Voting Delegate, another organisation, or one person (`features/delegations`, Statutes 34.1 and 38.4).
- Status: `SUBMITTED`, then `CONFIRMED` or `RETURNED`. Only what is confirmed counts. A change by the organisation has to be checked again; what the team enters is confirmed at once.
- When a signed letter is needed, the organisation adds one or signs in the app. Until then the registration waits (`isToSign`), and the team cannot confirm it. It does already take up its delegates and proxies, so that nobody finds out at the signature that a proxy is gone; the team can send it back to free them.
- Signing in the app: somebody of the national board says that they are the legal representative and types their name. `features/delegations/signed-letter.ts` makes a PDF of the text they saw, and it becomes the letter. A change of the registration removes the signature.
- `features/delegations/seal.ts` seals that PDF with a key that the app makes itself, so a PDF reader shows later changes. The certificate is not from a known company, so the reader also says that it does not know who made the seal. In European law (eIDAS) this is a simple electronic signature. The app cannot check who the legal representative is, so the team does that before it confirms.
- `packages/shared/src/delegations/voters.ts` works out who casts each vote, and counts proxies per person, also when they come by way of an organisation. Every change locks the row of the event, so two organisations cannot take the last free proxy together.
- A proxy only counts after its holder accepts it, also when the team entered the registration. For a proxy to a person that is the person; for a proxy to an organisation it is somebody of its national board or its Voting Delegate. They get a notification and an e-mail (`askHolder`). `findVoter` finds nobody until they answer, so everything that asks who votes follows by itself. Declining sends the registration back. The answer stays when the organisation changes something else, and goes when it chooses another holder.
- A proxy cannot be passed on. Then nobody can cast that vote, and the app says so.
- Voter lists do not change by themselves. On the Voters tab of a vote or roll call, somebody with `voting.seats` gives the seats to who is confirmed. Seats are matched by the code of the organisation, and each change is in the history of the seat.
- The numbers (3 delegates, 2 proxies, the last day, whether a signed letter or signature is needed) are in `ga_rules`.
- The coordinators of a **region** see the registrations of its National Organisations and who has not registered yet, but cannot change or confirm anything. They do not get the signed letter, or who sent it in, signed it or accepted a proxy. Administrators change the regions under **Settings > Regions** (`features/regions`) and name the coordinators there. A region holds the codes of its organisations, so a country is in the right region as soon as it is added to the list. That is what gives them access, not a permission, because a permission would be for all regions. The role from ESN Accounts cannot do it either: it says that somebody is a Regional Coordinator (`TEAM:rst-rc`), but not of which region.

## Activity log

- `core/activity/middleware.ts` runs around every API route. It looks at the thing before and after, and writes one entry when the request succeeded: who, as what (administrator, with a role, member), what, and which fields changed.
- **For a new route that changes something:** add a line to `ACTIVITY_RULES` in `core/activity/rules.ts`, the action to `packages/shared/src/schemas/activity.ts` and its text to the translation file. If it must not be logged, add it to `NOT_LOGGED` with the reason. A test fails until you did one of the two. A forgotten route that needs extra rights is still logged, without a description.
- **Never logged:** casting a vote and checking in (the vote has its own list), anything about an anonymous message that could point to its author, reactions, drafts and what members read. Opening or exporting applications, voter lists and unpublished results is logged.
- `snapshots.ts` names every field the log may read, so that a secret does not get in by accident. The settings are the exception: they are logged whole.
- Each entry holds a hash of itself and of the one before it. A trigger in the database refuses changes. Somebody with full access to the server can get around the trigger, but then the check under **Settings > Activity Log** fails, or a fingerprint that was saved earlier is no longer found.
- Personal data can still be taken out: the hash covers a salted hash of the name and of the details, so the chain stays valid without them.
- The entry is written after the action. If that fails, the action stands and the next entry says that something is missing.
- Not covered: changes made in the database by hand.

## Live updates

The browser keeps one `EventSource` connection per channel: the user, a topic, a voting session, an agenda or the starting country of an event. An event says what changed, and the browser then fetches or updates that part. After a lost connection everything on screen is fetched again. `lib/useEventSource.ts` keeps trying until it is connected, also after an error page or when no ping arrived for a minute.

Fetching again can fail, for example while the app restarts. What is on the screen then stays, because somebody may be typing. So ask for the data and not for the error: `if (!data) return <NotLoaded error={error} />`. A test checks this. For a whole page use `PageNotLoaded`, which also shows the way back.

## Drafts and planned moments

- **Draft or published:** `publishedSince` is empty for a draft, and in the future for something that publishes itself. Until then only people who manage it can see it.
- **Opening:** a topic or call can be visible before people can ask or apply. `willOpenAt` is the moment it opens by itself, and it counts as closed until then. Opening, closing or archiving by hand forgets the plan. For a live topic it is a choice in the form; otherwise the chair opens it.
- **Closing:** `willCloseAt`.
- **Votes** have the same `publishedSince`. A draft with a planned opening becomes public when it opens. See [Voting](#voting) for opening and closing.
- For topics and calls all of these are checked on each request (`isEntityDraft` and `isEntityClosed` in `packages/shared`), so nothing depends on a job. The job only writes down what happened, once, and tells open screens and followers. After a pause it catches up.
- `core/planned-opening.ts` has the rules for changing a planned opening.

## Background jobs

`pg-boss` runs jobs from PostgreSQL inside the app process: opening planned votes, opening and closing topics and calls, notification e-mails, and a nightly clean-up of old login sessions, drafts, statistics, unused files and old personal data. A deadline is also checked on each request, so a late job never lets something through.

The clean-up deletes an uploaded file after a week when its id is in no other table (`core/files.ts`). It looks in all text columns, so a new feature with files or rich text needs nothing extra. The public copy of a document from an application has `copyOfId` and disappears together with the original.

## Old personal data

`core/personal-data.ts` holds everything about the deletion of old personal data. The nightly clean-up runs it.

- `findOld` says what is old. Applications count from when the call closed or was archived; voter lists from the end of the vote; delegates and proxies from the event, or from their last change if the event has no first day. Seats, weights and who voted stay when the addresses go.
- **Never deleted:** votes, results, public votes, proposals, decisions, published voting weights, topics, questions and answers.
- **No surprise:** when something is about to become old for the first time, administrators get an e-mail and a notification with the date and the numbers, 30 days ahead. `personalDataDeletionFrom` is that date. Postponing moves it three months and asks for a new warning.
- Nothing is deleted from two weeks before the first day of an event until 90 days after it.
- The activity log says how much was deleted, without names.
- **For new personal data:** add it to `findOld`, `TEXTS`, `countOld` and `deleteOld`, unless it has to stay. If it belongs to a person, also add it to `features/users/own-data.ts`, which fills the file behind "Download my data".
- **Accounts nobody uses** go after three years without a login (`features/users/unused-accounts.ts`), 30 days after an e-mail. Their posts move to "Former member", as when an administrator removes a member. Administrators, banned members and people with a seat in a vote that is not over stay.

## Anonymous messages

The app stores who wrote an anonymous live message, so that a moderator can block the author, but never shows it. Every night, `forgetAnonymousAuthors` in `features/topics/jobs.ts` moves the anonymous messages of topics that closed more than 30 days ago to "Former member". After that nobody can find out who wrote them, and the author can no longer be blocked or delete the message. Backups from before that night still have the name.

## Statistics

Visits are stored with a keyed hash instead of a user id. Without `STATS_HMAC_SECRET` nobody can link them to a person. They are removed after three years and a month.

- `/statistics` shows the whole app (`features/statistics/overview-service.ts`), and a dialog shows one item. Both need the permission `statistics.view`.
- **Small groups.** A country or section with fewer than `statisticsSmallestGroup` readers gets no number (**Settings > Privacy**, 3 by default). The page then also leaves out the next smallest if the total would give the number away. The dialog puts the small ones together without their names. The rules are in `features/statistics/privacy.ts`.
- What people do, such as asking questions, is only counted for the whole app. A number per country could tell who wrote an anonymous message.
- Turnout counts seats that voted, only after a vote has ended, and only for people who can see votes.
- **To count something new:** add a value to `StatisticEntityType` with a migration, add it to the schema in `packages/shared`, and call `statistics.recordRead`.

## Tests

| Kind        | Where                                   | What for                                                                                   |
| ----------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| Unit        | next to the code, `apps/api/tests/unit` | rules and calculations                                                                     |
| Integration | `apps/api/tests/integration`            | API with a real PostgreSQL                                                                 |
| Invariants  | `apps/api/tests/invariants`             | every route has a policy and a line for the activity log; every role gets the right answer |
| Browser     | `e2e`                                   | complete flows, accessibility, no third-party requests                                     |
| Load        | `load-tests`                            | 500 people with the Now page open, 100 of them voting                                      |
