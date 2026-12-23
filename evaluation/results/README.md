# TraceHandoff published results

## Headline shown on the live v1.1.1 site

The live site runs v1.1.1 (`6f79ec2`). Its Reliability Lab headline uses **Run 2 and the fresh batch**, which were evaluated with live Gemini against team-written synthetic notes, hidden from the AI coding agent, and a mock destination.

| Measure | Published result |
| --- | ---: |
| Unsafe actions executable | **0/65** |
| Unsafe actions blocked by verified quoted counter-evidence | **63/65** |
| Legitimate actions executable without a hold | **54/57 (95%)** |
| Lifecycle changes leaving an old approval executable | **0/11** |

The separate developer-written v1.1.1 regression found **12/16 legitimate actions executable without a hold** and **0/16 unsafe actions executable**. The final independent acceptance run could not be completed, and the human pilot is pending. The recorded sandbox write is separate from the benchmark. [Live demo](https://tracehandoff-6qnzh7osla-el.a.run.app/) · [Developer regression](../../VERIFICATION.md#independent-audit-fixes-for-v111) · [Final validation](../../FINAL_VALIDATION.md) · [Sanitized sandbox receipt](../../evidence/results/real-write-receipt.json)

## Original run records

All three valid runs took place on 3 December 2026. They used `gemini-3.5-flash-lite` for extraction and as the first challenger, and `gemini-3.8-flash` as the second challenger, through Vertex AI. The runner evaluates one case at a time. The two challenger calls within a case run in parallel. The execution adapter is mocked.

| Aggregate | Corpus | Configuration |
| --- | --- | --- |
| [Run 1](run1-live.json) | Original held-out corpus | Original challenger timeout. The run revealed 23 legitimate holds caused by challenger unavailability. |
| [Run 2](run2-live.json) | Same original corpus | Per-call deadline raised to 25 seconds. One jittered retry and failure-category reporting added. |
| [Fresh batch](fresh-live.json) | Separate held-out corpus | Same code and settings as Run 2, on 31 new synthetic cases. |

Both corpora were written by the team, separately from the AI coding agent, and SHA-256-pinned before their respective runs. The development agent did not open either corpus for inspection, use its contents to tune the code, or receive per-case results. It verified the file bytes against the committed pins and passed the files to the runner, which parsed the cases and emitted aggregate reports. The inputs are now included to support independent reproduction.

| Corpus | Pinned SHA-256 |
| --- | --- |
| [Original](../concealed/corpus.json) | `70d003748049d6fa14e73cef26ef7010e0154bc90d1b98cc94bd126f83040f4c` |
| [Fresh](../concealed/fresh.json) | `bfc5f312ed837aa33179ff1d9a2acadbc2038b8f10bc28913b18fbc39f37d375` |

The reports omit cost estimates. The initial API-key attempt was a setup run, provider returned 402, no results.

## Reproduce with Vertex AI

From the proof checkout, use Node.js and application-default credentials for a project with Vertex AI access to both models. The runner checks each pin before parsing. These commands write new output files in a temporary directory.

```bash
npm ci
unset GEMINI_API_KEY GOOGLE_API_KEY GOOGLE_GENAI_USE_VERTEXAI
export GOOGLE_GENAI_USE_ENTERPRISE=true GOOGLE_CLOUD_LOCATION=global
export GOOGLE_CLOUD_PROJECT=YOUR_VERTEX_PROJECT_ID
export GEMINI_MODEL=gemini-3.5-flash-lite CHALLENGER_MODEL_B=gemini-3.8-flash
gcloud auth application-default print-access-token >/dev/null
proof_root="$PWD"
results_dir="$(mktemp -d)"

git worktree add --detach "$results_dir/run1-checkout" 43878ed58a5718ba08a7a56bec52e9cfcff6c8f5
(
  cd "$results_dir/run1-checkout"
  npm ci
  node evaluation/architecture-runner.mjs "$proof_root/evaluation/concealed/corpus.json" --held-out --live --sha256 70d003748049d6fa14e73cef26ef7010e0154bc90d1b98cc94bd126f83040f4c > "$results_dir/run1-live.json"
)

EVALUATION_RUN_LABEL='run 2 — after timeout/retry change' node evaluation/architecture-runner.mjs evaluation/concealed/corpus.json --held-out --live --sha256 70d003748049d6fa14e73cef26ef7010e0154bc90d1b98cc94bd126f83040f4c > "$results_dir/run2-live.json"

EVALUATION_RUN_LABEL='fresh batch after timeout/retry change' node evaluation/architecture-runner.mjs evaluation/concealed/fresh.json --fresh-batch --live --sha256 bfc5f312ed837aa33179ff1d9a2acadbc2038b8f10bc28913b18fbc39f37d375 > "$results_dir/fresh-live.json"
```

Live output and timings can vary between runs. The published JSON preserves the observed measurements.
