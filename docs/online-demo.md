# Try the app online

You get your own copy of the app, with made-up people and a made-up assembly. You cannot break anything, and nobody else can see your copy. This is a community project, not an official ESN website.

Do you want to try it together with others, on a phone or without a GitHub account? See [Join the test group](./test-group.md).

## Start

You need a free [GitHub account](https://github.com/signup) and a computer. You do not have to install anything.

1. Open [**Try the app**](https://codespaces.new/Piratepie/GA-app?quickstart=1&devcontainer_path=.devcontainer%2Fdemo%2Fdevcontainer.json) and choose the green button. GitHub Codespaces, a service that runs programs in your browser, now makes your copy.
2. Wait a few minutes. You see a page with a lot of technical panels, which you can ignore. At the bottom it says what it is doing.
3. The app opens in a new tab. If your browser blocks that, hold Ctrl (on a Mac: Cmd) and click the address at the bottom, below **The demo is ready**.
4. Choose **Sign in with ESN Accounts**. This is a fake version: never type a real password. Choose the person you want to be.

Leave the tab with the technical panels open while you look around.

## Who you can be

| Person               | What they can do                                              |
| -------------------- | ------------------------------------------------------------- |
| Ada Admin            | Is in the GA Chairing Team and can do everything              |
| Ivo International    | Is in the International Board: own calls and the calendar     |
| Vera Voter           | Vote for the Netherlands and ask questions                    |
| Ruben Representative | Also represents the Netherlands, but without the vote         |
| Vito Voter           | Vote for Italy                                                |
| Paula Proxy          | Vote for Spain, and as a proxy for Portugal and Estonia       |
| Greta, Felix, Pola   | Vote for Germany, France and Poland                           |
| Marco Delegate       | Is from a local section and has no vote. Marco is a candidate |
| Daan Dashboard       | Is on a national board, and sent in a proposal                |

To become somebody else, choose **Sign out** in the menu behind your initials (the round button at the top right) and sign in again. To be two people at once, open the address of the app in a private window too. GitHub then asks you to sign in there as well.

## What to try

1. As Vera, open **Now** and vote on the budget. As Ruben, see what the other people of the same country see.
2. As Paula, open **Voting > Budget for next year**. Portugal and Estonia sent nobody and gave Spain a proxy, so Paula chooses a country and votes three times. Each vote can be different.
3. As Ada, open **Voting**, choose **Manage** next to **Budget for next year** and look at the turnout. You cannot see who chose what. Stop the vote and publish the result. **Voting > Delegates and proxies** shows who gave a proxy to whom.
4. As Ada, open **Agenda** and tick off the current item, or start the next one. Under **More actions**, choose **Show on projector** to see what the room sees.
5. Open **Topics > Questions about the budget** and ask a question. You can also thank somebody, with or without your name.
6. Open **Calls > Organising committee of the General Assembly, autumn 2027**. As Nora, apply. As Ada, open an application on the same page and make a topic of it, so that everybody can ask the candidates questions.
7. As Ada, open **More > Proposals**, choose the autumn assembly, and publish the proposal of Daan.
8. As Ada, open **Settings > Assembly > Events > Rehearsal** and start a practice assembly, where the app plays the other delegates.

The app sends no real e-mail. To read what it would have sent, add `/mail/` to the address of the app.

There is a longer tour in [Try the app on your own computer](./try-locally.md#a-small-general-assembly-in-half-an-hour).

## What it costs

Nothing, for normal use. The demo uses the free hours of your own GitHub account: [120 core hours and 15 GB of storage a month](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces#free-quota). The demo runs on two cores, so that is about 60 hours. When they are used up, GitHub stops the demo until next month. Only if you gave GitHub a payment method and allowed spending on Codespaces can it cost money.

## Stop, continue or delete

- **Stop:** close the tabs. GitHub stops the demo after about 30 minutes without activity.
- **Continue:** use the same link and choose **Resume this codespace**. What you did is still there.
- **Delete:** go to [your codespaces](https://github.com/codespaces), choose the three dots next to the demo and then **Delete**. GitHub also does this by itself after 30 days without use.

Do not put real names, votes or documents in the demo.

## When something is wrong

| What you see                        | What to do                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| The app does not open by itself     | Click the address below **The demo is ready**, as in step 3.                                        |
| The app stopped, or shows error 404 | The demo went to sleep. Open it again with the link above and choose **Resume**.                    |
| GitHub asks you to sign in again    | It does that every three hours. Use the account that you started the demo with.                     |
| **The demo did not start**          | Ask in [Discussions](https://github.com/Piratepie/GA-app/discussions), with the last lines you see. |

## For maintainers

Everything is in `.devcontainer/demo`. The demo runs the published image `ghcr.io/piratepie/ga-app:edge`, which follows `main`, so it is ready within minutes instead of building the app first. That package has to stay public. `scripts/demo-smoke.sh` tests the demo with a new image before it is published. To see the demo on your own computer, run `.devcontainer/demo/start.sh`; it uses <http://localhost:3000>.
