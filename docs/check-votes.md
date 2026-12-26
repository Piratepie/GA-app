# Check the votes by hand

For whoever wants to be sure that the app counts correctly, before a real assembly depends on it. You hold three small votes with made-up countries and compare what the app says with the results on this page. You need a laptop, a phone and a free GitHub account, but no technical knowledge.

**The results here do not come from the app.** They were calculated from the Statutes of ESN International of July 2026, and the article is always mentioned. If the app says something else, do not change this page: [report it](#when-something-is-different).

You can stop after every part and continue later in the same demo.

## Start

1. Start a new [online demo](./online-demo.md#start) on your laptop and sign in as Ada Admin, who leads the votes.
2. Open the same demo on your phone, with steps 2 to 4 of [Open the app for others](./test-session.md#open-the-app-for-others). The phone is for the voters: Vera, Vito and Paula. To become the next person, choose **Sign out** on the profile and sign in again.

## Part 1: Prepare the assembly

Everything in this part is for Ada, on the laptop.

### The countries

Under **Configurations > National Organisations**, fill in these Sections. Switch off **Right to vote** for Germany, France and Poland, and save.

| Country     | Sections | Who votes                            |
| ----------- | -------- | ------------------------------------ |
| Netherlands | 15       | Vera                                 |
| Italy       | 4        | Vito                                 |
| Spain       | 7        | Paula                                |
| Portugal    | 3        | Paula, because Spain holds its proxy |
| Estonia     | 1        | Paula, because Spain holds its proxy |

### The weights

1. Under **Configurations > Events**, make the event **Vote check**, with a first day about two months from now.
2. On the same screen, choose **Archive** for **Spring General Assembly (demo)**. The app always shows the assembly that is going on, or else the next one. While the one of the demo is there, the **Voting** page leaves out most of your votes.
3. Go to **Voting > Voting weights**, choose **Vote check** and publish the weights.

Compare them with this table:

| Country     | Equal share | Share by Sections   | Weight   | Votes  |
| ----------- | ----------- | ------------------- | -------- | ------ |
| Netherlands | 10%         | 15 of 30, so 25%    | 35%      | 21     |
| Italy       | 10%         | 4 of 30, so 6.667%  | 16.667%  | 10     |
| Spain       | 10%         | 7 of 30, so 11.667% | 21.667%  | 13     |
| Portugal    | 10%         | 3 of 30, so 5%      | 15%      | 9      |
| Estonia     | 10%         | 1 of 30, so 1.667%  | 11.667%  | 7      |
| **Total**   | **50%**     | **50%**             | **100%** | **60** |

Half of the weight is shared equally among the countries with the right to vote: 50% divided by 5. The other half is shared by Sections: 50% divided by 30, times the Sections of the country (38.2). Germany, France and Poland have many Sections, but without the right to vote they do not count. The app writes the weights as whole votes, so that it never has to round: 21 of 60 is exactly 35%.

### The delegates and proxies

Go to **Voting > Delegates and proxies** and choose **Vote check**. Use **Enter** for each country:

1. **Netherlands:** add Vera as a delegate.
2. **Spain:** add Paula as a delegate.
3. **Portugal** and **Estonia:** under **Who casts your vote?**, choose **Another National Organisation, by proxy**, and then Spain.
4. **Italy:** first try to give its proxy to Spain too. **The app has to refuse this**, because nobody may hold more than two proxies (38.4). Then choose **Our own Voting Delegate** and add Vito.

### The roll call and the votes

Make these four with **Voting > New voting session**:

| Name              | Type of vote |
| ----------------- | ------------ |
| Check: roll call  | Roll call    |
| Check: no quorum  | Public vote  |
| Check: majorities | Public vote  |
| Check: secret     | Secret vote  |

Do this for each of them:

1. Switch on **Seats have different numbers of votes** and choose the event **Vote check**. **Do not forget the switch.** Without it, every country has one vote.
2. Under **Voters**, choose **Add all NOs with their voting weight** and then **Give them their seats**.
3. Under **Ballots**, add the questions from the tables below. A roll call has none. The options are **Approve** and **Reject**, unless the table says otherwise.
4. Choose **Publish session** in the first tab. Do not start the voting yet.

**Check: no quorum**

| Question      | Required majority |
| ------------- | ----------------- |
| N1 Buy a boat | Simple            |

**Check: majorities**

| Question               | Required majority | Options                     |
| ---------------------- | ----------------- | --------------------------- |
| M1 Budget              | Simple            |                             |
| M2 New Section         | Qualified (⅔)     |                             |
| M3 Change the Statutes | Qualified (⅔)     |                             |
| M4 Overturn a decision | Qualified (⅔)     |                             |
| M5 New logo            | Simple            |                             |
| M6 President           | Simple            | Anna, Boris, Carla          |
| M7 Next host           | Relative          | Atlantis, Camelot, Moonbase |

**Check: secret**

| Question           | Required majority |
| ------------------ | ----------------- |
| S1 Remove a member | Qualified (⅔)     |
| S2 Year plan       | Simple            |

## Part 2: The quorum

Open **Manage** of **Check: roll call** in one tab, and **Manage** of **Check: no quorum** in another. In the roll call, mark only the countries in the table as present. Read in the other tab whether the quorum is reached.

A normal decision needs more than half of the votes (33.6 and 38.5):

| Present                  | Votes    | Share  | Expected                                    |
| ------------------------ | -------- | ------ | ------------------------------------------- |
| Netherlands, Italy       | 31 of 60 | 51.67% | **Reached**, only just                      |
| Netherlands, Portugal    | 30 of 60 | 50%    | **Not reached**: half is not more than half |
| Spain, Portugal, Estonia | 29 of 60 | 48.33% | **Not reached**, only just                  |

A change of the Statutes needs more than half of the countries, whatever their weight (70.3). In **Check: no quorum**, choose **Edit details** and set **Quorum** to **More than half of the seats**. The answers now turn around:

| Present                  | Countries | Expected        |
| ------------------------ | --------- | --------------- |
| Netherlands, Italy       | 2 of 5    | **Not reached** |
| Spain, Portugal, Estonia | 3 of 5    | **Reached**     |

Dissolving the association needs at least four fifths of the countries (73.2). Set **Quorum** to **Four fifths of the seats**:

| Present                             | Countries | Expected                                      |
| ----------------------------------- | --------- | --------------------------------------------- |
| Spain, Portugal, Estonia            | 3 of 5    | **Not reached**                               |
| Netherlands, Italy, Spain, Portugal | 4 of 5    | **Reached**: here, exactly four fifths counts |

### A vote without a quorum

1. Set **Quorum** back to **More than half of the votes**, and mark only Spain, Portugal and Estonia as present.
2. Start the voting in **Check: no quorum**. **The app has to warn you** that the quorum is not reached. Start it anyway.
3. On the phone, as Paula, vote **Approve** for Spain only.
4. As Ada, stop the voting and publish the results.

Expected: 13 votes for and none against, and still **no valid decision**, because there was no quorum (33.6). The results say **Quorum not reached** next to the question, without a winner. The **Decisions** page says that nothing was decided.

## Part 3: The majorities

Mark all five countries as present in the roll call. Start **Check: majorities** and keep it open for two hours. Now let everybody vote **on the phone**:

| Question               | Vera: Netherlands (21) | Vito: Italy (10) | Paula: Spain (13) | Paula: Portugal (9) | Paula: Estonia (7) |
| ---------------------- | ---------------------- | ---------------- | ----------------- | ------------------- | ------------------ |
| M1 Budget              | Approve                | Approve          | Reject            | Reject              | Reject             |
| M2 New Section         | Approve                | Approve          | Reject            | Approve             | Reject             |
| M3 Change the Statutes | Approve                | Reject           | Approve           | Reject              | Approve            |
| M4 Overturn a decision | Approve                | Reject           | Approve           | Abstain             | Abstain            |
| M5 New logo            | Approve                | Reject           | Reject            | Approve             | Reject             |
| M6 President           | Anna                   | Carla            | Boris             | Anna                | Boris              |
| M7 Next host           | Atlantis               | Moonbase         | Camelot           | Camelot             | Moonbase           |

As Ada, close the vote and publish the results. Compare them on the laptop **and** on the phone:

| Question               | Votes                                | Percentages            | Expected           | The app says                  |
| ---------------------- | ------------------------------------ | ---------------------- | ------------------ | ----------------------------- |
| M1 Budget              | 31 for, 29 against                   | 51.67% and 48.33%      | **Adopted**        | Elected: Approve              |
| M2 New Section         | 40 for, 20 against                   | 66.67% and 33.33%      | **Not adopted**    | Required majority not reached |
| M3 Change the Statutes | 41 for, 19 against                   | 68.33% and 31.67%      | **Adopted**        | Elected: Approve              |
| M4 Overturn a decision | 34 for, 10 against, 16 abstentions   | 77.27% and 22.73%      | **Adopted**        | Elected: Approve              |
| M5 New logo            | 30 for, 30 against                   | 50% and 50%            | **Tie**            | Tie: nobody is elected        |
| M6 President           | Anna 30, Boris 20, Carla 10          | 50%, 33.33% and 16.67% | **Nobody elected** | Required majority not reached |
| M7 Next host           | Atlantis 21, Camelot 22, Moonbase 17 | 35%, 36.67% and 28.33% | **Camelot**        | Elected: Camelot              |

Why:

- **M1:** two countries are for and three are against, but the weight decides (38.1), and 31 is more than half of 60.
- **M2:** 40 of 60 is exactly two thirds. It has to be **more** than two thirds (33.2(c)).
- **M3:** 41 of 60 is one vote more than two thirds.
- **M4:** abstentions do not count for the majority (33.2(c)). 34 of the 44 votes for and against is enough. 34 of all 60 would not be.
- **M5:** after a first tie the vote is repeated, and after a second tie the proposal has not passed (33.7). The app does not start the second vote by itself: the chair does.
- **M6:** Anna has exactly half, and an election needs more than half. Anna and Boris go to a second round (43.4(c)), which the chair starts as a new vote.
- **M7:** the most votes are enough for a relative majority (33.2(a)). The country with the largest weight chose something else and still loses.

This was a public vote, so everybody may see who chose what (33.3(a) and 38.9). Open **How each seat voted** and compare it with the first table.

## Part 4: The secret vote

Now swap the devices: Ada leads on the phone, and the voters use a private window on the laptop. All five countries are still present, but **Vito does not vote**.

As Ada, start **Check: secret**. The others vote:

| Question           | Vera: Netherlands (21) | Vito: Italy (10) | Paula: Spain (13) | Paula: Portugal (9) | Paula: Estonia (7) |
| ------------------ | ---------------------- | ---------------- | ----------------- | ------------------- | ------------------ |
| S1 Remove a member | Approve                | does not vote    | Approve           | Reject              | Reject             |
| S2 Year plan       | Reject                 | does not vote    | Approve           | Approve             | Abstain            |

As Ada, stop the voting and publish the results. Compare them on both devices:

| Question           | Votes                                              | Percentages       | Expected    | The app says     |
| ------------------ | -------------------------------------------------- | ----------------- | ----------- | ---------------- |
| S1 Remove a member | 34 for, 16 against, 10 did not vote                | 68% and 32%       | **Adopted** | Elected: Approve |
| S2 Year plan       | 22 for, 21 against, 7 abstentions, 10 did not vote | 51.16% and 48.84% | **Adopted** | Elected: Approve |

Why:

- **S1:** a two-thirds majority is counted over the votes that were cast (33.2(c)). Italy is present but does not vote, so it does not count: 34 of 50 is more than two thirds. Article 38.5 speaks of the countries "present or represented". This page reads that as who may vote, and not as a larger number to divide by. With Italy included, 34 of 60 would not be enough.
- **S2:** 22 of the 43 votes for and against is just more than half.

### Is it really secret?

Now try to find out, as Ada, who chose what. Look at:

- the results, and the Excel file with the results;
- **Manage > Voters**, and the voter list that you can download there;
- the **Decisions** page;
- **Configurations > Activity Log**.

Expected: you can see **that** Vera and Paula voted and Vito did not, but nowhere **what** somebody chose (33.3(b)).

You can work out some choices with a calculator, because there are only five countries and each has a different weight. That is not a leak in the app: it happens in every weighted vote with exact totals. With many countries it is much harder, but one country that votes against all others can still be recognised by its weight. Keep that in mind before you publish the exact numbers of a sensitive vote.

## When you are done

Write down the date, the version, and which laptop, phone and browsers you used. Then [delete the demo](https://github.com/codespaces), because anybody with its address can open it.

### When something is different

1. Look at **How each seat voted**, or do the vote once more. A wrong choice is easily made. In the secret vote you cannot look it up.
2. Check that the weights are the same as in part 1, and that every vote has 60 votes in total.
3. Is it still different? Take a screenshot and [open an issue](https://github.com/Piratepie/GA-app/issues/new/choose). Do not use the app for real votes until somebody has explained the difference. Did you find out who chose what in the secret vote? Then [report it privately](https://github.com/Piratepie/GA-app/security/advisories/new).

### If your organisation has other rules

The app follows the Statutes of ESN International unless you change the majority rules under **Configurations > Assembly Rules**. In a copy with other rules, work out the expected results again from your own statutes before you vote, and never from what the app shows. The votes here are chosen to be close, so most mistakes change a result: counting countries instead of weights, accepting exactly two thirds, or counting abstentions and absent countries.

This page does not check a show of hands, guests who vote with a link, or a very large assembly.
