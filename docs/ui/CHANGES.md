# TraceHandoff scroll story

Five chapters demonstrate extraction, exact source verification, the two-model challenge, and human approval before execution. The fifth chapter uses the published Reliability Lab results. The GitHub card illustrates a receipt. The workspace and guided demo are available from the hero and at the end of the story.

Desktop uses CSS 3D for the meeting-note cards, cursor parallax and the receipt flip. The motion bundle loads after the visitor interacts with the story. GSAP and ScrollTrigger pin and scrub the chapters. Lenis handles wheel motion within the story, leaving the workspace and dialogs on native scrolling.

The workspace shows commitment states, plain-language reasons for holds, executed issue links, and elapsed seconds during challenger checks. Evidence navigation selects the source wording and briefly highlights the notes field. The server and Content Security Policy were retained.

## Assets and performance

| Added asset | Bytes | Gzip bytes |
| --- | ---: | ---: |
| Story CSS | 11,556 | 3,386 |
| Story loader | 2,336 | 934 |
| On-demand motion bundle | 140,122 | 52,454 |

The motion bundle includes GSAP and ScrollTrigger 3.15.1 and Lenis 1.3.30. All three assets are served locally in the production app and offline build. Sizes exclude the existing benchmark data.

Desktop Lighthouse against the local preview at 1440 × 900 scored **100 Performance** and **100 Accessibility**. Two runs measured 320–330 ms LCP, 0 ms total blocking time and zero layout shift. This measures the initial page, before the optional motion bundle loads. The 60 fps hardware target was not measured on a separate mid-range laptop.

## Accessibility and verification

At 390 px the scenes stack with the same text and controls. Reduced motion shows all five chapters in normal document flow without pinning, scrubbing, parallax or smooth scrolling. The skip link goes directly to the workspace. Both desktop and mobile used the same strict CSP. WebKit emitted four inline-style warnings on native select elements in both the base version and this version.

The Node suite passed 66 tests. Lint, type checking and the production static build passed. Chromium desktop and WebKit mobile walkthroughs exercised transcript upload, review and the guided demo. The desktop walkthrough also exercised later-context acknowledgement, a held action, a mocked GitHub write and receipt replay. These checks did not write to GitHub Issues.

## Preview

| | Desktop at 1440 px | Mobile at 390 px |
| --- | --- | --- |
| Before | [Desktop](before/desktop.png) | [Mobile](before/mobile.png) |
| After | [Desktop](after/desktop.png) | [Mobile](after/mobile.png) |
| Workspace detail | [Desktop](after/desktop-workspace.png) | [Mobile](after/mobile-workspace.png) |

[25-second walkthrough](story.mp4)
