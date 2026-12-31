# Visual style

The app follows the spirit of ESN's Visual Identity Manual (the VIM, version of October 2020). Where a printed manual does not suit an app, readability comes first. This page says what we took over, where we depart from it and why.

![The calendar on a laptop and the list of votes on a phone](./images/visual-style.png)

## What comes from the manual

| Manual                                                                       | In the app                                                                                                 |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Five ESN colours that "cannot be altered" (page 8)                           | `--esn-*` in `apps/web/src/index.css`, with the exact values. `theme.test.ts` checks them.                 |
| "A combination of two is usually enough" (page 8)                            | Neutral grey for the app frame, ESN blue for the main action and ESN cyan for where you are.               |
| A coloured accent per chapter                                                | Navigation marks the current destination with a fill and a label, not a decorative strip per section.      |
| All five colours on the cover                                                | `CoverBand`, on the login, error and guest voting pages. On a laptop it fills a quarter of the login page. |
| Display font for titles, Lato for text (page 9)                              | Poppins for everything, as in the app before this one.                                                     |
| White pages, flat blocks, pale cyan panels                                   | White pages without boxes; a tint marks the current item in a list.                                        |
| The ESN star, unchanged and with free space around it (pages 7 and 10 to 15) | `EsnBrandMark` and the app icons have the exact shape from the manual.                                     |

## Where we depart from it

- **Poppins instead of Kelson Sans and Lato.** It is the font of the app before this one, so people recognise the app, and it has the SIL Open Font License. Titles are medium (500), badges and the names of columns semibold (600). To use another font in your own installation, change `--font-sans`.
- **Black text on cyan, magenta, green and orange.** The manual also puts white on them. White is too hard to read there: WCAG 2.1 AA asks for a contrast of 4.5, and white reaches 2.2 to 4.3. Behind white text, such as on the button to appreciate, magenta is `--esn-pink-fill`, a slightly darker shade from the app before this one.
- **No bright colours for text on white.** In the app they mark status, not whole sections. Links are dark blue. Category indicators have a text label and a darker shade when used for text (`--esn-orange-text`, `--esn-pink-text`, `--esn-green-text`).
- **Red, green and amber for errors, success and warnings.** People know these from other apps, and the ESN colours have no meaning of their own.
- **The star next to the name of the app instead of the full logotype.** The descriptor "Erasmus Student Network" would be unreadable at that size. Star on the left and name on the right is how the manual builds event logos (page 17).

## Icons

The icons come from `lucide-react`. One icon has one meaning, so look here before you add one:

| Icon                              | Meaning                                            |
| --------------------------------- | -------------------------------------------------- |
| The icons in `navRegistry.ts`     | The parts of the app, in the menu                  |
| `ChevronLeft`                     | Back                                               |
| `X`                               | Close, or take something out of a list             |
| `Ellipsis`                        | More actions, or more parts of the app             |
| `FileText`                        | A file or document                                 |
| `ExternalLink`                    | Opens another website                              |
| `Link2`                           | Copy the link                                      |
| `Bell`, `BellPlus` and `BellRing` | Notifications, follow, and following               |
| `History`                         | Earlier versions                                   |
| `Download` and `Upload`           | Get a file, and choose one to import               |
| `Hand`                            | A procedural question, and a vote by show of hands |
| `PartyPopper` and `ThumbsUp`      | Applause for an answer, and support for a question |
| `Search` and `ListFilter`         | Search, and filters                                |
| `Lock`, `Eye` and `UserCheck`     | A secret vote, a public vote and a roll call       |

Actions in the menu of a page or a row have the icon of what they do.

## Dark mode

The app follows the setting of the device. Everybody can switch with the sun or moon in the menu, next to the notifications; the browser remembers it, so a phone and a laptop can differ.

- The menu is dark on every page, as the bar of the app before this one. A lighter grey with white text marks where you are. On a dark page the menu is a little darker than the page, and nothing is quite black. The five ESN colours and the star stay exactly the same.
- **A projector has the colours that whoever opens it chose**, light or dark. Only the code to scan is always dark on white.
- **Paper is always white.** The dark colours do not count when printing.
- Without a logo for dark pages, the usual one is shown on a white block. Pictures inside a text also get a white background, because many are dark on transparent.
- `apps/web/public/theme.js` chooses the colours before the page appears, so that it does not flash white. After that `apps/web/src/lib/theme.ts` takes over.

## The logo

- Never rotate, outline, recolour, crop or animate the star, and add no shadow. Do not use it as decoration, bullet or loading sign. One per screen is enough.
- An organisation can upload its own logo under **Settings > App > Appearance**. It replaces the star on the login page and in the header, and keeps its proportions.
- The ESN name and star belong to the Erasmus Student Network. The EUPL licence of the code does not cover them.

## When you build a screen

Give each screen a clear job. In the live desk, the current action comes first and large, and the next step stands below it. In a register, the controls go above the rows and the status goes beside the item. On a reading page, give the document a comfortable width and put administrative actions apart from the text.

A page should fit on a laptop screen of 1280 by 800 without scrolling. When it does not, first remove what nobody needs, then put facts and actions beside the text (`Columns`), and then divide it into tabs. A long text or list may scroll with the page: do not hide it in a box with its own scroll bar.

Use spacing, not vertical lines, to separate sections. Keep essential information in view and leave out metadata the reader does not need. Do not use accordions. Use a named dialog for a short task or a detail someone asked to see, a link for a full page, and tabs for separate parts of the same form.

On a phone, let one action lead. Put other commands in the page’s action menu. A dialog opens from the bottom and takes only the space it needs. Long content scrolls inside it; closing remains available and a primary footer action can stay in reach. At large text sizes, let controls wrap rather than making them smaller.

- Letters are small, as in the app before this one: text is `text-base` (14 pixels), notes and labels are 13, and nothing is smaller. The sizes are in `@theme` in `index.css`. A field to type in has 16 pixels on a touch screen, or an iPhone zooms in. `ProjectorFrame` has the same sizes a little larger: a title is 26 pixels and a question 16. Only the one question that the room discusses is as large as a poster: it opens in a window in front of the list, first with who asks it and which question of that person it is.
- Use the tokens (`bg-primary`, `bg-surface`, `border-border`, `text-muted-foreground`) and the parts in `components/ui`, no fixed colours. Then dark mode works by itself.
- For something that went well or wrong, use `success`, `warning` and `danger`. Each has a line or icon (`border-success`), a background (`bg-success-surface`) and the text on it (`text-success-text`). `bg-track` is the empty part of a bar.
- Look at the screen in dark as well. Put the class `light` on a part that has to stay light, such as around a QR code.
- Build one view for everybody. Rights add buttons to it, in the same place for all; do not name a page or a part after a role.
- **No cards.** A section, a list, a table, a ballot or the facts of a vote has no border, fill or shadow around it: a title and white space set it apart. Only what somebody chooses or types in has a border, such as a field or a button. An exception has to make the page much better. Nothing has a shadow but what lies above the page. A row that opens something gets a fill under the pointer. Lines stand between the rows of a list that people read through, such as topics and speakers, between the hours of a calendar and below the open tab. Everything starts at the left edge of the title. Only what lies above the page has a surface of its own: a dialog, a menu, a message. Only one button on the page has the colour of the main action.
- Every button is a `Button`, and a link that looks like one uses `buttonVariants`. `default` is the one thing to do here, `outline` anything else, `ghost` an icon or a small thing in a row, `destructive` takes something away for good, `link` goes somewhere, and `appreciation` says thank you. The sizes are `default`, `sm` in a row, `lg` for the main thing to do on a page, `icon`, `floating` for the one round button in the corner, and `header` for the top of a page, where a phone only has room for the icon. A `className` on a button only places it: no colours, heights or paddings.
- For things that happen in a fixed order, such as the programme or an application, use `Steps`.
- What people wrote in a topic looks as in the app before this one, without its cards: rows with a thin line between them. The first line has the name in bold and in orange (`text-esn-orange-text`), a colour that nothing else there has, so that people find it at once. Beside it stand the origin, and on the right the votes and what people can do, as icons. The words stand below it, and further details in grey. Your own has a blue edge. The question that the room discusses has larger words and says so above them. Questions and appreciations are lists beside each other, or tabs on a phone, each with its icon, its own filters and count. The filled buttons to write, blue and pink, are of the usual size and stand on the left. Who runs the topic has one icon in the row for the next step: **Discuss now** and then **Mark as completed**. Everything else is in the menu. Who can do nothing with a post sees no menu. Answers stand below their question, behind a thin line.
- The full screen of a live topic opens with a round button in the corner of the page (`size="floating"`), for everybody, also on Now. Never put it in a menu.
- The topics of the current assembly, and those of anything else that are open or will open, are a table with the filters above it: the topic, its category, who it is about, how many questions, when, and the status. The names of the columns sort it, and the number of topics stands below it. A topic that is open comes first until somebody sorts.
- The result of a vote looks as in the app before this one: a row for each option with its colour, votes and share, the ring (`Donut`) beside it and the outcome below it. The colours are `--chart-*` in `index.css`. The mark on the ring is the majority that was needed. The outcome has a trophy.
- Home says that the assembly is live, or when it starts, with one button to go there. Below it are the votes somebody still owes, or for who runs votes the ones that go on. Dates and news stand beside it. The current item, clocks, delays and the programme are only on Now and the agenda.
- For a list of things, use `Rows`: a table with the names of the columns in its first line, which has a fill, and a thin line between rows (`tableLines` and `tableHead` give a real `table` the same), where the title opens the thing. The row that matters now has the accent colour (`isMarked`). A row that `Rows` cannot make, such as an item of the agenda, takes its look from `rowClass`. Put the title first (`RowTitle`), then the facts somebody compares (`Cell`), a badge for the state, and buttons last (`RowActions`). Numbers stand on the right (`isNumber`). In a table with many rows, clicking the name of a column sorts them (`sort`). On a phone the cells stand below each other. `FilterBar` goes above the rows, once there are too many to see at a glance. When rows can be selected, `head` takes the place of the first line: a box for all of them, and once some are selected, what can be done with them. While rows are loading, `RowsSkeleton` keeps their place. For a few things on part of a page, use `ShortRows`.
- The page of a topic, a vote and a registration are built the same: the event above the title, its badges below it, the description, and then the main parts as `PagePart`, a large title with its icon at the other end and a thin line. Two parts stand beside each other in `PageParts`, equally wide. No fill behind a title, and no narrow column at the side.
- A vote that somebody casts for another organisation has a `ProxyBadge` with who holds it, on every page. How far a registration is, is in `DelegationSteps`.
- For a few things to choose from that have nothing to compare, such as links, documents and calls, use `Directory`: they stand beside each other, with their title as a link. An `IconTile` in front says what kind of thing it is, such as a form or a map.
- **Lists and dates look the same in every browser.** `Select` and `DateInput` keep the real field for the value, the keyboard and screen readers, and draw their own list and calendar. Do not style the ones of the browser: Firefox, Safari and Chrome each allow something else.
- News is a register like the votes: a small picture, the title with what it says in short, the event, who wrote it and when. Pinned articles come first. An article opens in a window above the page, and so does the form to write one, which has all its fields below each other.
- The votes of an assembly are a register: the name, the way of voting, the state, and the button to vote, with your seats below the name. The turnout and the result are on the page of the vote: a request for every row is too much when everybody opens this list at once. Who can vote sees one narrow column in the middle: for whom they vote in a green band, the questions, and the button to send below them. Who runs a vote has tabs at the top, with one column in the middle below them; only the lists of seats take all the room. It opens on what there is to do now: a thin bar with how many voted and the numbers below it (`IconFacts`), the buttons to run the vote, and then the seats it is about (`Step`). The questions look as the voters see them, with the buttons to change them beside each. A vote has its details at the left and the ballots at the right, as in the app before this one. On a phone the ballots come first. What somebody can do stands in a row right below what it changes, never in a panel at the side: more time and closing below the turnout, opening below the checklist, saving below the counts. Managing opens with the green round button in the corner (`FloatingLink`), and **Member view** at the top leads back.
- Something to read that belongs to a list, such as an article, opens in a window above the page where somebody chose it. It keeps an address of its own: link to it with `EditorLink` and add the address to `readingRoutes` in `routes.tsx`. Who opens that address from an e-mail gets the list behind it.
- A short form that needs no address of its own is a `FormDialog`: it waits, says what went wrong and closes by itself. Ask before deleting with `DeleteDialog`. Both use `useAttempt`, which is there for anything else that can fail.
- Choose a file that is used at once with `FileButton`.
- A form to add or change something is a `FormPage`. Link to it with `EditorLink`, and add its address to `editorRoutes` in `routes.tsx`: then it opens in a dialog above the page, and is a page of its own after a reload. It takes a list of `sections`, which become tabs, and takes care of unsaved work, errors, saving and going back. A form in another dialog uses `FormTabs`, and `DialogActions` for buttons that stay in sight. Both open the tab with the first field that is not right.
- A page to find something, old or new, is a `SearchPage`: a search field, filters, results and pages.
- Use `TextField`, `LongTextField`, `SelectField` and `SwitchField` for a text, a list and a switch with their label. For other controls use `Field` with `Input` or `Textarea`, which keeps the label and hint attached. The controls share the Tailwind `field-control` utility for size, focus and invalid states.
- The parts of a page are in `Page`, which gives every page the same space between them. A page of large parts, such as the list of votes, has `isOverview`.
- The page of one thing (a topic, a vote, a proposal, a decision, a call, a date) starts with `ItemHeader`: a large title, below it one line with the state, the kind in its own colour (`CategoryLabel`) and the facts, and at the other side what somebody can do. Any other page starts with `PageHeader`: the way back to the list (`back`), the title, its status, enough context to act, and the main action. In a dialog it gives the form its name, not a second page header. The page Now shows the page of the vote or the topic, with its heading. Decoration that says nothing new, such as a bar under a clock, does not belong on a page.
- Every page starts at the same left edge. `Columns` puts the main part next to facts and actions, and gives the main part a readable width when there is nothing beside it. `Section` is a part of a page with a heading, and `TabSet` with `usePageTab` shows one part at a time and keeps the open tab in the address.
- The line right above a list is `ListControls`, or `ListSearch`, which has it inside: which event (`EventSwitcher`), a search field, a part of the list, and in grey what there is to know about it. For a link in the header that opens a page or form, use `HeaderLink`.
- Controls are 44 pixels high on a touch screen and 36 with a mouse. The shared parts do this; do not set a height yourself.
- For links use `text-esn-cyan-text`. The name is older than this style: it is dark blue on a light page and cyan on a dark one.
- A text that people read has the title **Description**, and lines of at most 44rem (`RichText`). Documents and links stand below each other in `DocumentRows`: the kind of file, the name, the size or the website, and an icon for a download or a page that opens. A list in a text with only links gets the same rows. On a topic the documents stand beside the text.
- The agenda only shows for everybody but the team. It has the build of the list of topics: one line about its state below the title, one line of controls (event, day, list or calendar), and then the table. The box at the left ticks an item off, and the menu stands at the end of the row. **Edit** above it turns the whole table into fields, so that nobody opens a dialog per item. Long menus have groups with a heading.
- Earlier versions of something open on a page of their own: what changed in the chosen version, before and after, and beside it the list of versions with when, who and how much.
- A programme shows the plan beside what really happened: planned, actual, and how late it is in a badge. When an item has no time in the plan, how much longer it takes than its minutes counts as the delay.
- A code to scan is for the people in the room, so it is on the projector and behind a button, and not on the page of who manages.
- What somebody does is on a normal page of the app, also when the room watches. The projector gets a page of its own that only shows it, behind **Show on projector**.
- For a projector, put the page in `ProjectorFrame`. It looks like the page it comes from, with the same rows a little larger, and not like a poster. The buttons fade when the mouse is still. It has the logo, the name of the event and the button to close it. Use the same tokens in it.
- For a QR code that opens a page of the app, use `JoinCode`.
- For two or three ways to look at the same thing, such as a month or a list, use `Segments`. For the parts of a page, use `TabSet`: a line below the open part.
- Who manages something reads the same page as everybody, with **Edit** and a menu added. **Edit** is the pencil of `EditButton`, beside what it changes. It opens the form at once: there is no mode that only makes more buttons appear. Everything else to do with it, such as closing or deleting, is in the menu beside it.
- Movement explains a change and never decorates. A list that changes by itself is a `MovingList`: new rows are marked for a moment and the others slide to their place. What takes the place of something else gets `settle-in`. Text never fades, and everything stands still for people who ask for less movement.
- For the buttons to manage something, use `ActionBar`: one or two that people use most, and the rest in its menu with deleting last. In a row, use it with `isInRow`: one round button at the right, with everything in the menu.
- Where a list has nothing in it, use `EmptyState`: one sentence, with the next step if there is one. An explanation beside other things is a `Note`: an icon and a sentence, without a box.
- Use `bg-accent-surface` with `text-accent-foreground` for selected items and information that deserves emphasis. A `Badge` is a small block filled with its colour, as in the app before this one: first what something is, then its state. Green is open or confirmed, yellow needs somebody, orange has ended, grey is a draft and pale grey is nothing to do. The way of voting has a colour of its own (`SessionTypeBadge`): pink is secret, dark blue is public. Topic categories have the colours that an organisation gives them. `bg-rail` and the other `rail` tokens belong to the menu.
- For a choice between boxes, such as the kind of a topic, use `choiceClass`: the chosen box gets a dark blue frame. The options of a ballot are plain rows with a radio button. The majority is a name that explains itself when somebody presses it (`InfoTip`).
- For what there is to know about something, use `Facts`: the name of each fact with its value below it.
- The colour of a band or label is never the only way to tell something.
