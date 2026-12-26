# Load test

`plenary.js` plays the busiest minute of a General Assembly. 500 people have the **Now** page open, and 100 of them hold a vote. The chair goes to the next agenda item, opens a secret vote and closes it again, and all 100 vote within 30 seconds. Every phone does what the real page does: it keeps two live connections open, asks for news as soon as the chair does something, and asks again every 15 seconds.

It takes about a minute and a half, and fails when:

- a page, an update or a vote is refused;
- a vote is not counted exactly once, also after an impatient second tap;
- live connections drop;
- it gets slow. Of every 100 requests, 95 have to be answered within 1 second. After something the chair does, that is 3 seconds, because then all phones ask at once.

## Run it

Run it against a **test installation**, never against one that people use. The preparation adds an administrator whose login token you choose, and everybody sees the agenda of the test while it runs.

1. Install [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) on your own computer, not on the server. Otherwise the test and the app compete for the same processor.
2. In the folder of this repository, create the test users in the database. They stay signed in for 2 hours; after that, do step 5 and this step again.

   ```bash
   export TOKEN=$(openssl rand -hex 32)
   # a server; change the login and the folder with docker-compose.yml to yours
   ssh root@test.example.org "cd assembly && docker compose exec -T postgres psql -U assembly assembly -v token=$TOKEN" < load-tests/prepare.sql
   # or local development
   docker compose -f compose.dev.yml exec -T postgres psql -U assembly assembly -v token="$TOKEN" < load-tests/prepare.sql
   ```

3. Open the **Now** page on a phone, signed in as yourself. The test can't see whether live updates reach the screen, so watch that the vote appears by itself.
4. Run the test:

   ```bash
   ulimit -n 10000
   k6 run --log-output=none -e TOKEN="$TOKEN" -e BASE_URL=https://test.example.org load-tests/plenary.js
   ```

   A ✗ in the result is a limit that was not met. `--log-output=none` hides a warning for each live connection that the test itself ends. Leave it out when the test stops early, to see why.

   `-e PEOPLE=50 -e VOTERS=10` runs a smaller version, and `PEOPLE` can go up to 1,000. `-e APP_ORIGIN=…` is only needed when `BASE_URL` differs from the app's own address.
5. Remove the test users with `load-tests/cleanup.sql`, in the same way as step 2 but without `-v token=…`. The test removes its own event and vote.

All 500 people come from one internet connection here, and in the venue they share the Wi-Fi. The test says nothing about that Wi-Fi, about old phones, or about other pages than **Now**.

## Results

95 of every 100 requests were answered within the time in the table.

| Date       | Where                                                                                            | Opening the page | After the chair does something | Voting | Passed |
| ---------- | ------------------------------------------------------------------------------------------------ | ---------------- | ------------------------------ | ------ | ------ |
| 2026-12-26 | One computer, with the app, the database and Caddy together on 2 processor cores (Xeon, 2.3 GHz) | 0.02 s           | 2.6 s                          | 0.02 s | Yes    |

The app, the database and Caddy used about 1.1 GB of memory together. The run on a real server still has to be done ([issue 108](https://github.com/Piratepie/GA-app/issues/108)).
