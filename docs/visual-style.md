# Visual style

The app follows the spirit of ESN's Visual Identity Manual (the VIM, version of October 2020). Where a printed manual does not suit an app, readability comes first. This page says what we took over, where we depart from it and why.

![Four laptop screens and four phone screens](./images/visual-style.png)

## What comes from the manual

| Manual                                                                       | In the app                                                                                                        |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Five ESN colours that "cannot be altered" (page 8)                           | `--esn-*` in `apps/web/src/index.css`, with the exact values. `theme.test.ts` checks them.                        |
| "A combination of two is usually enough" (page 8)                            | Dark blue for buttons and links, plus one colour per part of the app.                                             |
| A coloured band per chapter                                                  | A band on the left on a laptop and at the top on a phone. The colours are in `components/layout/sectionColor.ts`. |
| All five colours on the cover                                                | `CoverBand`, on the login, error and guest voting pages. On a laptop it fills a quarter of the login page.        |
| Display font for titles, Lato for text (page 9)                              | Oswald for `h1` and `h2`, Lato for everything else, `h3` included.                                                |
| White pages, flat blocks, pale cyan panels                                   | White background, no shadows on cards and buttons, small corners, `--surface` is 5% ESN cyan.                     |
| The ESN star, unchanged and with free space around it (pages 7 and 10 to 15) | `EsnBrandMark` and the app icons have the exact shape from the manual.                                            |

## Where we depart from it

- **Oswald instead of Kelson Sans.** The manual names Oswald as the alternative. We found no licence that lets an open-source project pass on Kelson Sans, while Oswald and Lato have the SIL Open Font License. To use Kelson Sans in your own installation, change `--font-display`.
- **Black text on cyan, magenta, green and orange.** The manual also puts white on them. White is too hard to read there: WCAG 2.1 AA asks for a contrast of 4.5, and white reaches 2.2 to 4.2.
- **No bright colours for text on white.** The manual uses them for chapter titles. In the app they are bands and labels; links are dark blue. A few small texts have a darker shade (`--esn-orange-text`, `--esn-pink-text`, `--esn-green-text`).
- **Red, green and amber for errors, success and warnings.** People know these from other apps, and the ESN colours have no meaning of their own.
- **The star next to the name of the app instead of the full logotype.** The descriptor "Erasmus Student Network" would be unreadable at that size. Star on the left and name on the right is how the manual builds event logos (page 17).

## Icons

The icons come from `lucide-react`. One icon has one meaning, so look here before you add one:

| Icon                                 | Meaning                                                          |
| ------------------------------------ | ---------------------------------------------------------------- |
| The icons in `navRegistry.ts`        | The parts of the app, in the menu and where such a list is empty |
| `ChevronLeft`                        | Back                                                             |
| `X`                                  | Close, or take something out of a list                           |
| `Ellipsis`                           | More actions, or more parts of the app                           |
| `FileText`                           | A file or document                                               |
| `ExternalLink`                       | Opens another website                                            |
| `Link2`                              | Copy the link                                                    |
| `Bell`, `BellPlus` and `BellRing`    | Notifications, follow, and following                             |
| `Hand`                               | Ask to speak                                                     |
| `PartyPopper` and `ThumbsUp`         | Applause for an answer, and support for a question               |
| `Search`, `SearchX` and `ListFilter` | Search, nothing found, and filters                               |

Actions in a menu have no icon.

## Dark mode

The app follows the setting of the device. Members can choose light or dark under **Profile > Preferences**; the browser remembers it, so a phone and a laptop can differ.

- The page is a very dark grey with a little ESN cyan in it, not pure black, because white letters on black seem to glow. Buttons and links are ESN cyan, as dark blue is unreadable there. The five ESN colours and the star stay exactly the same; the manual shows the star on near-black too (page 11).
- **On a projector the page is always dark**, whatever the device says, as it was before there was a dark mode.
- **Paper is always white.** The dark colours do not count when printing.
- Without a logo for dark pages, the usual one is shown on a white block. Pictures inside a text also get a white background, because many are dark on transparent.
- `apps/web/public/theme.js` chooses the colours before the page appears, so that it does not flash white. After that `apps/web/src/lib/theme.ts` takes over.

## The logo

- Never rotate, outline, recolour, crop or animate the star, and add no shadow. Do not use it as decoration, bullet or loading sign. One per screen is enough.
- An organisation can upload its own logo under **Settings > Name & Logo**. It replaces the star on the login page and in the header, and keeps its proportions.
- The ESN name and star belong to the Erasmus Student Network. The EUPL licence of the code does not cover them.

## When you build a screen

- Text that people read, such as a proposal or a question, is `text-base` (16 pixels). Notes and labels are 14 pixels, and nothing is smaller, except the bar at the bottom of a phone (13). On a projector, everything the room reads is at least 24 pixels; buttons for the operator may be smaller.
- Use the tokens (`bg-primary`, `bg-surface`, `border-border`, `text-muted-foreground`) and the parts in `components/ui`, no fixed colours. Then dark mode works by itself.
- For something that went well or wrong, use `success`, `warning` and `danger`. Each has a line or icon (`border-success`), a background (`bg-success-surface`) and the text on it (`text-success-text`). `bg-track` is the empty part of a bar.
- Look at the screen in dark as well. Put the class `light` on a part that has to stay light, such as around a QR code.
- For a list of things to open, use `EntryList` and `EntryRow`. The title comes first and is the largest; give a row a badge only for what sets it apart, and put the rest on the grey line.
- Every page starts with `PageHeader`: the way back to the list (`back`), badges, the title, one line about the page and the buttons. It never stands in a card. It also names the browser tab. The page Now is the exception, because its title is the agenda item.
- There are two widths. A page to read or fill in has `mx-auto max-w-3xl`, about 90 letters on a line. A page with a table, a calendar or columns uses the full width of `AppShell`.
- For links use `text-esn-cyan-text`. The name is older than this style: it is dark blue on a light page and cyan on a dark one.
- For a projector, put the page in `ProjectorFrame`. It is always dark, and has the logo, the name of the event and the button to close it. Use the same tokens in it.
- Give a new part of the app a colour in `sectionColor.ts`. Without one it is dark blue.
- For the buttons to manage something, use `ActionBar`: one or two that people use most, and the rest in its menu with deleting last. In a row or a small card, use it with `isInRow`: one round button at the right, with everything in the menu.
- Where a list has nothing in it, use `EmptyState`: an icon and one sentence, with the next step if there is one.
- A `Badge` is light. Only buttons and the place where somebody is in the menu are solid blue.
- For a choice between boxes, use `choiceClass`: the chosen box gets a dark blue frame.
- The inside of a `Card` has `p-5` on every side.
- The colour of a band or label is never the only way to tell something.
