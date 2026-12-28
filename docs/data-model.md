# Data model

How the data of the app is organised. Read it before you change the database, or when you look for where something is stored.

`apps/api/prisma/schema.prisma` has every table and field, with comments. This page has what you cannot see there at a glance: which tables belong together, and which rules they follow. What each feature does with its data is in [architecture.md](./architecture.md), and how long personal data stays in [data-protection.md](./data-protection.md#what-the-app-stores).

**To look at the data on your own computer**, run `pnpm --filter @ga-app/api exec prisma studio` after the [setup](../CONTRIBUTING.md#1-prerequisites--local-setup). It opens the tables in your browser.

## The big picture

Almost everything hangs on an **event** (an assembly) and on the **people** who take part.

```mermaid
flowchart TD
  People["People and rights<br/>User, PermissionRole"]
  Organisations["National Organisations<br/>and their delegates"]
  Event(["Event<br/>GaEvent"])
  Topics["Topics, questions<br/>and the live wall"]
  Plenary["Agenda, speakers<br/>and proposals"]
  Voting["Votes and roll calls"]
  News["News and calendar"]
  Calls["Calls and applications"]

  Event --> Topics
  Event --> Plenary
  Event --> Voting
  Event --> News
  Event --> Organisations
  People --> Organisations
  Organisations -. "seats and weights are copied" .-> Voting
  Plenary -- "is decided in" --> Voting
  Calls -- "an application can become" --> Topics
```

The names on this page are those of the models in the schema. In the database, the table of `VotingTicket` is called `voting_tickets`, and its field `votedAt` is `voted_at`.

How to read the diagrams below: `||` is exactly one, `|o` is none or one, and `o{` is any number. They leave out most fields, and most links to `User`, because nearly every table has one.

## People and rights

```mermaid
erDiagram
  User ||--o{ Session : "is signed in with"
  User ||--o{ PermissionRoleMember : "is"
  PermissionRole ||--o{ PermissionRoleMember : "has"
```

| Model                                    | What it holds                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `User`                                   | A person who signed in, or whom the team already gave a role or a seat. ESN Accounts fills in the name at the first login |
| `Session`                                | One browser that is signed in                                                                                             |
| `PermissionRole`, `PermissionRoleMember` | A set of permissions, and who has it                                                                                      |

- The `id` of a user is the username of ESN Accounts in small letters.
- The `id` of a session is a hash of what is in the cookie. Somebody who reads the database cannot sign in with it.
- The section and country are only text, as ESN Accounts wrote them. There is no link from `User` to `NationalOrganisation`: `findOwnOrganisation` compares the start of the section code, and otherwise the country.
- What somebody may do in total is not stored. It is worked out on each request, from their roles: see [Permissions](./architecture.md#permissions).

## National Organisations and delegates

```mermaid
erDiagram
  GaEvent ||--o{ Delegation : "has"
  NationalOrganisation ||--o{ Delegation : "registers"
  NationalOrganisation |o--o{ Delegation : "votes for another"
  Delegation ||--o{ DelegationMember : "has delegates"
  User ||--o{ DelegationMember : "is"
  Region ||--o{ RegionOrganisation : "has"
  Region ||--o{ RegionCoordinator : "has"
  User ||--o{ RegionCoordinator : "is"
  GaEvent ||--o| PublishedVotingWeights : "has"
  GaEvent ||--o{ StartingOrganisationPick : "has"
```

| Model                                               | What it holds                                                                       |
| --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `NationalOrganisation`                              | The list of members of the association, with what their voting weight depends on    |
| `Delegation`, `DelegationMember`                    | Who represents one organisation at one event, and who casts its vote                |
| `Region`, `RegionOrganisation`, `RegionCoordinator` | Which organisations are supported together, and who may look at their registrations |
| `PublishedVotingWeights`                            | The weights of all organisations as they were published for one event               |
| `StartingOrganisationPick`                          | Which organisation is called first. The newest one counts                           |

- An organisation has at most one `Delegation` for each event. It names at most one voter: its own delegate, another organisation, or one person. A proxy only counts when `proxyAnswer` is `ACCEPTED`.
- `RegionOrganisation` holds only the code of an organisation, such as BE, so that a country can be in a region before it is in the list.
- The weights and the picks are **copies** of the list. A later change of an organisation does not change them.

## Voting

```mermaid
erDiagram
  GaEvent |o--o{ VotingSession : "has"
  VotingSession ||--o{ VotingBallot : "asks"
  VotingBallot ||--o{ VotingOption : "has"
  VotingSession ||--o{ VotingTicket : "has seats"
  User |o--o{ VotingTicket : "holds"
  VotingTicket ||--o{ TicketHolderChange : "went to another person"
  VotingOption ||--o| VotingResult : "has a total"
  VotingOption ||--o{ VotingPublicChoice : "was chosen in"
  VotingTicket ||--o{ VotingPublicChoice : "chose, only if not secret"
```

| Model                              | What it holds                                                                           |
| ---------------------------------- | --------------------------------------------------------------------------------------- |
| `VotingSession`                    | A vote, or a roll call: when it is open, and which rules it follows                     |
| `VotingBallot`, `VotingOption`     | A question, and the answers to choose from                                              |
| `VotingTicket`                     | A seat, with its weight, who holds it, and when it voted or was checked in              |
| `TicketHolderChange`               | Every time that a seat went to somebody else                                            |
| `VotingResult`                     | The total weight of one option. Nothing else                                            |
| `VotingPublicChoice`               | What a seat chose, in a public vote, or in a show of hands that was noted for each seat |
| `VotingScrutineer`, `VotingHelper` | Who watches over one vote, or has a role in that vote only                              |

- **`VotingResult` has no link to a voter, on purpose.** In a secret vote, `VotingTicket` tells _that_ a seat voted and `VotingResult` how much each option got, and nothing connects the two. Never add a person, a seat or a time to `VotingResult`. A test compares its columns with a fixed list. PostgreSQL leaves a trace of its own, which the app erases afterwards: see [Voting](./architecture.md#voting).
- `VotingPublicChoice` is never written for a secret vote.
- A seat can vote once, because `votedAt` is filled in only while it is empty. `idempotencyKey` recognises a second try of the same vote.
- Weights are whole numbers, and totals are `BigInt`. Never store a percentage or a rounded weight.
- `VotingBallot.majority` and `appliedQuorum` are copies of the rules. A new setting changes `majority` only in votes that did not start and are not published, so it does not change an old result.
- A seat has no link to an organisation or a delegation. When the voter list is filled from the published weights, `voterIdentifier` gets the code of the organisation, and the app compares that. A later change in a delegation does not move a seat by itself.

## The plenary

```mermaid
erDiagram
  GaEvent ||--o| Agenda : "has"
  GaEvent ||--o{ AgendaItem : "has"
  Agenda |o--o| AgendaItem : "is now at"
  AgendaItem ||--o{ SpeakerRequest : "has"
  GaEvent ||--o{ Motion : "has"
  AgendaItem |o--o{ Motion : "was made during"
  Motion ||--o{ MotionObjection : "has"
  GaEvent ||--o{ AgendaPublication : "has"
  GaEvent ||--o{ AgendaAmendment : "has"
  AgendaItem |o--o{ AgendaAmendment : "is about"
  GaEvent ||--o{ AgendaChange : "has"
  Motion |o--o| AgendaChange : "led to"
  GaEvent ||--o{ Proposal : "has"
  Proposal |o--o{ Proposal : "is amended by"
  Proposal |o--o{ AgendaItem : "is discussed in"
  VotingSession |o--o{ AgendaItem : "belongs to"
  VotingSession |o--o{ Motion : "decides"
  VotingSession |o--o{ Proposal : "decides"
```

| Model                       | What it holds                                                              |
| --------------------------- | -------------------------------------------------------------------------- |
| `Agenda`                    | What the plenary of one event is doing now                                 |
| `AgendaItem`                | One point on the programme. It can point to a proposal, a topic and a vote |
| `SpeakerRequest`            | Somebody who waits for the floor, has it, or had it                        |
| `Motion`, `MotionObjection` | A point of order, and who objects                                          |
| `AgendaPublication`         | The provisional or the final agenda, as the team sent it out               |
| `AgendaAmendment`           | What somebody wants to change about the provisional agenda, and the answer |
| `AgendaChange`              | The agenda as it was before the assembly changed it                        |
| `Proposal`                  | A proposal, or with a `parentId` an amendment to it                        |
| `PastDecision`              | A decision from before the app, entered or imported by the team            |

- `Agenda` has the `id` of its event as its own, so there can be only one for each event.
- `AgendaPublication` has a **copy** of the items too, and is never changed. A correction is a new publication. An event that has one cannot be deleted.
- `AgendaChange` has a **copy** of the items, made when the chair takes up the motion. `adoptedAt` is empty until the assembly adopts it. The new agenda is not stored: it is the copy of the next change, or else the agenda as it is now.
- The register of decisions and the draft minutes have no table. They are put together from these tables and the votes on each request.

## Topics, questions and the live wall

```mermaid
erDiagram
  Category ||--o{ Topic : "groups"
  GaEvent ||--o{ Topic : "has"
  Topic ||--o{ TopicSubject : "is about"
  Topic ||--o{ Question : "has"
  Question ||--o{ Answer : "has"
  Topic ||--o{ LiveMessage : "has"
  Question |o--o{ LiveMessage : "already answered"
  LiveMessage ||--o{ LiveMessageReport : "is reported in"
```

| Model                                               | What it holds                                                                      |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `Topic`, `Category`                                 | Something to ask about. Its `type` says if it has written questions or a live wall |
| `TopicSubject`                                      | The people, sections or countries that a topic is about                            |
| `RelatedTopic`, `TopicAttachment`                   | Links between two topics, and the documents of a topic                             |
| `Question`, `Answer`                                | Written questions and answers                                                      |
| `LiveMessage`, `LiveMessageReport`                  | What people post on the live wall, and reports that it was answered already        |
| `QuestionUpvote`, `AnswerClap`, `LiveMessageUpvote` | One row for each person who reacted. The number is counted, not stored             |
| `UserDraft`                                         | A question or answer that somebody has not sent yet                                |

- **`LiveMessage` has its author also when it is anonymous**, so that a moderator can block somebody. Never send `authorUserId` of an anonymous message to a browser: see [Anonymous messages](./architecture.md#anonymous-messages).

## Calls and applications

```mermaid
erDiagram
  Opportunity ||--o{ OpportunityManager : "is managed by"
  Opportunity ||--o{ Application : "gets"
  User ||--o{ Application : "sends"
  Application ||--o{ ApplicationAttachment : "has"
  MediaFile ||--o{ ApplicationAttachment : "is"
  Topic |o--o{ Application : "was made from"
```

| Model                                  | What it holds                                            |
| -------------------------------------- | -------------------------------------------------------- |
| `Opportunity`, `OpportunityAttachment` | A call, and its documents                                |
| `OpportunityManager`                   | Who may see and review the applications of this call     |
| `Application`, `ApplicationAttachment` | One application by one person, and the documents with it |

- A person can apply once for each call.
- When an application becomes a topic, its documents are copied. The copy has `copyOfId` and disappears together with the original.

## News and calendar

```mermaid
erDiagram
  GaEvent |o--o{ Communication : "has"
  GaEvent |o--o{ CalendarEntry : "has"
  CalendarEntry ||--o{ CalendarLink : "is about"
  GoogleCalendar ||--o{ GoogleCalendarEvent : "has"
```

| Model                                   | What it holds                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Communication`                         | A news article                                                                             |
| `CalendarEntry`, `CalendarLink`         | A date that the team wrote, and what it is about: a call, topic, proposal, vote or article |
| `GoogleCalendar`, `GoogleCalendarEvent` | A linked calendar, and a copy of its events                                                |
| `CalendarSubscription`                  | The personal address to read the calendar in another app                                   |
| `UsefulLink`                            | A link on the page Home                                                                    |

- Dates that follow from something else, such as the last day for proposals, are not stored: see [Calendar](./architecture.md#calendar).

## Everything around it

| Model                    | What it holds                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `AppConfiguration`       | All settings, in one row                                                                                        |
| `EmailTemplate`          | The text of each kind of e-mail, for each language                                                              |
| `LegalDocument`          | Texts that people can read without signing in, such as the privacy policy                                       |
| `MediaFile`              | What we know about an uploaded file. The file itself is on the disk                                             |
| `DocumentSeal`           | The key and certificate that seal a signed delegation, in one row. The key is encrypted                         |
| `Badge`, `UserBadge`     | The badges, and who has them                                                                                    |
| `Follow`, `Notification` | What somebody follows, and the lines behind the bell                                                            |
| `PushDevice`, `PushKeys` | Devices that get notifications, and the keys to send them                                                       |
| `StatisticEntry`         | That somebody read something, with a code instead of a person                                                   |
| `ActivityLogEntry`       | Who changed what. A trigger in the database refuses changes: see [Activity log](./architecture.md#activity-log) |

Two groups of tables are not in the schema: `_prisma_migrations` remembers which migrations ran, and everything in the PostgreSQL schema `pgboss` belongs to the [background jobs](./architecture.md#background-jobs). Do not change them by hand. A rehearsal has all tables once more, [in a database of its own](./architecture.md#rehearsal).

## Rules for every table

- **Times** are stored with a time zone (`@db.Timestamptz(3)`). A day without a time, such as the first day of an assembly, is `@db.Date`.
- **What happened is a time and not a yes or no**, wherever we can: `archivedAt`, `closedAt` and `votedAt` are empty until it did. So you also know when.
- **The clock of the server decides what is open or published**, from the times in the row. So `closedAt` can still be empty while something is closed already: see [Drafts and planned moments](./architecture.md#drafts-and-planned-moments).
- **What happens when something is deleted** is in the schema as `onDelete`:
  - `Cascade`: it goes too. The questions of a topic, the seats of a vote.
  - `SetNull`: it stays without the link. An agenda item whose vote is gone.
  - `Restrict`: the database refuses. An event that still has votes, topics or proposals.
- **When somebody leaves**, their posts and proposals move to a made-up user "Former member" (`FORMER_MEMBER_ID`), and the rest is deleted or loses the name. This is in `removeMember` in `apps/api/src/features/users/repository.ts`. Look there when you add a link to `User`.
- **`Json` fields** hold something that is always read as a whole, such as the rules of a vote. The database does not check what is in them, so give the content a Zod schema in `packages/shared`.
- **Links without a guard.** `Follow` and `Notification` can be about many kinds of things, and an `ActivityLogEntry` has to stay when the thing is gone. So these have an `id` as plain text, and the database does not notice when it leads nowhere. Pictures inside a text work like that too.

## What Prisma does not know

A few things are only in the migrations (`apps/api/prisma/migrations`), because the schema cannot describe them:

- **checks**, such as that a weight is between 1 and 999999, that a delegation names one voter at most, and that a calendar link is about exactly one thing;
- **special indexes**, such as the one that allows one unread notification about the same thing, and the one that refuses two seats with the same name in a vote;
- **the search**: PostgreSQL fills `search_vector` itself in topics, questions, calls and news;
- **the trigger** that protects the activity log.

## To change the database

1. Change `schema.prisma`. Write a comment with `///` for what the name does not say.
2. Let Prisma write the migration, without running it:

   ```bash
   pnpm --filter @ga-app/api exec prisma migrate dev --create-only --name my_change
   ```

3. **Take out the lines about `search_vector`.** Prisma does not understand those columns, and each time it wants to drop their indexes (`DROP INDEX ... search_vector_gin_idx`) and their default. With these lines the migration fails.
4. Give the folder the next free number, such as `0123_my_change`, because they run in the order of their names. Look at the open pull requests too, so that two do not take the same number.
5. Read the SQL. What happens to the rows that are there already?
6. Run `pnpm db:migrate` and `pnpm db:generate`, and then the tests. For a new table, `schema-and-seed.integration.test.ts` expects the new number of tables.
7. If it holds personal data, follow [Old personal data](./architecture.md#old-personal-data) and update the tables in [data-protection.md](./data-protection.md#what-the-app-stores).
8. Change this page when a table comes, goes or gets another meaning. `pnpm lint:docs` finds names that are gone, but not a table that is missing here, and it does not read the diagrams.

A migration that was released never changes again. A change of the database always needs a review by a person.
