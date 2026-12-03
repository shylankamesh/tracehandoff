# TraceHandoff UI freeze

This final pass starts from `346c400`. The workspace displays resolved deadline dates using the same parser as TraceGuard, bundled for display. Approval and execution still use the server's existing policy checks. A fixed-clock walkthrough sets the guided demo meeting to 3 Dec 2026 and verifies that Friday resolves to 4 Dec 2026. The automated test also changes the meeting date and checks that the card updates.

Commitment cards show one status, a reason for holds or blocks, linked evidence fields, and one source attribution. The challenge view shows both models, elapsed time, verdicts, and verified quotes. An early hold shows the model outcome in the TraceGuard summary. The full 11-tile view appears when the API actually returns the 11 policy decisions. Tile details are collapsed until opened.

The receipt displays all six audit fields, the issue link, and a collapsed policy summary. It marks a replay identical only after comparing the returned receipt with the displayed receipt. The receipt keeps its 3D entrance. Reduced motion shows the same information with static tiles and receipt.

The story and Reliability Lab share the published Run 2 plus fresh-batch headline (0/65, 63/65, 95% (54/57), and 0/11). Their values stay fixed while scrolling. The recordings that show the story use the corrected strip.

## Verification

- 66 automated tests, lint, type checking, and the production static build passed.
- Chromium at 1440 px and WebKit at 390 px passed the existing import/review walkthroughs and the final UI walkthrough. The new walkthrough checks guided-demo date resolution, both challenge lanes, the verified cancellation, all 11 policy tiles, and identical receipt replay. The Full HD fixture also passed.
- Desktop Lighthouse scored 100 Performance and 100 Accessibility on the initial page.
- The offline build extracted notes locally with no API or external requests. The server, API, execution policy, evaluation runner, and CSP stayed at their previous versions.
- Initial live JavaScript totals 47,883 gzip bytes. Offline initial JavaScript totals 47,478 gzip bytes. The date preview includes the existing Chrono parser and adds no dependency. The Three.js and scroll bundles still load after desktop interaction.

## Chrome hardware capture

Chrome reported `ANGLE (NVIDIA GeForce RTX 3050 6GB Laptop GPU, Direct3D11)` for the 10-second hero recording. A separate 10-second `requestAnimationFrame` sample collected 604 intervals at an effective 60.3 fps. The median interval was 16.4 ms and the 95th percentile was 16.7 ms. The longest interval was 115 ms. These are browser display intervals. They do not measure GPU work per frame.

The 53-second final walkthrough was captured at **1920 × 1080** and encoded at 30 fps. It uses a local synthetic fixture for the challenge and GitHub write. The Reliability Lab uses the already published live aggregates.

[10-second GPU hero clip](hero.mp4) · [53-second Full HD walkthrough](demo-final.mp4)

## Final screenshots

| View | Chromium 1440 px | WebKit 390 px |
| --- | --- | --- |
| Guided demo date | [Desktop](final/desktop-guided.png) | [Mobile](final/mobile-guided.png) |
| TraceGuard decision grid | [Desktop](final/desktop-policy.png) | [Mobile](final/mobile-policy.png) |
| Receipt and identical replay | [Desktop](final/desktop-receipt.png) | [Mobile](final/mobile-receipt.png) |
| Held and executed commitments | [Desktop](final/desktop-workspace.png) | [Mobile](final/mobile-workspace.png) |
| Two-model challenge and cancellation | [Desktop](final/desktop-hold.png) | [Mobile](final/mobile-hold.png) |

The earlier product pass remains in `docs/ui/after/` and `docs/ui/demo.mp4`. Further UI changes are limited to crash fixes.
