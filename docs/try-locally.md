# Try the app on your own computer

This starts the whole app with example accounts, so you can click through everything without a server, ESN Accounts or real e-mail. You need no programming tools, only Docker. Nobody outside your computer can open it.

Only want a quick look? The [online demo](./online-demo.md) needs no installation.

## Start

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it. On Windows it may ask to install WSL and restart. Wait until it says that the engine is running.
2. Download the code: on GitHub choose **Code > Download ZIP** and unpack it. (Or use `git clone`.)
3. Open the unpacked folder that contains the file `compose.local.yml`. On Windows 11, right-click an empty spot in it and choose **Open in Terminal**.
4. Type this and press Enter:

   ```bash
   docker compose -f compose.local.yml up --build
   ```

5. The first time takes several minutes. When you see `Ready: open http://localhost:3000`, open <http://localhost:3000>.

Under **Development Login**, click the person you want to be. Leave the terminal window open while you test.

| Address                 | What it is                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| <http://localhost:3000> | The app                                                                                                |
| <http://localhost:8025> | Every e-mail the app sends. Nothing goes to real people.                                               |
| <http://localhost:8080> | A fake ESN Accounts, used by **Sign in with ESN Accounts** (OAuth) and **Use the older sign-in** (CAS) |

**Stop:** press Ctrl+C in the terminal. **Start again:** the same command; your data is still there. **Start over with an empty app:** `docker compose -f compose.local.yml down -v` deletes all test data.

## Be several people at once

Each browser holds one login. Use a normal window for Ada (`admin`), who can do everything, and a private window for Vera (`voter_nl`), who votes for the Netherlands. Keep them side by side to see changes arrive live. For a third person, use another browser.

A National Organisation sends a few people to an assembly, and one of them has its vote:

| Person               | Who it is                                                           |
| -------------------- | ------------------------------------------------------------------- |
| Vera (`voter_nl`)    | Votes for the Netherlands                                           |
| Ruben (`rep_nl`)     | Also represents the Netherlands: can speak and propose, not vote    |
| Vito (`voter_it`)    | Votes for Italy                                                     |
| Paula (`proxy_es`)   | Votes for Spain, and for countries that give Spain a proxy          |
| Nora (`delegate_nl`) | Is from a local section, ESN Leiden: can speak, not propose or vote |

Two more people show what the teams can do: Gemma (`ga_secretary`) is in the GA Chairing Team, and so an administrator like Ada. Ivo (`board_member`) is in the International Board, which only has its own open calls and the calendar.

Germany, France and Poland have a voter too (`voter_de`, `voter_fr`, `voter_pl`), and Italy, Spain and Germany a second person without the vote (`rep_it`, `rep_es`, `rep_de`).

## Start with a filled app

The app starts empty, so that you can set up an assembly yourself with the tour below. Do you want to vote right away? Open a second terminal in the same folder while the app runs, and type:

```bash
docker compose -f compose.local.yml exec app node sample-data.mjs
```

This adds the assembly of the [online demo](./online-demo.md#what-to-try): eight countries with their delegates, an open vote, an agenda and questions. Sign in as Paula to vote for Spain, and as a proxy for Portugal and Estonia. It only works while the app has no National Organisations, so that it never mixes with your own. To get there, start over with an empty app, as described above.

## A small General Assembly in half an hour

Ada does everything, unless it says somebody else. Use the event **Spring General Assembly 2026** each time. First sign in once as Vera, Ruben, Vito and Paula, because the app can only find people who signed in before.

1. **Countries and delegates.** Under Settings > National Organisations, add Netherlands (code `NL`), Italy (`IT`), Spain (`ES`), Portugal (`PT`) and Estonia (`EE`), each with a number of Sections and the right to vote. Go to Voting > Delegates and proxies. Enter Netherlands with Vera and Ruben as delegates and Vera as Voting Delegate, Italy with Vito, and Spain with Paula. Portugal and Estonia send nobody: under **Who casts your vote?** choose **Another National Organisation, by proxy** and then Spain. A third proxy for Spain is refused, because the Statutes allow two.
2. **Voting weights.** Under Settings > Events, edit the event and fill in a first day about three months from now. Go to Voting > Voting weights and publish them.
3. **Roll call and quorum.** Voting > New vote, type **Roll call**, with the event. Under **Voters**, choose **Add all NOs with their voting weight** and then **Give them their seats**. Publish it under **Attendance** and mark only the Netherlands and Spain as present. Make another vote, type **Secret vote**, with the same event and one ballot with **Approve or reject**, and fill its voters in the same way. Choose **Publish vote** under **Prepare**. **Start** then says whether the quorum is reached. Mark Italy as present in the roll call and look again. Then start the voting: Vera sees it on **Home** and votes, and Ruben has no ballot. Paula chooses a country and votes three times: for Spain, Portugal and Estonia. Ada sees the turnout, but not who voted what. Stop the vote and publish the results. The result says whether the proposal was adopted.
4. **Agenda.** Agenda > **Create agenda**, and then **New item**, twice. Change a title or the minutes in the table itself, move an item with the arrows, and choose **Done editing**. Click on an item and choose **Write an explanation** to add text and links. Choose **Publish agenda** and then the provisional one. On the agenda, Vera chooses **Procedural**, and Ada answers it under **Procedural questions**. Change an item with **Edit** and choose **Publish final agenda**: under **History** Ada sees what is different and who edited what, and can go back with **Restore this version**. More actions > **Export to Excel** and **Import from Excel** let you work on the agenda in a spreadsheet. Then choose **Start** on the first item; Ruben follows it on **Now**. More actions > **Show on projector** opens the screen for the room. It also shows a vote while it is open, and the result once you publish it.
5. **Live wall.** Topics > New topic, type **Live**, visibility **Published**. Switch off **Questions must show the name of the author**, create it and choose **Open topic**. Nora posts a question, with or without her name. Try the round button in the corner, which shows it full screen for the projector. Vera, a confirmed delegate, also has **Procedural** there: it comes before the other questions.
6. **Before the assembly.** Make a topic of type **Questions and answers** with visibility **Published** and `delegate_it` under **Answered by**, where you can also search for Marco by name or section. Nora asks a question, and Marco gets an e-mail about it (see <http://localhost:8025>).
7. **Calls.** Make one with visibility **Published**. Nora applies. Ada opens the application on the same page and chooses **Make a Q&A topic**, or only approves or rejects it. Nora gets an e-mail.
8. **Proposals.** The deadlines count back from the first day of the event, which you filled in at step 2. Sign in as Ruben and choose Proposals > New proposal. Ada publishes it, adds it to the agenda and creates the vote from there. Vera can propose an amendment.
9. **Home.** Ada can choose **Finish setting up the app** to see what is missing, such as a contact address and a privacy policy. Do one and see it disappear. Then write an article under **News** and choose **Publish later**: Vera sees it only from that moment. Add a deadline under **Calendar**, where the last days for proposals already are. **Home** shows both.
10. **Looking back.** **Decisions** has the results that you published. On the agenda, **More actions** has the draft minutes. **Statistics** shows how many people use the app, and **Settings > Activity Log** who changed what.
11. **Settings.** Edit the name, time zone and contact address under **Basics**. Try **Modules** to switch parts off, **Appearance** for logos and **Emails** for the texts.
12. **Rehearsal.** Under **Settings > Assembly > Rehearsal**, start a practice GA with made-up countries, open it and choose the chair. Buttons in the orange bar let the other countries vote, check in and ask questions. Nothing in it reaches the rest of the app.

## What you cannot test this way

- The login with the real ESN Accounts. The fake one uses the same protocols, CAS and OAuth, but only ESN Accounts itself can show that the real one works. There is [a separate test](./test-esn-login.md) for that.
- Scanning QR codes with a phone. The codes point to `localhost`, which on a phone is the phone itself. Open the link in a second browser instead.
- Many people at the same time. See `load-tests/` for that.

## When something is wrong

| What you see                                                      | What to do                                                                                               |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docker` is not recognized                                        | Install Docker Desktop, then open a new terminal.                                                        |
| `cannot connect to the Docker daemon` or `//./pipe/docker_engine` | Docker Desktop is not running. Open it and wait until the engine is running.                             |
| `no configuration file` or `no such file`                         | The terminal is in the wrong folder. Open it in the folder with `compose.local.yml`.                     |
| `port is already allocated` or `address already in use`           | Another program uses port 3000, 8080 or 8025. Close it, or stop its container in Docker Desktop.         |
| The page does not open                                            | Wait for the `Ready` line. If it does not come, copy the last 30 lines of the terminal and ask for help. |
