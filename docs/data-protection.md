# Data protection for organisations that run the app

You want to run this app for your own assembly. Then you handle personal data of real people, and privacy law applies to you. In the EU, Iceland, Liechtenstein and Norway that is the GDPR. Other countries have their own rules.

This page explains what the app stores and what you have to do. You need no technical or legal background. It was written in December 2026 and is **general information, not legal advice**. If you are not sure, ask the person in your organisation who knows about data protection, or your [national data protection authority](https://www.edpb.europa.eu/about-edpb/our-members_en).

**Only trying the app out?** Use made-up names, and you can skip this page.

## Who is responsible

**The organisation that runs a copy is responsible for the data in it.** The GDPR calls that the controller. This repository is a blueprint: a National Organisation, ESN International or anybody else can run its own copy, and then makes its own choices and writes its own texts. This page gives advice and links, but nobody here can approve those for you. The makers of this app cannot see your copy or its data, and cannot answer requests, report a data leak or delete anything for you.

The app protects people where it can: it deletes old data by itself and reminds administrators of what is missing. That does not replace you. Software gets outdated, people change jobs, and only you can answer a request or publish a privacy policy. The checklists below keep the work small: a few hours before you start, and about an hour after each assembly.

## Before you go live

- [ ] **Name one person** who is responsible for data protection, and somebody who takes over when they leave.
- [ ] **Finish the list on the home page.** Administrators see there what is still missing: the name of your organisation, a contact address, a privacy policy, and who may sign in.
- [ ] **Publish a privacy policy** under **Privacy and legal**. The app has two empty drafts there, which visitors cannot see. [What to put in it](#what-to-put-in-your-privacy-policy) is below.
- [ ] **Check how long data is kept** under **Settings > Privacy**. The app deletes old data by itself, most of it after 12 months. See [How long to keep data](#how-long-to-keep-data).
- [ ] **Choose a server in the EU or EEA**, and accept the data processing agreement of the hosting company. Do the same with your e-mail provider and with whoever stores your backups. Most companies have one ready on their website.
- [ ] **Limit who can sign in**, under **Settings > People > Access**. Without a limit, everybody with an ESN Accounts login can enter and read the names in the app.
- [ ] **Give people only the rights they need**, under **Settings > Team Roles**. Two or three administrators are enough.
- [ ] **Write down what you do with the data**, your record of processing. One page is fine: [the table below](#what-the-app-stores) gives you most of it. Small organisations are only exempt when they handle data occasionally, which is hard to argue for an app that is always online ([GDPR, article 30](https://eur-lex.europa.eu/eli/reg/2016/679/oj)).
- [ ] **Consider whether you need a risk assessment** (a DPIA). It is required when the risk for people is high. The [European Data Protection Board](https://www.edpb.europa.eu/topics/accountability-and-compliance-tools/data-protection-impact-assessment_en) explains when, and your national authority has a list.
- [ ] **Set up backups** and check that copies on other machines are deleted too. See [Backups](#backups).

## After every assembly

- [ ] Finish the minutes, get them signed, and save them **outside the app**, together with the results you have to keep.
- [ ] Close the calls that are finished. **The time until automatic deletion only starts when a call closes or is archived.**
- [ ] Check that every event has a first day, under **Settings > Events**. Around an assembly the app deletes nothing, and it only knows when that is from this date.
- [ ] Take away rights that people no longer need, also on the server and at your hosting company.
- [ ] Delete voter lists, applications and other exports that people downloaded to their own computers.
- [ ] Update the app, and delete old copies of backups on other machines.

Is there no assembly for a long time? Then still update the app every month, or [switch it off](#when-you-stop).

## What the app stores

"Members" are all people who can sign in to your copy. Administrators can see what the teams in this table see. The app shows nobody who wrote an anonymous message or what somebody chose in a secret vote.

| Data                                                                                                                                                                  | What it is for                                                                                    | Who can see it in the app                                                                                                               | When it is deleted                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account: name, username, e-mail address, permanent ID at ESN Accounts (with the newer login), section, country, ESN roles, address of the profile picture, last login | To recognise people and give them the right access. Comes from ESN Accounts at each login         | Members see the name, section or country of people who post or speak. The e-mail address is for the teams that need it                  | After 36 months without signing in, 30 days after an e-mail about it. You can change this or switch it off. Administrators, banned members and people with a seat in a vote that is not over stay |
| Login sessions, with IP address and type of browser                                                                                                                   | To stay signed in and for security                                                                | Nobody                                                                                                                                  | About 7 days after the last visit                                                                                                                                                                 |
| Questions, answers and signed live messages                                                                                                                           | The discussion                                                                                    | Members                                                                                                                                 | Never by itself. While the topic is open, authors can delete their own messages, answers, and questions without answers                                                                           |
| Anonymous live messages                                                                                                                                               | To ask something without your name                                                                | Members see the text, nobody sees the author. **The database stores the author for a while**, so that somebody can be banned for abuse  | The author: 30 days after the topic closed. The text: never by itself                                                                                                                             |
| Upvotes and claps                                                                                                                                                     | To show what is popular                                                                           | Everybody sees the number, not the names                                                                                                | Never by itself                                                                                                                                                                                   |
| Drafts                                                                                                                                                                | To continue writing later                                                                         | Only the author                                                                                                                         | 1 year after the last change                                                                                                                                                                      |
| Applications: motivation, CV and other files                                                                                                                          | To choose people for a call                                                                       | The applicant and who manages the call. In a Q&A topic, members see the name, section, motivation and the chosen public documents       | After 12 months, counted from when the call closed or was archived                                                                                                                                |
| Voter list: name of the seat, who holds it, e-mail address, when they signed in and voted                                                                             | To let the right people vote once                                                                 | People who work on that vote                                                                                                            | The e-mail address 12 months after the vote. The rest never by itself                                                                                                                             |
| IP address and browser of voters                                                                                                                                      | To investigate problems with a vote                                                               | People who can export the voter list                                                                                                    | 3 months after the vote                                                                                                                                                                           |
| Choices in a **public** vote                                                                                                                                          | Everybody may know who voted what                                                                 | Members, once the results are published                                                                                                 | Never by itself                                                                                                                                                                                   |
| Choices in a **secret** vote                                                                                                                                          | Not stored, only the totals. Traces in the database are erased about a minute after the vote ends | Nobody                                                                                                                                  | Not stored                                                                                                                                                                                        |
| Who was present at a roll call                                                                                                                                        | The quorum                                                                                        | Members, once the list is published                                                                                                     | Never by itself                                                                                                                                                                                   |
| Speakers' lists, with the kind, title and context people give, who covered or why the chair rejected a question, and points of order                                  | To run the meeting, to let the presenter read along, and to write the minutes                     | Members, and everybody who can see the big screen. Also in the draft minutes. Why a question was rejected: the chair and who asked it   | After 12 months                                                                                                                                                                                   |
| Amendments that people proposed to the provisional agenda, with their name and the answer                                                                             | To let the team decide on the final agenda, and to show everybody why                             | Members, while they can see the agenda                                                                                                  | After 12 months                                                                                                                                                                                   |
| What was proposed when the assembly changed the agenda, without who proposed it                                                                                       | To show the previous and the new agenda                                                           | Members                                                                                                                                 | Stays, with the agenda of the event                                                                                                                                                               |
| Delegates, proxies and signed letters. For a signature in the app: the typed name, the account and the time. For a proxy: who accepted or declined it, and when       | To check who may vote for an organisation                                                         | The team, the organisation, the people involved and the coordinators of its region. The letter: only the team and who sent or signed it | 12 months after the first day of the event                                                                                                                                                        |
| Who coordinates a region                                                                                                                                              | To show them the registrations of that region                                                     | Administrators                                                                                                                          | When an administrator takes them out of the region, or together with the account                                                                                                                  |
| Proposals and who submitted them                                                                                                                                      | The decisions of the assembly                                                                     | Members, once published                                                                                                                 | Never by itself                                                                                                                                                                                   |
| Topics about a person, such as a candidate                                                                                                                            | To ask candidates questions                                                                       | Members                                                                                                                                 | Never by itself                                                                                                                                                                                   |
| Reports that a live question was already answered                                                                                                                     | To help the moderators                                                                            | Moderators                                                                                                                              | Together with the message or the account                                                                                                                                                          |
| Who is banned                                                                                                                                                         | To keep out people who misuse the app                                                             | Administrators                                                                                                                          | When an administrator lifts the ban or removes the member                                                                                                                                         |
| Badges                                                                                                                                                                | A bit of fun                                                                                      | The person and the team that manages badges                                                                                             | Together with the account                                                                                                                                                                         |
| Follows, notifications and devices for phone notifications                                                                                                            | To tell people what changed                                                                       | Only the person                                                                                                                         | Notifications after 90 days. A device when the person switches it off or signs out                                                                                                                |
| Events of linked Google Calendars: title, time, place and description. Not the guests, and no private events                                                          | To show them in the calendar                                                                      | Members                                                                                                                                 | When somebody unlinks the calendar, deletes the event at Google or stopped sharing it two weeks ago. Otherwise a year after the event                                                             |
| Personal address to show the calendar in another calendar app                                                                                                         | To show the dates of the app there                                                                | Only the person. Whoever has the address can read the calendar                                                                          | When the person stops it, or together with the account. It stops working after a year without signing in                                                                                          |
| Reading statistics, with a code instead of a name                                                                                                                     | To see how many people read something                                                             | People with that permission, as numbers only                                                                                            | After 3 years and 1 month                                                                                                                                                                         |
| Activity log: who did or changed what, and when people with extra rights signed in                                                                                    | To find mistakes and misuse                                                                       | Administrators and the Audit Commission role                                                                                            | Names and details after 36 months. You can change this to 24 months or more                                                                                                                       |
| E-mails waiting to be sent, with the address                                                                                                                          | To send them                                                                                      | Nobody                                                                                                                                  | About a week after sending                                                                                                                                                                        |
| Technical log of the server: which page was asked for and when, without name or IP address                                                                            | To solve problems                                                                                 | Whoever manages the server                                                                                                              | Depends on your server                                                                                                                                                                            |

Whoever manages the server can read the whole database and all files. Keep that group as small as possible, above all while a secret vote is open.

## What leaves your server

- **ESN Accounts** checks who signs in, and so knows that somebody signs in to your app.
- **Your e-mail provider** gets the address and the text of each e-mail. When somebody sends a test from Settings, the provider gets the chosen address and a rendered example. The address does not change any account or template.
- **Google, Apple, Mozilla or Microsoft** deliver notifications to phones and laptops, only for people who switch them on. They see when a device gets something, but not what it says. You can switch this off for everybody under **Settings > Parts of the App**.
- **Google** sees that your server asks for a Google Calendar, only if your team links one. It learns nothing about your members.
- **Google, Apple, Microsoft or another calendar service** reads the calendar, only for people who add it to their own. It gets the same dates that every member sees, including those of linked Google Calendars.
- **YouTube or Vimeo** see the IP address of people who press play on the live stream. The app loads nothing from them before that.

Some of these companies are outside the EEA. The EDPB explains [what you have to check then](https://www.edpb.europa.eu/sme/be-compliant/international-data-transfers_en).

The app has no advertising, tracking or analytics by other companies. It only sets cookies that are needed to sign in, so it needs no cookie banner. If somebody chooses light or dark, or sees or closes the hint to install the app, their browser remembers that; it is not sent to the server. That changes if you add something yourself.

## What to put in your privacy policy

Write for the people who use the app, in plain language. Tell them ([GDPR, articles 13 and 14](https://eur-lex.europa.eu/eli/reg/2016/679/oj)):

1. who you are, and how to reach you about privacy;
2. which data you have and where it comes from, including ESN Accounts;
3. what you use it for, and your legal basis. See the next paragraph;
4. who gets it: use [the list above](#what-leaves-your-server) and add your hosting company;
5. whether it leaves the EEA;
6. how long you keep it;
7. their rights: to see, correct, delete or receive their data, to limit its use, and to object;
8. that they can complain to the data protection authority.

Also mention two things that people do not expect: the **activity log**, and that the database remembers **who wrote an anonymous message** until 30 days after the topic closed.

**Legal basis** means the reason why the law lets you use the data. There are [six](https://www.edpb.europa.eu/sme/be-compliant/process-personal-data-lawfully_en). For running an assembly, associations often look at "legitimate interests", or at a legal obligation where the law tells them to keep something. Consent fits things people can freely refuse, such as phone notifications. You have to choose, and write down why.

### Where to start writing

Do not start with an empty page:

- **Look at what your organisation already has**, such as the privacy policy of its website. Often you only have to add this app to it.
- **Your national data protection authority** may have examples in your own language that follow your own law. The EDPB [lists practical help for small organisations per country](https://www.edpb.europa.eu/sme/find-practical-info/practical-resources-for-smes_en).
- **[GDPR.eu has an example text](https://gdpr.eu/privacy-notice/)** in English that you can fill in. It is written for companies and is not an official website, so take out what does not fit.

Then fill it in with [what the app stores](#what-the-app-stores), [what leaves your server](#what-leaves-your-server) and [how long you keep it](#how-long-to-keep-data). Take out the parts of the app that you switched off. Have it approved by the person responsible for data protection in your organisation before you publish it.

## How long to keep data

The GDPR gives no number of months. The rule is: **no longer than you need it**, and you must be able to explain why. The app does most of it for you.

**What the app deletes by itself**, every night and for good:

- after 12 months: applications and their files, also the copies of those files in Q&A topics, speakers' lists, points of order and amendments to the agenda, registrations of delegates and proxies with the signed letters, and the e-mail addresses in voter lists;
- after 3 months: the IP address and browser of voters;
- 30 days after a topic closed: who wrote its anonymous messages;
- after a week, but not around an assembly: uploaded files and pictures that nothing uses;
- after 36 months without signing in: the account. Its owner gets an e-mail 30 days before and keeps the account by signing in.

You can change these periods under **Settings > Privacy**, except the one for anonymous messages.

**What it never deletes by itself**: votes, results, who held which seat, proposals, decisions, topics, questions and answers.

**You are warned.** Before the first deletion after 3 or 12 months, administrators get an e-mail 30 days ahead with what will go. They can postpone it by three months. From two weeks before an assembly until 90 days after it, nothing with these periods is deleted, and no account either.

These periods are suggestions, not rules from the law. Think about this before you keep them:

- **Is the information already in the signed minutes?** Do that first. Who spoke and which points of order were made are gone from the app afterwards.
- **Can somebody still challenge a decision?** Your statutes or national law may give people time for that. Keep the proof of who was allowed to vote until then.
- **What do your own statutes say?** The ESN Statutes of July 2026, for example, want the voting material of the General Assembly to be available for at least 60 days after the results (38.10), and the original minutes in a register (40.2). National Organisations have their own statutes and national law.

Keep the official record, such as signed minutes, outside the app. The GDPR does not make you delete records that the law tells you to keep. But keep only what the record needs: the result of a vote, not everybody's IP address.

## When somebody asks about their data

People can ask what you have about them, or ask you to correct or delete it. **You have one month to answer** ([EDPB](https://www.edpb.europa.eu/sme/be-compliant/respect-individuals-rights_en)). First make sure that the person is who they say they are.

- **To see or receive their data.** Everybody can use **Download my data** on their own profile page. It does not have what others wrote about them, files on your own computers, or what is in backups. For people without an account, such as guests in a vote, collect it by hand with [the table](#what-the-app-stores) as a list. Leave out the data of other people.
- **To correct it.** Name, e-mail address and section come from ESN Accounts. The person changes them there and signs in again.
- **To delete it.** Use **Settings > Privacy > Remove a member's data**. It deletes the account, applications with their files (also the copies in Q&A topics), drafts and badges. A signed letter of a delegation stays. Questions and answers stay under the name "Former member", and votes stay counted.

After removing somebody, check these by hand:

- topics that are about them, and texts by others that name them;
- seats that have a person's name, and guests who voted with a code. The app cannot take a guest out of a finished vote; you can only delete the whole vote;
- files that people downloaded, and old backups.

You may refuse to delete something when the law requires you to keep it, or when you need it for a legal claim. Tell the person why, within the same month, and that they can complain to the authority.

## When something goes wrong

A **data breach** is more than a hacker. A voter list sent to the wrong person, a stolen laptop with a backup, or an administrator account that somebody else can use are breaches too.

1. **Stop it.** Take away the access, change the passwords, and switch the app off if you have to: `docker compose stop`.
2. **Write down** what happened, when you found out, whose data it is and what you did. This is always required, also for a small breach.
3. **Tell the data protection authority within 72 hours** after you found out, unless a risk for people is unlikely. If you do not know everything yet, report what you know and add the rest later.
4. **Tell the people** without delay when the risk for them is high.
5. If the cause may be in the app, [report it privately](https://github.com/Piratepie/GA-app/security/advisories/new) to the makers. Do not send personal data.

The EDPB has a [short guide](https://www.edpb.europa.eu/sme-data-protection-guide/data-breaches_en). The EU is discussing changes to these rules, among them a longer deadline. In December 2026 they were not in force, so check the guide for the current deadline.

## Keeping it safe

- **Update every month**, also when nothing is broken. An outdated app is the most likely way in. [How to update](./install.md#update).
- **Update the server too**, and switch on automatic security updates if your server has them.
- **Let nobody share an account.** Use two-step login at your hosting company, domain, e-mail and backup accounts.
- **Do not download what you do not need.** The app can delete its own data, but not the copy in somebody's Downloads folder. Exports of voter lists contain e-mail and IP addresses.
- **Do not ask applicants for more than you need.** No identity documents, no health data. For each document you ask for, choose whether members may read it in a Q&A topic. It is private unless you tick **Public**.
- **Do not put real people in a test installation or a rehearsal.**

### Backups

- `backup.sh` makes a full copy with all personal data, and then deletes copies older than 30 days, except the newest three. Change this with `BACKUP_DAYS` in `.env`. **Copies on another machine are yours to delete.** Did you install the app before 2027? Then replace your `backup.sh` with the one in the `deploy` folder of the repository, because an update of the app does not change it.
- The copies are not encrypted. Store them somewhere encrypted that only a few people can open.
- **A restored backup brings deleted data and people back.** The app deletes old data again later. Keep a short list of the usernames you removed since that backup, remove them again, and delete the list when the backup is gone.

## When you stop

Do not leave an app online that nobody looks after. Agree who does this, before the last person who knows the app leaves:

1. save the signed minutes and results that you have to keep, outside the app;
2. run `docker compose down --volumes` in the folder of the app. **This deletes the database and all files for good**;
3. delete the backups, the `.env` file and the server;
4. end the contracts and the domain name, and tell ESN Accounts that the address is no longer yours.
