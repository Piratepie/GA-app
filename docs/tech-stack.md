# Tech stack

What the app is made of, what each part does here, and why we chose it. Read it to see what you know already and what you still have to learn. How the parts work together is in [architecture.md](./architecture.md).

Exact versions are in the `package.json` of each folder, and those of PostgreSQL and Caddy in `deploy/docker-compose.yml`. A version is named here only when we stay on it on purpose.

## What decided the choices

- **A new team every six months, of students who do this next to their studies.** So we take what many people know already, and as few different things as possible.
- **Every organisation can run its own copy** on one cheap server, without an account at a cloud company.
- **It has to be right during an assembly.** A vote must count exactly once, also when a hundred people vote in the same minute.

## Where to start

The whole app is written in **TypeScript**, and for most changes that and the four in **bold** below are enough: React and TanStack Query for a screen, Hono and Prisma for the server. The rest you can look up when you meet it.

## The web app (`apps/web`)

| What                                         | What it does here                                                             | Why this one                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **React**                                    | Draws the screens                                                             | The one that most students know, with the most examples and answers online                                     |
| **TanStack Query**                           | Gets data from the server, keeps it, and gets it again when something changed | We do not write our own code for loading, errors and refreshing. A live update only has to say what is old     |
| React Router                                 | Shows the right page for an address                                           | The best known one                                                                                             |
| Vite                                         | Starts the web app while you develop, and builds the files for the server     | Fast, and little to set up. The result is plain files. Next.js would need a server of its own                  |
| Tailwind CSS                                 | Colours, spacing and sizes, as classes in the component                       | One set of sizes and colours for the whole app, and no separate style files to search                          |
| Base UI, in the way of shadcn/ui             | Dialogs, tabs and switches that work with a keyboard and a screen reader      | The behaviour comes from Base UI. The look is our own code in `apps/web/src/components/ui`, so you can edit it |
| i18next                                      | Gets every text from the translation file                                     | An organisation can translate the app without touching the code                                                |
| Tiptap                                       | The editor for text with headings, lists and links                            | Gives clean HTML, also when somebody pastes from a document                                                    |
| Recharts, `qrcode.react`, Lucide, Fontsource | Charts, QR codes, icons, and the fonts Lato and Oswald                        | All are part of our own files, so the browser asks no other company for them                                   |

## The server (`apps/api`)

| What                                      | What it does here                                                                     | Why this one                                                                                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js                                   | Runs the API, the background jobs and the live updates, and serves the web app        | The same language as the web app. One process is enough for a large assembly                                                                      |
| **Hono**                                  | Receives each request and sends it to the right function                              | Small, and a route looks like one in Express, which many people know. NestJS has more structure, but far more to learn first                      |
| **Prisma**                                | Reads and writes the database from TypeScript, and changes its tables with migrations | One file, `schema.prisma`, shows the whole database, and a wrong field name is an error before you run anything                                   |
| Zod                                       | Checks everything that comes in                                                       | The web app and the server use the same rules, from `packages/shared`                                                                             |
| `@hono/zod-openapi`                       | Makes a description of the API from the routes, at /api/v1/openapi.json               | It cannot differ from the code, because it is the code                                                                                            |
| Server-Sent Events                        | Tell open screens that something changed                                              | Ordinary HTTP, and only from the server to the browser, which is all we need. WebSockets would be more to build and to break                      |
| pg-boss                                   | Runs jobs at a set time, and sends e-mails again when that failed                     | It keeps its list in PostgreSQL. Most others need a second database, Redis                                                                        |
| Nodemailer, MJML and Handlebars           | Send e-mails, make them look right in every mail program, and fill in names           | SMTP works with every provider. Administrators can edit the texts                                                                                 |
| sharp, sanitize-html                      | Make small versions of pictures, and take dangerous code out of texts                 | Both do one thing that is easy to get wrong yourself                                                                                              |
| LibPDF, PKI.js, DejaVu fonts              | Make the PDF of a delegation that is signed in the app, and seal it                   | LibPDF writes and seals a PDF without a browser or a paid service. PKI.js makes the certificate. The fonts have the letters of all European names |
| ExcelJS, docx, ical.js, `fast-xml-parser` | Read or write Excel, Word and calendar files, and the answer of ESN Accounts          | The same: a known package for a file format                                                                                                       |
| web-push, pino                            | Send notifications to phones, and write the log of the server                         | The usual choices for Node.js                                                                                                                     |

## The database and the files

**PostgreSQL** holds everything except uploaded files. Almost all our data is about how things belong together: a vote has questions, and those have options and seats. PostgreSQL guards those links. It can also do several changes as one, which a vote needs: the seat is used **and** the total goes up, or neither happens. It does our search and the list of jobs too, so there is nothing else to install. [Data model](./data-model.md) explains the tables.

Uploaded files are in a folder on the server. The code for that is behind `StorageAdapter` (`apps/api/src/core/storage/adapter.ts`), so that another place for files can be added later.

## Running it

| What                      | What it does here                                                        | Why this one                                                               |
| ------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Docker and Docker Compose | Start the app, PostgreSQL and Caddy together, the same on every computer | Installing and updating are a few commands, whatever else is on the server |
| Caddy                     | Stands between the internet and the app, and takes care of HTTPS         | It gets and renews the certificate by itself                               |
| GitHub Actions            | Runs all checks for each pull request, and builds the image of the app   | Free for a public repository, and next to the code                         |

## Working on it

| What                         | What it does here                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------- |
| pnpm                         | Installs packages, and lets the apps use `packages/shared` as if it were one             |
| Biome                        | Formats the code and finds common mistakes. One tool instead of both ESLint and Prettier |
| dependency-cruiser           | Fails when one feature reaches into another                                              |
| Vitest, with Testing Library | Unit tests, tests of the API and tests of components                                     |
| fast-check                   | Tries the vote maths with many made-up numbers, also ones that nobody would think of     |
| Testcontainers               | Starts a real PostgreSQL for the tests of the API                                        |
| Playwright, with axe         | Clicks through the app in a real browser, and looks for problems with accessibility      |
| k6                           | Acts like a full plenary, to see if the app stays fast                                   |
| Mailpit and `fake-cas`       | Catch all e-mails, and play ESN Accounts, so that you can develop without real ones      |

What each kind of test is for is in [architecture.md](./architecture.md#tests), and how to run them in [CONTRIBUTING.md](../CONTRIBUTING.md#3-running-verification-checks).

## Versions we stay on

- **Prisma 7.** Prisma 8 needs every query written again. Look at it after the assembly of May 2027.
- **PostgreSQL 18.** A new main version cannot read the files of the old one, so every installation has to move its data by hand.
- **TypeScript 5.** We tried version 7 in December 2026 ([#72](https://github.com/Piratepie/GA-app/pull/72)). `pnpm lint:deps` then passed, but had looked at one file only. Before you update, check that it still counts all files.

Dependabot holds back the first two (`.github/dependabot.yml`), but not TypeScript.

## Before you add something

Every package is one more thing that the next team has to know and update. First look if something above does it already, or a few lines of our own. Nothing may load from another company in the browser. When you replace a part, change this page and say why in [Decisions and status](./HANDOFF.md).
