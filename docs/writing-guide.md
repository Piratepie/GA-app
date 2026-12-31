# Code and docs that the next team can read

The people who maintain this app change about every six months, and AI writes most of the code. So write for somebody who sees it for the first time, learned English at school, and has to fix something this week.

Tools already check formatting, types, unused variables and the borders between features. This page is about what a tool cannot judge.

## Before you write

- **Search first.** Look for a helper, component or rule that does the same, by what it does and not only by the name you would give it. Good places are `apps/web/src/components`, `apps/web/src/lib`, `apps/api/src/core` and `packages/shared`. A second version of a rule is the worst kind of copy: sooner or later the two disagree.
- **Two features need the same thing?** Move it to one of those places instead of copying it.
- **You found a mistake?** Search for the same mistake elsewhere, and repair the shared cause.

## Code

- **Use whole words that say what something means:** `withoutHolder`, not `miss` or `data2`. Use the word that the code already has for it; [Words in the code](./architecture.md#words-in-the-code) has the ones that surprise people.
- **A function does one thing that its name can tell.** If you need "and" in the name, or have to scroll to follow it, split it where the subject changes. A long list of routes or fields may stay long.
- **Deal with the exceptions first and return**, so that the normal case is not buried in nested `if`s. Do not put a `? :` inside another one.
- **Build what is needed now.** No option, setting or layer for a wish that nobody has yet.
- **Delete what your change makes unused**, also texts, tests and packages. Git remembers it.

## Comments

Write a comment only for what the code cannot say: a reason, a rule from the Statutes with its number, a trap, or what goes wrong without this line. Text on the screen never has the number of an article: every organisation has statutes of its own.

```ts
// Says what the next line already says
// Check if the topic is closed
if (topic.isClosed && !isProcedural) throw topicClosed();

// Says why
// A closed topic takes no new questions, but one about the procedure is always possible.
if (topic.isClosed && !isProcedural) throw topicClosed();
```

When you change code, read the comments around it too. A comment that is wrong is worse than none. Leave out how the code used to be and which request led to it: that belongs in the commit.

## Documentation

Change it in the same pull request as the code. Write each fact in one place and link to it from others:

| What you want to tell                               | Where it goes                                                              |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| Why this line is here                               | A comment in the code                                                      |
| How a part works, and what to do to extend it       | [Architecture](./architecture.md)                                          |
| What a table is for, and how tables belong together | [Data model](./data-model.md)                                              |
| Which tool or package we use, and why               | [Tech stack](./tech-stack.md)                                              |
| Why we chose this, what we left out, what is open   | [Decisions and status](./HANDOFF.md), in one or two lines                  |
| How to install, test or use something               | The guide for that task, under [Find your way](../README.md#find-your-way) |
| What an AI agent must not miss in one part          | A few lines in `.claude/rules`, with a link to the page that explains it   |
| What changed, and why now                           | The commit and the pull request                                            |

- Start with what the reader has to know or do. Use short sentences and common words, and explain a term the first time.
- Leave out what the reader can see in the code or on the screen, and numbers that change, such as how many tests there are.
- Write names of files and code in `backticks`, and places in the app as **Settings > Privacy**, exactly as they are called. Then a search finds them when the name changes.
- Every time you add to a page, look for something on it that can go. Make a new page only for a new reader or task.

## Before you send it in

Read your whole change once as that new person, without the conversation or the knowledge you had while writing it. Where you have to stop and think, change the code first, then its names, and add a comment only if that is not enough.
