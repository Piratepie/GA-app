# Accessibility

Everybody at a General Assembly should be able to follow the agenda, speak and vote, whatever device, senses or way of working they have. A vote that somebody cannot cast is a fault in the vote, so barriers there come first.

We aim for level AA of the [Web Content Accessibility Guidelines (WCAG) 2.1](https://www.w3.org/TR/WCAG21/). We have **not** had the app audited, so we do not claim that it meets them everywhere.

## Tell us about a barrier

[Tell us what got in your way](https://github.com/Piratepie/GA-app/issues/new?template=2-accessibility.yml). You need a free GitHub account. You do not have to say anything about a disability, and a screenshot is not needed.

- **No GitHub account?** Tell the organisation that runs the app for your assembly, and ask them to pass it on to us.
- **Is the assembly going on right now?** Tell the people who run it first. They can help you take part at once, for example by checking you in by hand.

This is a community project that volunteers work on in their free time. We answer as soon as we can, but without a fixed deadline. We deal first with what stops somebody from voting or taking part, then with the rest. We cannot promise a date for a fix, but we will say so if we cannot solve something soon, and look for a way around it with you.

## What is checked

Tests run on every pull request, and a change should not go in while they fail:

- **Automatic checks with [axe](https://github.com/dequelabs/axe-core)** on the main screens, in phone and laptop sizes and on the projector. They look for things such as too little contrast and buttons without a name. Serious and critical findings make the test fail. No tool of this kind finds every barrier.
- **Size and layout** on eight screen sizes, from a small phone to a laptop: nothing is cut off, no page scrolls sideways, and buttons are large enough to tap.
- **Dark mode:** axe also opens every screen in dark, half of them on a phone and half on a laptop.
- **Text of twice the size** on a phone: no page scrolls sideways, and the whole menu stays in reach.

The app also has a link to skip the menu, a visible outline around what has the keyboard's focus, and no moving effects for people who switched those off on their device. It follows the light or dark setting of the device, and members can choose one themselves.

## What is not checked yet

- **Screen readers**, such as VoiceOver, TalkBack, NVDA or JAWS. Nobody has tried the app with one.
- **Safari and Firefox.** The tests use Chromium, the base of Chrome and Edge. The iPhone sizes are tested in Chromium too.
- **The whole app with only a keyboard.** One test counts a show of hands with it; the rest is not tested.
- **High contrast modes and voice control.**

Do you use one of these? Then a short message about what works is as welcome as one about what does not.

## Known limits

- **Checking in at a roll call** by yourself means scanning a QR code on the big screen and then typing a number from it. Both change every 10 seconds. Instead, the people who run the roll call can mark you as present.
- **The live stream** comes from YouTube, Vimeo or another website. Whether it has subtitles depends on the organisers.
- **Texts, pictures and documents** that organisers and members add can have barriers that the app does not notice.
- **The app is in English only.** The texts are in one file, so that they can be translated.

## When you change the app

- Give every control a name, use real buttons and links, and do not show something with colour alone.
- Try your change with only the keyboard: reach everything, see where you are, and get out again.
- Add a new screen to `e2e/tier1/f38-every-screen-size.spec.ts`, and call `assertWcagAA` in its browser test.
- Say in the pull request what you tried by hand, and what you did not.

The rules for code are in [CONTRIBUTING.md](./CONTRIBUTING.md#5-uiux-accessibility--localization-standards).

## Keeping this page true

The maintainers look after this page. If you test something from the list above, or find or solve a limit, change this page in the same pull request. For ideas about accessibility in general, start a [discussion](https://github.com/Piratepie/GA-app/discussions).
