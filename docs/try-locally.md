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

Each browser holds one login. Use a normal window for Ada (`admin`), who can do everything, and a private window for Nora (`delegate_nl`), a delegate from ESN Leiden. Keep them side by side to see changes arrive live. For a third person, such as Marco (`delegate_it`), use another browser.

## A small General Assembly in half an hour

Ada does everything, unless it says Nora. Use the event **Spring General Assembly 2026** each time.

1. **Roll call.** Voting > New voting session, type **Roll call**, with the event. Under **Voters**, add two seats: `NL-LEID-ESN` with holder `delegate_nl` and `IT-ROMA-ESN` with holder `delegate_it`. Publish it under **Attendance**. A list of seats appears there; mark only ESN Leiden as present.
2. **Quorum.** Make another session, type **Secret vote**, with the same event. Under **Ballots**, add one and choose **Approve or reject**. Under **Voters**, copy the seats from the roll call. Then choose **Publish session** under **Control**. It now says that the quorum is not reached, because one of two votes is not more than half. Mark ESN Roma as present in the roll call and look again.
3. **Vote.** Start the voting. Nora sees it on her dashboard and votes. Ada sees the turnout, but not who voted what. Stop the vote and publish the results; Nora sees them appear.
4. **Agenda.** Agenda > New item, twice. Click on an item and choose **Write an explanation** to add text and links. Choose **Publish the agenda**, go to **Now** and start with the first item. Nora opens Now and clicks **Ask for the floor**; Ada gives her the floor, and sets a speaking time under **List settings**. More actions > **Projector** shows the screen for the room.
5. **Live wall.** Topics > New topic, type **Live**, visibility **Published**. Switch off **Questions must show the name of the author**, create it and choose **Open topic**. Nora posts a question, with or without her name. Try **Show on projector**.
6. **Before the assembly.** Make a topic of type **Questions and answers** with visibility **Published** and `delegate_it` under **Who is this about?** Nora asks a question, and Marco gets an e-mail about it (see <http://localhost:8025>).
7. **Opportunities.** Make one with visibility **Published**. Nora applies; Ada approves or rejects, and Nora gets an e-mail.
8. **Proposals.** Under Configurations > Events, edit the event and fill in a first day about three months from now, because the deadlines count back from it. Sign in as Daan (`dashboard_mgr`), who is on a national board, and choose Proposals > New proposal. Ada publishes it, adds it to the agenda and creates the vote from there. Daan can propose an amendment.
9. **Dashboard.** Ada sees a list of what is still missing, such as a contact address and a privacy policy. Do one and see it disappear. Then switch on **Edit mode** and add an announcement, a deadline and a link.
10. **Settings.** Under Configurations, try the title and logo, **Modules** to switch parts off, **Permission Roles**, and the e-mail texts.
11. **Rehearsal.** Under Configurations > Rehearsal, start a practice GA with made-up sections, open it and choose the chair. Buttons in the orange bar let the other delegates vote, check in and ask to speak. Nothing in it reaches the rest of the app.

## What you cannot test this way

- The login with the real ESN Accounts. The fake one uses the same protocols, CAS and OAuth, but only ESN Accounts itself can show that the real one works.
- Scanning QR codes with a phone. The codes point to `localhost`, which on a phone is the phone itself. Open the link in a second browser instead.
- Many people at the same time. See `load-tests/` for that.

## When something is wrong

| What you see                                             | What to do                                                                                               |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `docker` is not recognized                               | Install Docker Desktop, then open a new terminal.                                                        |
| `cannot connect to the Docker daemon` or `docker_engine` | Docker Desktop is not running. Open it and wait until the engine is running.                             |
| `no configuration file` or `no such file`                | The terminal is in the wrong folder. Open it in the folder with `compose.local.yml`.                     |
| `port is already allocated` or `address already in use`  | Another program uses port 3000, 8080 or 8025. Close it, or stop its container in Docker Desktop.         |
| The page does not open                                   | Wait for the `Ready` line. If it does not come, copy the last 30 lines of the terminal and ask for help. |
