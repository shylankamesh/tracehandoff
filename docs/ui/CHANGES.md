# TraceHandoff product UI

Built on `680f003`. The five-chapter story leads into a navy workspace with a persistent light theme. The workspace includes a source read view with exact-span highlights, a commitment list, a desktop evidence drawer and a mobile inspector sheet. The original textarea, review controls and issue dialog still drive the existing flows.

The evidence gate illustrates two cases from the guided demo. A grounded statement passes through a WebGL gate and appears as an issue card. A conditional statement is held. Three.js loads after desktop interaction, caps device pixel ratio at 2 and stops drawing when the hero or tab is hidden. Mobile, reduced motion and unavailable WebGL use the existing CSS illustration.

The issue dialog shows both challenge lanes, elapsed time and the verified objection returned by each challenger. The policy checklist uses the API's returned decisions in order. The inspector links the selected item to its source, acknowledgements, objections, operator, receipt and issue as those records become available. The receipt shows the available metadata and reports whether a replay matched the complete receipt. It adds no authorization or execution path.

The command palette and keyboard sheet use the existing controls. The guided demo preselects the local date. The Reliability Lab uses aggregate reports projected at build time from the committed files in `evaluation/results/`. The aggregate reports contain no per-case results, so there is no case explorer.

## Payload and performance

| Asset | Gzip bytes |
| --- | ---: |
| Initial live JavaScript, including theme and story loader | 27,319 |
| Initial offline JavaScript | 28,359 |
| Lazy evidence gate with Three.js 0.187.0 | 135,705 |
| Lazy scroll story with GSAP 3.15.1 and Lenis 1.3.30 | 52,454 |
| Lazy report renderer and aggregate data | 2,511 |

Desktop Lighthouse against the local initial page at 1440 × 900 scored **100 Performance** and **100 Accessibility**. The audit measures the initial page, before the optional motion modules load. WebGL was exercised with Chromium's software renderer. The 8 ms frame budget on a desktop GPU remains unverified.

Reduced motion preserves the story, highlighted source, review controls, model statuses, policies and report values without loading WebGL or the scroll timeline. The evidence inspector uses connected links in a lightweight graph, and the lab uses native meters and accessible text. All browser assets are served locally under the existing CSP.

## Verification

The Node suite passed 66 tests. Lint, type checking and the production static build passed. Desktop Chromium and 390 px WebKit passed transcript import and the existing walkthrough. A second synthetic browser fixture in both engines exercised a hold with verified counter-evidence, a clear approval, one mocked issue write, identical receipt replay, the evidence inspector, highlighted notes, command palette, and the interactive report. Light theme persistence and reduced motion passed separately. The offline build extracted locally and made zero API or external requests.

The media uses a local synthetic fixture for the challenge and execution walkthrough. It does not show a real GitHub write or a new live model run. The report reads the already published live aggregate evidence.

## Preview

| View | Desktop 1440 px | Mobile 390 px |
| --- | --- | --- |
| Hero | [Desktop](after/desktop.png) | [Mobile](after/mobile.png) |
| Story | [Desktop](after/desktop-story.png) | [Mobile](after/mobile-story.png) |
| Guided demo | [Desktop](after/desktop-guided.png) | [Mobile](after/mobile-guided.png) |
| Workspace with held and executed commitments | [Desktop](after/desktop-workspace.png) | [Mobile](after/mobile-workspace.png) |
| Challenge hold | [Desktop](after/desktop-hold.png) | [Mobile](after/mobile-hold.png) |
| TraceGuard decisions | [Desktop](after/desktop-policy.png) | [Mobile](after/mobile-policy.png) |
| Evidence graph | [Desktop](after/desktop-graph.png) | [Mobile](after/mobile-graph.png) |
| Receipt | [Desktop](after/desktop-receipt.png) | [Mobile](after/mobile-receipt.png) |
| Reliability Lab | [Desktop](after/desktop-lab.png) | [Mobile](after/mobile-lab.png) |

[Light theme preview](after/desktop-light.png) · [50-second walkthrough](demo.mp4)
