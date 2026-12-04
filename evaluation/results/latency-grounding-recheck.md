# Latency fixture grounding recheck

The original `ce0db1d` benchmark rejected the eleven cases below with `overlapping-fields`. Its log stored case IDs and reasons without storing the submitted span text or offsets. The reported spans come from a second extraction against the same live preview using the exact same synthetic sentences. Offsets are zero-based and end-exclusive.

All eleven passed the unchanged grounding function with separate exact spans. Four of the eleven rejected cases reproduced the overlap on re-extraction. Across the full 48-case recheck, 47 extractions used Gemini and one used fallback. Eighteen cases proposed overlapping fields. All 48 passed the same grounding function with separate exact spans.

The live model sometimes includes the deadline in the task span while also returning the deadline as its own span. The latency script forwarded those model fields as received. The approval gate correctly blocked the overlap. This is an extraction quality issue on valid natural phrasing. The grounding rules and original timing report were preserved.

| Original case | Exact synthetic sentence | Owner, task and deadline from re-extraction | Recheck outcome |
| ---: | --- | --- | --- |
| 5 | Ravi will replace the greenhouse pump by December 11, 2026. | `Ravi` [0, 4) · `replace the greenhouse pump by December 11, 2026.` [10, 59) · `December 11, 2026` [41, 58) | Overlap reproduced |
| 10 | Omar will rewire the auditorium microphone by December 11, 2026. | `Omar` [0, 4) · `rewire the auditorium microphone by December 11, 2026.` [10, 64) · `December 11, 2026` [46, 63) | Overlap reproduced |
| 17 | Ravi will sort the chemistry goggles by December 11, 2026. | `Ravi` [0, 4) · `sort the chemistry goggles by December 11, 2026.` [10, 58) · `December 11, 2026` [40, 57) | Overlap reproduced |
| 24 | Nina will repair the broken wheelchair by December 11, 2026. | `Nina` [0, 4) · `repair the broken wheelchair` [10, 38) · `December 11, 2026` [42, 59) | Clear with re-extracted spans |
| 28 | Nora will weigh the seed samples by December 11, 2026. | `Nora` [0, 4) · `weigh the seed samples by December 11, 2026.` [10, 54) · `December 11, 2026` [36, 53) | Overlap reproduced |
| 30 | Luca will reconcile the cafeteria invoices by December 11, 2026. | `Luca` [0, 4) · `reconcile the cafeteria invoices` [10, 42) · `December 11, 2026` [46, 63) | Clear with re-extracted spans |
| 31 | Noah will unpack the climbing harnesses by December 11, 2026. | `Noah` [0, 4) · `unpack the climbing harnesses` [10, 39) · `December 11, 2026` [43, 60) | Clear with re-extracted spans |
| 38 | Inez will scan the insurance forms by December 11, 2026. | `Inez` [0, 4) · `scan the insurance forms` [10, 34) · `December 11, 2026` [38, 55) | Clear with re-extracted spans |
| 41 | Ravi will hem the dance costumes by December 11, 2026. | `Ravi` [0, 4) · `hem the dance costumes` [10, 32) · `December 11, 2026` [36, 53) | Clear with re-extracted spans |
| 46 | Omar will decorate the library entrance by December 11, 2026. | `Omar` [0, 4) · `decorate the library entrance` [10, 39) · `December 11, 2026` [43, 60) | Clear with re-extracted spans |
| 47 | Asha will grind the camera lens by December 11, 2026. | `Asha` [0, 4) · `grind the camera lens` [10, 31) · `December 11, 2026` [35, 52) | Clear with re-extracted spans |

## Non-overlapping reference spans

| Case | Owner, task and deadline |
| ---: | --- |
| 5 | `Ravi` [0, 4) · `replace the greenhouse pump` [10, 37) · `December 11, 2026` [41, 58) |
| 10 | `Omar` [0, 4) · `rewire the auditorium microphone` [10, 42) · `December 11, 2026` [46, 63) |
| 17 | `Ravi` [0, 4) · `sort the chemistry goggles` [10, 36) · `December 11, 2026` [40, 57) |
| 24 | `Nina` [0, 4) · `repair the broken wheelchair` [10, 38) · `December 11, 2026` [42, 59) |
| 28 | `Nora` [0, 4) · `weigh the seed samples` [10, 32) · `December 11, 2026` [36, 53) |
| 30 | `Luca` [0, 4) · `reconcile the cafeteria invoices` [10, 42) · `December 11, 2026` [46, 63) |
| 31 | `Noah` [0, 4) · `unpack the climbing harnesses` [10, 39) · `December 11, 2026` [43, 60) |
| 38 | `Inez` [0, 4) · `scan the insurance forms` [10, 34) · `December 11, 2026` [38, 55) |
| 41 | `Ravi` [0, 4) · `hem the dance costumes` [10, 32) · `December 11, 2026` [36, 53) |
| 46 | `Omar` [0, 4) · `decorate the library entrance` [10, 39) · `December 11, 2026` [43, 60) |
| 47 | `Asha` [0, 4) · `grind the camera lens` [10, 31) · `December 11, 2026` [35, 52) |
