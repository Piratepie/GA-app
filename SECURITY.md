# Security policy

This app holds votes and personal data, so we want to hear about weaknesses before somebody misuses them. You do not have to be an expert, and you do not have to be sure.

## Report a problem

**[Report it privately on GitHub](https://github.com/Piratepie/GA-app/security/advisories/new).** Only the maintainers can read your report. You need a free GitHub account.

Never write about a security problem in a discussion, an issue or a pull request. Everybody can read those.

Tell us, as far as you can:

- what somebody could do with it;
- the steps to see it happen. The form calls this a "proof of concept"; a description in your own words is enough;
- which version you used: `latest`, `edge` or a commit;
- whether other people already know about it.

Leave out real names, votes and passwords. Did you use an AI tool or a scanner? Then check first that the problem really happens.

## Which address for which problem

Every organisation runs its own copy of the app, on its own server. We have no access to those servers or their data.

| Problem                                                                                                  | Who to tell                                                                                 |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A weakness in the app, its container image or the files in `deploy/`                                     | Us, with a private report                                                                   |
| Something wrong in one copy: a leaked password, somebody with too many rights, personal data in the open | The organisation that runs it. If the cause may be in the app, tell us too                  |
| A weakness in a library that we use                                                                      | The makers of that library. Tell us too if it affects this app                              |
| A weakness in ESN Accounts                                                                               | ESN International. This project is not part of any ESN body, and we do not run ESN Accounts |

**Is an assembly going on right now?** Tell the people who run the vote first. They can act at once, and we may not see your report in time.

## What matters most

- finding out who chose what in a secret vote;
- voting twice, voting for somebody else, or changing a result;
- finding out who wrote an anonymous message;
- getting in as somebody else, or getting rights you should not have;
- reading personal data, applications or files that are not meant for you.

The app cannot protect against everything that somebody with full access to the server could do. [How voting works](./docs/architecture.md#voting) says what it does and does not promise there.

## Testing safely

- Test on [a copy on your own computer](./docs/try-locally.md). It has example accounts and needs only Docker.
- Do not test on the installation of an organisation unless that organisation has agreed. Never do it during an assembly.
- If you come across somebody's personal data, stop there. Do not keep it or share it.

If you follow these rules and act in good faith, we will not take steps against you. We cannot promise that for an organisation that runs its own copy.

## What you can expect from us

This is a community project that volunteers work on in their free time. So we do our best, without fixed deadlines:

1. We answer your report as soon as we can. That can take a while.
2. We tell you whether we see it as a security problem, and what we plan to do.
3. We work on the most serious problems first. We cannot promise a date for a fix.
4. When the fix is out, we publish a [security advisory](https://github.com/Piratepie/GA-app/security/advisories), so that organisations know they have to update. We name you in it if you like.

Please give us 90 days before you publish anything yourself. If we need longer, for example because an assembly is close, we will ask you. We do not pay rewards.

## Which versions get fixes

There is no release yet. Until there is one, fixes only go into `main`.

After that, only the newest release gets security fixes. Older releases do not, so [update](./docs/install.md#update) when an advisory asks you to.
