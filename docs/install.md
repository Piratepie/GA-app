# Installing the app for your organisation

> [!WARNING]
> **Not yet, please.** There is no release yet, and until then these steps install a very early version, without later fixes that keep secret votes secret. To look around, use the [online demo](./online-demo.md) or [your own computer](./try-locally.md).

The app holds personal data, and your organisation is responsible for it. Read [Data protection](./data-protection.md) and go through its checklist before you let people in.

You need:

- a Linux server with [Docker](https://docs.docker.com/engine/install/) (2 CPU cores and 4 GB of memory is a good start), in the EU because it holds personal data;
- a domain name that points to the server, with ports 80 and 443 open;
- an SMTP account for sending e-mail, with SPF and DKIM set up for the sender's domain;
- ESN Accounts to accept logins from your domain. **Ask ESN's IT team well before your assembly**: they have to add `https://<your domain>` to the allowed services. You can offer [the newer OAuth login](./oauth-login.md) next to it. That one does not tell the app the section and country of new people, so it does not replace this one yet.

## Install

Copy the `deploy` folder to the server and run the setup in it:

```bash
git clone --depth 1 https://github.com/Piratepie/GA-app.git
cp -r GA-app/deploy ~/assembly && cd ~/assembly
./setup.sh
docker compose up -d
```

The setup asks for the domain, the first administrator, the name and contact address of your organisation, and the SMTP account, and writes them to `.env` with fresh secrets. The database is created and Caddy gets an HTTPS certificate by itself. After about a minute, open `https://<your domain>` and sign in as the administrator you named. Name a member of the GA Chairing Team, or whoever runs your assembly. This administrator always gets in, also when ESN Accounts does not tell the app who is in the team.

The home page shows administrators what is still missing: the name and contact address of your organisation, a privacy policy, and a choice about who may sign in. The list disappears when all of it is done.

Then go to **Settings** to set the title and logo, who may log in, which parts of the app are on, the voting rules, and the e-mail texts. Send yourself a test e-mail there too. The app deletes old personal data by itself, such as applications 12 months after the call closed. You can change the periods under **Privacy**. Administrators get an e-mail 30 days before the first time and can postpone it there. Accounts that nobody signed in to for three years are removed too, 30 days after an e-mail to their owner. Fill in the first day of every event, because around an assembly nothing is deleted.

In the menu, open **Privacy and legal** and add your own privacy policy and data protection information, or link to them. People can read these before they sign in. The app comes with empty drafts only.

## Update

Make a backup first. The app updates its own database when it starts.

```bash
./backup.sh
docker compose pull && docker compose up -d
```

The home page tells administrators when the installed version is more than six months old. Do not update in the week before an assembly. `latest` is the newest release; to stay on one version, set `APP_VERSION` in `.env`, for example to `1.0.0`. `edge` is the newest state of `main`, for test installations only. [All settings](./environment-variables.md) lists what else you can change. You cannot go back to an older version after a database change; restore the backup instead.

## Back up and restore

`./backup.sh` saves the database and the files in `backups/`. Run it every night with cron, and copy the result **and** `.env` to another machine.

After each backup, the script deletes the ones older than 30 days, because they still hold personal data that the app has deleted since. It always keeps the newest three. To change the period, set `BACKUP_DAYS` in `.env`. Copies on another machine are yours to delete.

To restore into a new installation with the same `.env`:

```bash
docker compose up -d postgres
docker compose exec -T postgres pg_restore -U assembly -d assembly --clean --if-exists < backups/<date>/database.dump
docker compose run --rm -T --no-deps app tar -C /data -xf - < backups/<date>/files.tar
docker compose up -d
```

Try this once before you need it.

## Before an assembly

This is advice. Your organisation decides how it runs its assembly.

- Check who is an administrator under **Settings > People > Access > Exceptions**. Members of the GA Chairing Team are, for as long as they have that role in ESN Accounts. The app asks them to sign in again after 30 days, so let them do that just before the assembly. If another team runs your assembly, switch that off there and take the ESN Accounts role out of the International Board role under **Team Roles**.
- Give the people who help their role under **Settings > Team Roles**, such as Scrutineer or Audit Commission. Add the hosts to Organising Committee: that role allows nothing by itself, but it gives them their badge.
- Fill in the first day of the event under **Settings > Events**. The deadlines for proposals count back from it.
- Enter the members that vote, with their number of Sections and whether they have the right to vote, under **Settings > National Organisations**. Then publish the **Voting weights** of the event, on the Voting page. Does everybody have one equal vote? Then you can skip the weights.
- Ask the national boards to register who represents them and who casts their vote, also by proxy, under **Voting > Delegates and proxies**. Check and confirm what they send. Then choose **Give them their seats** under **Voters** in each roll call and vote, because voter lists do not change by themselves.
- Check the deadlines and majorities under **Settings > Assembly Rules**, for when the Statutes have changed.
- Check who can submit proposals. The ready-made Proposers role gives it to national boards and the International Board.
- Prepare the **Agenda** of the event. Publish the provisional agenda first, and the final one after people could react to it. **Settings > Assembly Rules** says how many days before the assembly. Administrators can lead it. Somebody who stands in for the chair needs the permission "Lead the agenda", which the ready-made Chairing Team role has. Open the projector screen from there.
- Paste the address of the live stream with **Live stream** on the agenda, and watch it once on a phone and a laptop. On YouTube, choose "unlisted" and allow embedding.
- Put the roll call and the votes in the same event and give their seats the same identifiers, so that the app can check the quorum.
- Run a trial vote with a few people, including a guest with a code.
- Test the projector on the venue's screen and Wi-Fi.
- Check that e-mails arrive and do not land in spam.
- Make a backup.

### Hold a practice assembly

We strongly advise this before your first assembly with the app, a few weeks ahead, so that there is time to solve what you find. The people who will run it can start alone, with **Settings > Assembly > Events > Rehearsal**. After that, invite a few of the people who will vote:

- Let everybody use their own phone, with both iPhones and Android phones among them, and sign in with their own account.
- Go through the agenda, the roll call, the speakers' list, a point of order, an open vote and a secret vote, on the projector too.
- Let the chair lead without help from somebody technical.
- Delete the practice votes afterwards, or keep them out of the register of decisions.

[Organise a test session](./test-session.md) has a plan for one hour and questions for feedback.

### Have a plan for when it fails

The app, the internet or the power can fail during a vote. Decide beforehand, and write down:

- who decides to stop the vote, and who tells the room;
- how you vote then, for example with voting sheets on paper. Print them, and a list of who may vote with which weight, on the last day before;
- when you start a vote again from the beginning, instead of going on with it;
- who can reach the server during the assembly. That should be two people at least.

Check too whether your statutes allow voting with an app, and whether the assembly has to agree with it first.

## When something is wrong

| What you see                                                 | What to do                                                                                                                                                                                                |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The site does not open                                       | `docker compose ps`. All three should be running and `app` healthy.                                                                                                                                       |
| "SECURITY VIOLATION" in the log                              | `.env` holds development settings. Use the values from `setup.sh`.                                                                                                                                        |
| No HTTPS certificate                                         | `docker compose logs caddy`. Usually the domain does not point to the server yet, or port 80 is closed.                                                                                                   |
| No notifications on phones                                   | The server must be able to reach `fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com` and `*.notify.windows.com` over HTTPS.                                                           |
| Login fails after ESN Accounts                               | Your domain is not on ESN Accounts' list of allowed services.                                                                                                                                             |
| The app does not start after you filled in `OAUTH_CLIENT_ID` | Fill in `OAUTH_CLIENT_SECRET` too, or leave both empty.                                                                                                                                                   |
| No e-mails                                                   | `docker compose logs app`, then check the SMTP settings in `.env` and run `docker compose up -d`.                                                                                                         |
| Nobody can administer the app                                | Members of the GA Chairing Team: sign in again, with **Use the older sign-in** if the login page has that link. Otherwise, set `BOOTSTRAP_ADMIN` in `.env`, run `docker compose up -d` and sign in again. |
