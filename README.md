# GA app

An app for the General Assemblies of the Erasmus Student Network (ESN). Delegates use it on their phone or laptop to follow the agenda, ask questions and vote. The people who run the assembly prepare and lead it with the same app.

It is a community project by volunteers, **not an official ESN website**. The code is open, and every organisation can run its own copy.

[![Try it in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/Piratepie/GA-app?quickstart=1&devcontainer_path=.devcontainer%2Fdemo%2Fdevcontainer.json)

![The agenda of an assembly on a laptop, and a secret vote on a phone](./docs/images/app.png)

## Where we are

**December 2026: everything below is built, and we are now testing it. There is no release yet.**

> [!WARNING]
> Do not install the app for a real assembly yet. Until the first release, the installation guide gives you a very early version, without later fixes that keep secret votes secret. Trying it out, online or on your own computer, is fine.

Signing in with the real ESN Accounts works in a first test, on one computer. Not tested yet: the app on a real server, and with a group of people on their own phones. [What is left](./docs/HANDOFF.md#what-is-left-before-the-first-release) has the rest.

## What it can do

- **Follow the assembly:** a live agenda with questions, points of order and live stream. The **Now** page shows what is happening and what you can vote on, and the projector shows the same to the room.
- **Vote:** secret and public votes, a show of hands, and a roll call with QR codes that checks the quorum. The chair follows and stops a vote on the **Now** page, and the result says whether the proposal was adopted. Weighted votes, proxies and guests are possible.
- **Prepare decisions:** proposals and amendments with their deadlines, registration of delegates and proxies, and voting weights for each National Organisation.
- **Ask questions:** written questions and answers before the assembly, and a live wall during it, where you can also thank somebody without your name.
- **Look back:** a register of decisions and draft minutes to download.
- **Everything around it:** news, a calendar that can also show Google Calendars, open calls to apply for, notifications, badges and statistics.
- **Plan ahead:** prepare something as a draft, and let it appear, open and close by itself.
- **Share the work:** the chairing team administers the app and gives others only the rights they need. An activity log shows who changed what.
- **Practise:** a rehearsal with made-up people, separate from the real data.

It works on phones, tablets and laptops, in light and dark. The browser loads nothing from other companies, unless you choose to watch the live stream.

## Try it online

[Start your own copy in the browser](https://codespaces.new/Piratepie/GA-app?quickstart=1&devcontainer_path=.devcontainer%2Fdemo%2Fdevcontainer.json), with test accounts and a made-up assembly. You need a free GitHub account and a few minutes, but nothing to install. Nothing in it is real, so click on anything you like. The [guide to the online demo](./docs/online-demo.md) says how to sign in and what to try.

You can also [run it on your own computer](./docs/try-locally.md) with Docker. That page has a tour of half an hour through the main features.

## Find your way

**You want to try it, or tell us something**

- [Online demo](./docs/online-demo.md) and [on your own computer](./docs/try-locally.md)
- [Join the test group](./docs/test-group.md): one hour with others, on your own phone, without an account. For whoever leads it: [organise a test session](./docs/test-session.md)
- [Check the votes by hand](./docs/check-votes.md): does the app count the way the Statutes say?
- [Discussions](https://github.com/Piratepie/GA-app/discussions) for questions and ideas, [issues](https://github.com/Piratepie/GA-app/issues/new/choose) for something that is broken
- [Accessibility](./ACCESSIBILITY.md): what we check, and how to report a barrier
- [Security](./SECURITY.md): how to report a weakness privately

**You want to run it for your organisation** (after the first release)

1. [Data protection](./docs/data-protection.md): what you are responsible for. No technical knowledge needed.
2. [Installing, updating and backups](./docs/install.md), with a checklist for before an assembly
3. [Testing the login](./docs/test-esn-login.md) with the real ESN Accounts, on your own computer
4. If you need them: [the newer login of ESN Accounts](./docs/oauth-login.md) and [all settings of the server](./docs/environment-variables.md)

**You want to help build it**

1. [Contributing](./CONTRIBUTING.md): set up your computer, make a change and send it in
2. [Tech stack](./docs/tech-stack.md): what the app is made of, and why
3. [Architecture](./docs/architecture.md): how the app works inside
4. [Data model](./docs/data-model.md): the tables, how they belong together, and how to change them
5. [Visual style](./docs/visual-style.md): before you build a screen
6. [Writing guide](./docs/writing-guide.md): code and documentation that the next team can read
7. [Decisions and status](./docs/HANDOFF.md): what was decided and why, and what is left to do

**You take over as a maintainer**

- [Handing over to the next team](./docs/handover.md): accounts, making a release and regular work
- [How it was built](./docs/history.md): the milestones of the first version

AI agents start with [AGENTS.md](./AGENTS.md). Everybody here follows the [code of conduct](./CODE_OF_CONDUCT.md).

## Licence

[EUPL-1.2](./LICENSE), the European Union Public Licence. It does not cover the ESN name and star, which belong to the Erasmus Student Network. [NOTICE.md](./NOTICE.md) names the work of others that we build on.
