# Handing over to the next team

Maintainers change about every six months. Go through this list together, in a call, and let the **new** person do each step.

## Accounts

These must belong to the organisation, not to a person. Write down who has access to each.

- [ ] GitHub: the repository and its container images. At least two owners.
- [ ] The server and its hosting account
- [ ] The domain name and its DNS
- [ ] The SMTP account
- [ ] Where the backups and the copy of `.env` are kept
- [ ] The contact at ESN Accounts for the login

Remove the access of people who left, and change passwords they knew.

## The new maintainer has

- [ ] started the app locally (or in a GitHub Codespace, which does it for you) and signed in as a test user
- [ ] read [AGENTS.md](../AGENTS.md) and [architecture.md](./architecture.md)
- [ ] made a small change, opened a pull request and seen the checks pass
- [ ] deployed an update to the server
- [ ] restored a backup into a test installation
- [ ] run a trial vote from start to published results
- [ ] become an administrator in the app
- [ ] become an administrator of the GitHub repository, and chosen **Watch > Custom > Security alerts** there with e-mail switched on. Otherwise nobody hears about a [security report](../SECURITY.md)
- [ ] read the [security reports](https://github.com/Piratepie/GA-app/security/advisories) that are still open

## Tell each other

- Who is responsible for data protection now, and how long data and backups are kept. See [Data protection](./data-protection.md).
- What is unfinished, and which issues matter most.
- When the next assembly is. No updates in the week before it.
- What went wrong last time.

## Making a release

Installations only get releases, not every change on `main`. On GitHub, open **Releases > Draft a new release**, create a tag on `main` such as `v2.1.0`, and publish it. The checks run once more, then the image is ready to install.

**At the first release**, also remove the warnings that there is none yet: in [README.md](../README.md), [install.md](./install.md), [SECURITY.md](../SECURITY.md#which-versions-get-fixes) and [HANDOFF.md](./HANDOFF.md#what-is-left-before-the-first-release), with the list of what was left.

## Regular work

| When                       | What                                                                                                             |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Weekly                     | Answer new questions in [Discussions](https://github.com/Piratepie/GA-app/discussions)                           |
| Monthly                    | Merge Dependabot's update pull requests once the checks pass, make a release, then update the server             |
| Monthly                    | Check that last night's backup exists and is not empty                                                           |
| A month before an assembly | Run the [load test](../load-tests/README.md) on a test installation; ask users for feedback                      |
| A week before              | Last update, trial vote, backup                                                                                  |
| After                      | Collect feedback as GitHub issues; do the [data protection checklist](./data-protection.md#after-every-assembly) |
| Yearly                     | Renew the domain; move to a newer PostgreSQL or Node version if the old one goes out of support                  |
