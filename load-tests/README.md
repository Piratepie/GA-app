# Load test

`voting.js` plays a General Assembly at its busiest: 1,000 people have the app open and all vote within 30 seconds. It fails when pages or votes get slow, live connections drop, or a vote is not counted exactly once.

Run it against a **test installation**, never against one that people use. The preparation adds an administrator whose login token you choose.

1. Install [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/).
2. Create the test users in the database:

   ```bash
   export TOKEN=$(openssl rand -hex 32)
   # local development
   docker compose -f compose.dev.yml exec -T postgres psql -U assembly assembly -v token="$TOKEN" < load-tests/prepare.sql
   ```

   For a server, run the same `psql` command with `docker compose` in the `deploy/` folder there.
3. Run the test, preferably from another machine than the server:

   ```bash
   ulimit -n 10000
   k6 run -e TOKEN="$TOKEN" -e BASE_URL=https://test.example.org load-tests/voting.js
   ```

   `-e VOTERS=200` runs a smaller version. `-e APP_ORIGIN=…` is only needed when `BASE_URL` differs from the app's own address. A production build without HTTPS also needs `-e COOKIE=__Host-ga_session`.
4. Remove the test users with `load-tests/cleanup.sql`, in the same way as step 2.
