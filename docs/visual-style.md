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
| Display font for titles, Lato for text (page 9)                              | Oswald for the title of every page and for the projector, Lato for all other text.                         |
| White pages, flat blocks, pale cyan panels                                   | One plain page; a tinted surface marks the current item, and a `Card` holds a ballot.                      |
| The ESN star, unchanged and with free space around it (pages 7 and 10 to 15) | `EsnBrandMark` and the app icons have the exact shape from the manual.                                     |

## Where we depart from it

- **Oswald instead of Kelson Sans.** The manual names Oswald as the alternative. We found no licence that lets an open-source project pass on Kelson Sans, while Oswald and Lato have the SIL Open Font License. To use Kelson Sans in your own installation, change `--font-display`.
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
| `Hand`                            | Ask to speak                                       |
| `PartyPopper` and `ThumbsUp`      | Applause for an answer, and support for a question |
| `Search` and `ListFilter`         | Search, and filters                                |

Actions in a menu have no icon.

## Dark mode

The app follows the setting of the device. Everybody can switch with the sun or moon in the menu, next to the notifications; the browser remembers it, so a phone and a laptop can differ.

- The page and the menu use dark grey rather than black, and the menu is a little darker. In the menu, white text on dark blue marks where you are on a light page, and black on cyan on a dark one. The five ESN colours and the star stay exactly the same.
- **On a projector the page is always light**, whatever the device says: a room with the lights on reads dark text on white best.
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

- Letters are small, as in the app before this one: text is `text-base` (14 pixels), notes and labels are 13, and nothing is smaller. The sizes are in `@theme` in `index.css`. A field to type in has 16 pixels on a touch screen, or an iPhone zooms in. `ProjectorFrame` has its own larger sizes: everything the room reads is at least 24 pixels; buttons for the operator may be smaller.
- Use the tokens (`bg-primary`, `bg-surface`, `border-border`, `text-muted-foreground`) and the parts in `components/ui`, no fixed colours. Then dark mode works by itself.
- For something that went well or wrong, use `success`, `warning` and `danger`. Each has a line or icon (`border-success`), a background (`bg-success-surface`) and the text on it (`text-success-text`). `bg-track` is the empty part of a bar.
- Look at the screen in dark as well. Put the class `light` on a part that has to stay light, such as around a QR code.
- Build one view for everybody. Rights add buttons to it, in the same place for all; do not name a page or a part after a role.
- Only a ballot and the facts of a vote have a box around them: see `Card` below. Nothing else has a frame or a background of its own. No horizontal lines either: white space and a title set parts apart, and a row that opens something gets a fill under the pointer. Lines stay only where they carry meaning, such as the hours of a calendar and the open tab. Everything starts at the left edge of the title. Only what lies above the page has a surface of its own: a dialog, a menu, a message. Only one button on the page has the colour of the main action.
- Every button is a `Button`, and a link that looks like one uses `buttonVariants`. `default` is the one thing to do here, `outline` anything else, `ghost` an icon or a small thing in a row, `destructive` takes something away for good, `link` goes somewhere, and `appreciation` says thank you. The sizes are `default`, `sm` in a row, `lg` for the main thing to do on a page, `icon`, and `header` for the top of a page, where a phone only has room for the icon. A `className` on a button only places it: no colours, heights or paddings.
- For things that happen in a fixed order, such as the programme or an application, use `Steps`.
- A list of what people wrote, such as the live wall, has the votes in front, then the text, then one grey line with who and when. Kinds of messages are tabs with a count, and each tab has its own field to write in, so nobody has to choose a kind first.
- The result of a vote is a ring (`Donut`) beside a table with every number, so nobody needs the colours to read it. The colours are `--chart-*` in `index.css`. The mark on the ring is the majority that was needed.
- For a list of things, use `Rows`: a table with the names of the columns in a bar above it (`tableHead` gives a real `table` the same bar), where the title opens the thing. Put the title first (`RowTitle`), then the facts somebody compares (`Cell`), a badge for the state, and buttons last (`RowActions`). On a phone the cells stand below each other. `FilterBar` goes above the rows, once there are too many to see at a glance. For a few things on part of a page, use `ShortRows`.
- For a few things to choose from that have nothing to compare, such as links, documents and calls, use `Directory`: they stand beside each other, with their title as a link. An `IconTile` in front says what kind of thing it is, such as a form or a map.
- A `Card` holds one thing with all that belongs to it, as in the app before this one. Use it for a ballot and what there is to know about a vote, and not for a list, settings, forms or plain text.
- News is a register like the votes: a small picture, the title with what it says in short, the event, who wrote it and when. Pinned articles come first. An article opens in a window above the page, and so does the form to write one, which has all its fields below each other.
- The votes of an assembly are a register: the name, the way of voting, the state, and the button to vote, with your seats below the name. The turnout and the result are on the page of the vote: a request for every row is too much when everybody opens this list at once. Who votes sees the facts of a vote at the left and the ballots beside them (`BesideVoteInfo`); on a phone the ballots come first. Who runs a vote has tabs over the whole width. The open one starts with the main answer, such as how many voted (`Turnout` and `Figures`), and then lists the seats it is about under a bar (`Step`).
- Something to read that belongs to a list, such as an article, opens in a window above the page where somebody chose it. It keeps an address of its own: link to it with `EditorLink` and add the address to `readingRoutes` in `routes.tsx`. Who opens that address from an e-mail gets the list behind it.
- A short form that needs no address of its own is a `FormDialog`: it waits, says what went wrong and closes by itself. Ask before deleting with `DeleteDialog`. Both use `useAttempt`, which is there for anything else that can fail.
- Choose a file that is used at once with `FileButton`.
- A form to add or change something is a `FormPage`. Link to it with `EditorLink`, and add its address to `editorRoutes` in `routes.tsx`: then it opens in a dialog above the page, and is a page of its own after a reload. It takes a list of `sections`, which become tabs, and takes care of unsaved work, errors, saving and going back. A form in another dialog uses `FormTabs`, and `DialogActions` for buttons that stay in sight. Both open the tab with the first field that is not right.
- A page to find something, old or new, is a `SearchPage`: a search field, filters, results and pages.
- Use `TextField`, `LongTextField`, `SelectField` and `SwitchField` for a text, a list and a switch with their label. For other controls use `Field` with `Input` or `Textarea`, which keeps the label and hint attached. The controls share the Tailwind `field-control` utility for size, focus and invalid states.
- The parts of a page are in `Page`, which gives every page the same space between them. A page of large parts, such as the list of votes, has `isOverview`.
- Every page starts with `PageHeader`: the way back to the list (`back`), the title, its status, enough context to act, and the main action. In a dialog it gives the form its name, not a second page header. The page Now uses the agenda item as its main heading. Decoration that says nothing new, such as a progress bar next to “item 2 of 5” or a bar under a clock, does not belong on a page.
- Every page starts at the same left edge. `Columns` puts the main part next to facts and actions, and gives the main part a readable width when there is nothing beside it. `Section` is a part of a page with a heading, and `TabSet` with `usePageTab` shows one part at a time and keeps the open tab in the address.
- For a page about one event, put `EventSwitcher` below the title, as the `intro` of the header. For a link in the header that opens a page or form, use `HeaderLink`.
- Controls are 44 pixels high on a touch screen and 36 with a mouse. The shared parts do this; do not set a height yourself.
- For links use `text-esn-cyan-text`. The name is older than this style: it is dark blue on a light page and cyan on a dark one.
- A programme shows the plan beside what really happened: planned, actual, and how late it is in a badge. When an item has no time in the plan, how much longer it takes than its minutes counts as the delay.
- A code to scan is for the people in the room, so it is on the projector and behind a button, and not on the page of who manages.
- What somebody does is on a normal page of the app, also when the room watches. The projector gets a page of its own that only shows it, behind **Show on projector**.
- For a projector, put the page in `ProjectorFrame`. It is always light, and has the logo, the name of the event and the button to close it. Use the same tokens in it.
- For a QR code that opens a page of the app, use `JoinCode`.
- For two or three ways to look at the same thing, such as a month or a list, use `Segments`. For the parts of a page, use `TabSet`: a line below the open part.
- Who manages something reads the same page as everybody, with **Edit** and a menu added. **Edit** is the pencil of `EditButton`, beside what it changes. It opens the form at once: there is no mode that only makes more buttons appear. Everything else to do with it, such as closing or deleting, is in the menu beside it.
- Movement explains a change and never decorates. A list that changes by itself is a `MovingList`: new rows are marked for a moment and the others slide to their place. What takes the place of something else gets `settle-in`. Text never fades, and everything stands still for people who ask for less movement.
- For the buttons to manage something, use `ActionBar`: one or two that people use most, and the rest in its menu with deleting last. In a row, use it with `isInRow`: one round button at the right, with everything in the menu.
- Where a list has nothing in it, use `EmptyState`: one sentence, with the next step if there is one. An explanation beside other things is a `Note`: an icon and a sentence, without a box.
- Use `bg-accent-surface` with `text-accent-foreground` for selected items and information that deserves emphasis. A `Badge` names a state, on a solid colour; it should not look like a button. Green is open or confirmed, grey is nothing to do. What something is has grey text, so that the state stands out. There are two exceptions. The way of voting has a colour of its own (`SessionTypeBadge`), so that nobody takes a public vote for a secret one. Topic categories have the colours that an organisation gives them. `bg-rail` and the other `rail` tokens belong to the menu.
- For a choice between boxes, such as the options of a ballot, use `choiceClass`: the chosen box gets a dark blue frame.
- For what there is to know about something, use `Facts`: the name of each fact with its value below it.
- The colour of a band or label is never the only way to tell something.
