# Organise a test session

For whoever leads the [test group](./test-group.md). You start one copy of the app, and everybody joins it from their own phone. You need a computer and a GitHub account; the testers need neither.

Six to twelve testers is a good number. Ask for both iPhones and Android phones, and for people who have never seen the app.

## Before

1. Choose a date, make a video call and send the [invitation](#invitation).
2. Make the feedback form from the [questions below](#feedback-form).
3. Give every tester a person. Give one person to one tester only, because a person can vote once. Fill them in this order: Vera, Ruben, Paula, Vito, Nora, Greta, Dieter, Felix, Pola, Ilaria, Sergio. You are Ada, the chair, or give that role to somebody who chairs meetings.
4. On GitHub, open [Settings > Codespaces](https://github.com/settings/codespaces) and set **Default idle timeout** to 240 minutes. Otherwise the app stops after half an hour in which nobody does anything. This counts for copies that you make afterwards.
5. **Try all of this once with two phones, a few days before.** One phone should use mobile data and not be signed in to GitHub.

## Open the app for others

1. Start a new [online demo](./online-demo.md#start) on your computer, half an hour before the session. Take a new one for each session, so that the votes are open again.
2. In the tab with the technical panels, open **Ports**. Right-click port 3000 and choose **Port Visibility > Public**.
3. Copy the address of that port and open it on your phone. That is the link for the testers.
4. Leave the tab with the technical panels open until the end.

Anybody with the link can now come in and also be the chair. That is fine for made-up data, but send the link to the testers only, and close the app afterwards. If the demo stopped in between, check that the port is still public.

## The hour

| Minutes  | What                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0 to 10  | Say that you test the app and not the people. Send the link and the form. Everybody signs in as their person.                                          |
| 10 to 20 | "Find out what we are discussing now, and vote." Do not help for the first minute. The chair closes the vote and publishes the result.                 |
| 20 to 30 | "Ask for the floor." The chair gives it to two or three people, who really say something in the call.                                                  |
| 30 to 40 | "Ask a question about the budget without your name, and support a question of somebody else." The chair goes on to the next host and starts that vote. |
| 40 to 50 | The tasks in the [guide](./test-group.md#what-you-do) that are left, or look around.                                                                   |
| 50 to 60 | Everybody fills in the form while you are still there. Then ask: what was the first moment you did not know what to do?                                |

Say what people should achieve, not where to press. Write down who gets stuck where, because people forget it or blame themselves. Ask "What did you expect?" instead of explaining how it works.

## After

1. [Delete the demo](https://github.com/codespaces). The link then stops working.
2. Put the same problems together and make an [issue](https://github.com/Piratepie/GA-app/issues/new/choose) of each, without names. Start with what stopped somebody from voting or speaking, then what several people ran into.
3. Tell the testers what you will change, and what not. People who hear that come back.
4. Delete the answers and screenshots when you have worked them out. They can hold personal data.

## Invitation

> Hi! I am looking for people to try a new app for General Assemblies, on their own phone. We hold a small made-up assembly in an online call: you ask for the floor, vote, and tell me where you got stuck.
>
> When: [date and time], one hour, feedback included
> You need: a phone and the call. No account, no preparation, no technical knowledge
>
> The app is not finished, so you will find mistakes. That is the point: what is unclear to you now can be fixed before a real assembly uses it.
>
> What to expect: https://github.com/Piratepie/GA-app/blob/main/docs/test-group.md
>
> Do you want to join? Tell me before [date], and whether you have an iPhone or an Android phone.
>
> This is a volunteer project, not an official ESN website.

## Feedback form

A Google Form works well. Switch off collecting e-mail addresses and the limit of one response, and do not add a question to upload files: for a limit or an upload, Google asks people to sign in. Testers send screenshots to you.

Text above the form: _One form for each thing you noticed. Short answers and simple English are fine. Please leave out real names, e-mail addresses and passwords. Did you see how somebody voted? Do not write it here, but tell the organiser._

| Question                                                    | Kind of answer                                                                                                    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Who did you play? \*                                        | List: the people you gave out, and "I tried it alone"                                                             |
| What did you want to do? \*                                 | Long. Example: "Ask for the floor while a vote was open."                                                         |
| What did you expect?                                        | Long                                                                                                              |
| What happened? \*                                           | Long. "Copy any message you saw."                                                                                 |
| How much did it bother you? \*                              | One of: It went well and I want to say so / A small thing / It slowed me down / I needed help / I could not do it |
| Which phone or computer, and which browser?                 | Short. Example: "iPhone 13 with Safari"                                                                           |
| May we ask you more about this? Then leave your first name. | Short                                                                                                             |

Questions with \* are required.
