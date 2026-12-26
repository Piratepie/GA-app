# All settings of the server

The app reads these when it starts, and stops with a message when one is wrong (`apps/api/src/env.ts`). Everything else is set in the app itself, under **Configurations**.

- **You run the app for your organisation:** `setup.sh` fills in what you need. [Installing the app](./install.md) says when to change something in `.env`. Not every setting below is in that file: `docker-compose.yml` sets the others.
- **You work on the code:** [CONTRIBUTING.md](../CONTRIBUTING.md#1-prerequisites--local-setup) has the values to start with.

| Variable              | Required | Default                             | Description                                                                                                                                |
| --------------------- | -------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`            | No       | `development`                       | `development`, `test`, or `production`                                                                                                     |
| `PORT`                | No       | `3000`                              | HTTP listen port (`1`–`65535`)                                                                                                             |
| `HOST`                | No       | `0.0.0.0`                           | HTTP bind address                                                                                                                          |
| `DATABASE_URL`        | **Yes**  | —                                   | PostgreSQL 18 connection URI                                                                                                               |
| `APP_ORIGIN`          | No       | `http://localhost:5173`             | Public browser origin (used for strict CORS and redirects)                                                                                 |
| `API_ORIGIN`          | No       | _(uses `APP_ORIGIN`)_               | Optional external API origin for CAS callback URL construction                                                                             |
| `AUTH_PROVIDER`       | No       | `cas`                               | `cas` or `dev` (`dev` forbidden when `NODE_ENV=production`)                                                                                |
| `DEV_AUTH_ENABLED`    | No       | _(unset)_                           | `true` or `false` — enables Dev Login alongside CAS in non-prod (forbidden in prod)                                                        |
| `CAS_URL`             | No       | `https://accounts.esn.org/cas`      | CAS 2/3 server base URL (`http://localhost:8080` with `fake-cas`)                                                                          |
| `OAUTH_URL`           | No       | `https://accounts.esn.org/oauth`    | OAuth 2.0 server base URL (`http://localhost:8080/oauth` with `fake-cas`); HTTPS required in production                                    |
| `OAUTH_CLIENT_ID`     | No       | _(unset)_                           | Fill in together with the secret to offer the OAuth login too; see [oauth-login.md](./oauth-login.md)                                      |
| `OAUTH_CLIENT_SECRET` | No       | _(unset)_                           | Belongs to `OAUTH_CLIENT_ID`; keep it out of Git                                                                                           |
| `GOOGLE_CALENDAR_URL` | No       | `https://calendar.google.com`       | Where linked Google Calendars come from; only the tests change it                                                                          |
| `CAS_VALIDATE_PATH`   | No       | `/p3/serviceValidate`               | `/serviceValidate` or `/p3/serviceValidate`                                                                                                |
| `BOOTSTRAP_ADMIN`     | No       | _(unset)_                           | Lowercased username auto-promoted to admin on login                                                                                        |
| `ORGANISATION_NAME`   | No       | _(unset)_                           | Who runs the app, shown to everybody; read once, when the database is new                                                                  |
| `CONTACT_EMAIL`       | No       | _(unset)_                           | Where people can ask questions; read once, when the database is new                                                                        |
| `SESSION_SECRET`      | **Yes**  | —                                   | Min 32 chars; `dev-*` prefix forbidden in production                                                                                       |
| `SESSION_COOKIE_NAME` | No       | `ga_session`                        | Name of the login cookie; no need to change it. With HTTPS the app puts `__Host-` in front of it. The rehearsal uses another one by itself |
| `SESSION_TTL_DAYS`    | No       | `7`                                 | Sliding session lifetime in days (`1`–`30`)                                                                                                |
| `STATS_HMAC_SECRET`   | **Yes**  | —                                   | Min 32 chars for pseudonymised stats hashing; `dev-*` forbidden in prod                                                                    |
| `STORAGE_DRIVER`      | No       | `local`                             | File storage backend (`local`)                                                                                                             |
| `STORAGE_LOCAL_DIR`   | No       | `./data/files`                      | Root directory for uploaded media and private attachments                                                                                  |
| `SMTP_URL`            | No       | _(unset)_                           | Full SMTP connection URL (overrides host/port/user/pass when set)                                                                          |
| `SMTP_HOST`           | No       | `localhost`                         | SMTP server host                                                                                                                           |
| `SMTP_PORT`           | No       | `1025`                              | SMTP server port (`1025` for Mailpit)                                                                                                      |
| `SMTP_SECURE`         | No       | `false`                             | `true` for implicit TLS (`465`), `false` otherwise                                                                                         |
| `SMTP_USER`           | No       | _(unset)_                           | Optional SMTP username                                                                                                                     |
| `SMTP_PASS`           | No       | _(unset)_                           | Optional SMTP password                                                                                                                     |
| `MAIL_FROM`           | No       | `ESN Assembly <no-reply@localhost>` | Default `From` header for transactional emails                                                                                             |
| `LOG_LEVEL`           | No       | `info`                              | Pino level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`)                                                                  |
| `TRUST_PROXY`         | No       | `false`                             | Set to `true` behind a reverse proxy such as Caddy, so rate limits see the real client address                                             |
| `STATIC_WEB_DIR`      | No       | _(unset)_                           | Path to built `apps/web/dist` for single-origin production serving                                                                         |
| `JOBS_ENABLED`        | No       | `true`                              | `true` (uses `pg-boss`) or `false` (in-memory queue for tests)                                                                             |

## Only for development

| Variable                 | What it does                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `SEED_DEV_USERS`         | `true` lets `pnpm db:seed` add the test accounts even when `NODE_ENV` is `production`       |
| `VITE_API_ORIGIN`        | Where the development server of the web app finds the API (default `http://localhost:3000`) |
| `SMOKE_BASE_URL`         | Address that `pnpm smoke` tests (default `http://localhost:3000`)                           |
| `PLAYWRIGHT_CHROME_PATH` | Another Chromium for the browser tests                                                      |
