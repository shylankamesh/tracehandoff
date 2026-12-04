# Deploy to Google Cloud Run with Gemini

The service was deployed this way on 2 December 2026. The Vertex AI User role in step 4 was required. Replace `PROJECT_ID` with your Google Cloud project ID.

## 1. Install and sign in

Install the Google Cloud CLI from https://cloud.google.com/sdk/docs/install, then:

```sh
gcloud auth login
gcloud config set project PROJECT_ID
```

## 2. Enable the services

```sh
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com
```

## 3. Test with Gemini on your machine first

```sh
gcloud auth application-default login
```

PowerShell:

```powershell
$env:GOOGLE_GENAI_USE_ENTERPRISE='true'; $env:GOOGLE_CLOUD_PROJECT='PROJECT_ID'; $env:GOOGLE_CLOUD_LOCATION='global'; npm start
```

Open http://127.0.0.1:4173. The line under "Meeting notes" should read "Gemini agent". Load the messy notes, extract, and open the agent trace. If extraction reports that Gemini did not return usable output, the model name or location is probably not available to your project: set `GEMINI_MODEL` to a model listed in the Google Cloud console and try again.

## 4. Deploy

```sh
gcloud run deploy tracehandoff --source . --region asia-south1 --allow-unauthenticated --max-instances 2 --memory 512Mi --set-env-vars GOOGLE_GENAI_USE_ENTERPRISE=true,GOOGLE_CLOUD_PROJECT=PROJECT_ID,GOOGLE_CLOUD_LOCATION=global,GEMINI_MODEL=gemini-3.8-flash,DAILY_MODEL_RUNS=400
```

The service runs as the project's default compute service account. If model calls fail with a permission error, grant that account the Vertex AI User role:

```sh
gcloud projects add-iam-policy-binding PROJECT_ID --member "serviceAccount:PROJECT_NUMBER-compute@developer.gserviceaccount.com" --role roles/aiplatform.user
```

## 5. Keep the cost bounded

- `--max-instances 2` caps compute. `DAILY_MODEL_RUNS` caps model calls per instance per day.
- Set a budget alert in Billing so you are emailed before the credit is used up.
- After judging ends, delete the service with `gcloud run services delete tracehandoff --region asia-south1`.

## 6. After deploying

Open the service URL in a signed-out browser window, run the messy notes, and confirm the trace appears. Use that URL as the live demo link. The GitHub Pages site stays as the offline build.

## TraceGuard final preview

Run the tests and generate the browser assets before deploying. Use `--no-traffic --tag traceguard-correction --max-instances 1` on a distinct revision and set `GEMINI_MODEL=gemini-3.5-flash-lite`. Verify that all nonzero traffic allocations still point to the original revisions. Keep the four execution settings absent on the public revision and confirm `/api/execution/status` returns `repository: null`. The public demo uses a recorded simulation and links to the separate historical evidence.

For a separately authorized write-enabled deployment, use the repository, operator key, Issues-write credential and SQLite path described in the README. The Cloud Run instance filesystem is ephemeral. Use one process with a durable filesystem whose locking semantics SQLite supports, or implement and test a shared transactional backing store before enabling multiple writers. If an issue create times out, use **Reconcile a lost GitHub response** with the matching issue number. The claim is held while the outcome is unknown.

## Public judge sandbox activation

Keep public writes disabled until the team approves the independent evaluation and authorizes creating the dedicated public repository. The existing private execution sandbox is a separate destination.

Use the dedicated `shylankamesh/tracehandoff-judge-sandbox` repository with a fine-grained token scoped to that repository with Issues read/write. Store the token and a distinct, randomly generated Judge key in Secret Manager and grant the tagged revision's service account access to those two secrets only. Pin exact secret versions in the revision's `ISSUE_TOKEN` and `JUDGE_KEY` mappings.

Use `--no-traffic --tag judge-sandbox --max-instances 1` and pin `JUDGE_REVISION` to the exact Cloud Run revision name (including its revision suffix). Set `JUDGE_SANDBOX=true`, `ISSUE_REPOSITORY` to the dedicated repository, `JUDGE_RECEIPT_ORIGIN` to the bare HTTPS tag origin and `JUDGE_EVALUATION_SHA256` to the accepted corpus digest. Set `EXECUTION_DB` on durable storage with SQLite locking tested across process replacement. Quotas and duplicate prevention depend on retaining that database. Treat the digest as a release configuration supplied by the operator after acceptance.

From a signed-out browser on the tag, enter the key in the Judge dialog with synthetic evidence. Confirm public disclosure, approve, execute once, open the sanitized public receipt from GitHub, replay, and confirm there is still one issue. Claims consume quota even when the GitHub outcome is uncertain. The cap is three per network client per rolling hour and 20 total per UTC day. Share the Judge key through the private judging instructions once this check is complete.

## Challenger latency preview

Three settings let a tagged preview evaluate the latency changes independently.

- `CHALLENGE_PRECHECK=true` starts bounded background checks after live extraction when exact proposed fields and a meeting date are available. It uses a short-lived per-instance cache keyed by the source, grounded action and both model IDs. An approval consumes an exact match once. The approval still requires named authorization and review of later evidence.
- `CHALLENGE_HEDGE=true` permits one additional in-flight request per challenger model after six seconds, subject to the existing model budget. Receipts record which attempt won. A malformed or unverified response cannot beat a usable response from the same model.
- `CHALLENGE_EARLY_HOLD=true` returns a verified veto as soon as either model finds it. The other lane can be stopped. A clear result still requires two distinct models to clear the same action.

The developer-written regression batch (pre-registered before the changes) contains 36 cases. It has no live results yet. The published independent benchmark remains the headline.
