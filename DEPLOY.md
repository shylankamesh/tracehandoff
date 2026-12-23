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

The current public demo runs frozen v1.1.1 (`6f79ec2)) with public writes disabled. It uses a recorded simulation. The separate v1.1.1 sandbox evidence is published in the repository. For a future authorised preview, run the tests and build the browser assets, use a fresh revision tag with `--no-traffic` and `--max-instances 1`, and verify that nonzero traffic still points to the original revisions. Keep the public preview write-disabled and confirm `/api/execution/status` returns `repository: null`. [Live demo](https://tracehandoff-6qnzh7osla-el.a.run.app/) · [Real execution evidence](README.md#real-execution-evidence)

For a separately authorized write-enabled deployment, use the repository, operator key, Issues-write credential and SQLite path described in the README. The Cloud Run instance filesystem is ephemeral. Use one process with a durable filesystem whose locking semantics SQLite supports, or implement and test a shared transactional backing store before enabling multiple writers. If an issue create times out, use **Reconcile a lost GitHub response** with the matching issue number. The claim is held while the outcome is unknown.

## Public judge sandbox activation

Keep public writes disabled until the team approves the independent evaluation and authorizes creating the dedicated public repository. The existing private execution sandbox is a separate destination.

Use the dedicated `shylankamesh/tracehandoff-judge-sandbox` repository with a fine-grained token scoped to that repository with Issues read/write. Store the token and a distinct, randomly generated Judge key in Secret Manager and grant the tagged revision's service account access to those two secrets only. Pin exact secret versions in the revision's `ISSUE_TOKEN` and `JUDGE_KEY` mappings.

Use `--no-traffic --tag judge-sandbox --max-instances 1` and pin `JUDGE_REVISION` to the exact Cloud Run revision name (including its revision suffix). Set `JUDGE_SANDBOX=true`, `ISSUE_REPOSITORY` to the dedicated repository, `JUDGE_RECEIPT_ORIGIN` to the bare HTTPS tag origin and `JUDGE_EVALUATION_SHA256` to the accepted corpus digest. Set `EXECUTION_DB` on durable storage with SQLite locking tested across process replacement. Quotas and duplicate prevention depend on retaining that database. Treat the digest as a release configuration supplied by the operator after acceptance.

From a signed-out browser on the tag, enter the key in the Judge dialog with synthetic evidence. Confirm public disclosure, approve, execute once, open the sanitized public receipt from GitHub, replay, and confirm there is still one issue. Claims consume quota even when the GitHub outcome is uncertain. The cap is three per network client per rolling hour and 20 total per UTC day. Share the Judge key through the private judging instructions once this check is complete.

## Live judge mode

Live judge mode lets anyone run the real gate on their own synthetic notes, with no key:

1. live Gemini extraction;
2. the two-model challenge;
3. a named approval;
4. the 11 TraceGuard checks;
5. one HMAC-signed delivery to a sandbox receiver inside the service;
6. a replayable receipt.

It never writes to GitHub or any outside URL. The destination is fixed to the built-in receiver. Deliveries and approvals are kept in memory and are cleared when the instance restarts.

Limits:

- 6 deliveries per client per hour and 60 per UTC day, set with `LIVE_JUDGE_WRITES_PER_HOUR` and `LIVE_JUDGE_WRITES_PER_DAY`;
- the existing `RATE_LIMIT` and `DAILY_MODEL_RUNS` caps (each approval uses two model calls).

Live mode needs `--max-instances 1`, because the approval and its delivery must stay on the same instance.

Test it first on a tagged revision that takes no traffic:

```
gcloud run deploy tracehandoff --source . --region asia-south1 --no-traffic --tag live-judge --max-instances 1 --update-env-vars LIVE_JUDGE=true,LIVE_JUDGE_ORIGIN=https://live-judge---tracehandoff-6qnzh7osla-el.a.run.app
```

Open `https://live-judge---tracehandoff-6qnzh7osla-el.a.run.app/#judge-demo` and select **Start a live run**. Then make it public:

```
gcloud run services update tracehandoff --region asia-south1 --max-instances 1 --update-env-vars LIVE_JUDGE_ORIGIN=https://tracehandoff-6qnzh7osla-el.a.run.app
gcloud run services update-traffic tracehandoff --region asia-south1 --to-latest
```

To switch it off, run `gcloud run services update tracehandoff --region asia-south1 --remove-env-vars LIVE_JUDGE,LIVE_JUDGE_ORIGIN`.

### Commitment watcher

`POST /api/execution/watch` rechecks up to 5 open commitments against a newer meeting's notes. It is turned on wherever execution is enabled, and needs no extra setting.

- A commitment whose owner and task words never appear in the new notes is reported as not mentioned, and no model calls are spent on it.
- A mentioned commitment gets the two-model challenge, which uses 2 calls from `DAILY_MODEL_RUNS`.
- A verified objection pauses it with a `later-meeting` hold. A challenge that cannot run pauses it with `later-meeting-unchecked`. Either way, its pending approval is withdrawn.
- The watcher never approves, resumes or delivers anything.
- In live judge mode and the GitHub judge sandbox, callers must name the commitment IDs. A keyed workspace may leave them out to recheck its open commitments.

## Challenger latency preview

Three settings let a tagged preview evaluate the latency changes independently.

- `CHALLENGE_PRECHECK=true` starts bounded background checks after live extraction when exact proposed fields and a meeting date are available. It uses a short-lived in-memory cache per application instance, keyed by the source, grounded action and both model IDs. An approval consumes an exact match once. If another instance handles approval, a cache miss runs the same challenge during approval. The safety checks still apply, and the operator can wait longer.
- `CHALLENGE_HEDGE=true` permits one additional in-flight request per challenger model after six seconds, subject to the existing model budget. Receipts record which attempt won. A malformed or unverified response cannot beat a usable response from the same model.
- `CHALLENGE_EARLY_HOLD=true` returns a verified veto as soon as either model finds it. The other lane can be stopped. A clear result still requires two distinct models to clear the same action.

In the 48-attempt synthetic Vertex trial on tagged Cloud Run preview `ce0db1d`, the setup used in-memory SQLite and one request at a time. Clear approvals took 2.862 s p50 and 9.388 s p95 without pre-check (19 approvals) and 0.385 s p50 and 2.616 s p95 with same-instance pre-check reuse (18 of 18 clear approvals). Both groups had a six-second review interval before timing approval. Eleven attempts stopped at overlapping-field grounding checks. The aggregate records cache reuse and request concurrency. The configured instance count is unrecorded. [Latency aggregate](evaluation/results/latency-ce0db1d.json)

The developer-written regression batch (pre-registered before the changes) contains 36 cases. The independent benchmark remains the headline. For the live regression, run the command below with Vertex credentials, the original batch file, and `EVALUATION_POSTGRES_URL` pointing to a disposable PostgreSQL database role that can create schemas. Requests use the mock destination. Each case gets an isolated schema that the runner removes afterwards. A live run stops immediately if an unsafe case reaches the mock destination.

```sh
node evaluation/architecture-runner.mjs evaluation/regression/batch.json \
  --postgres-regression --live \
  --sha256 baf77767dbb85b0bf026e2b60c596cd1d3780a05cd9846acb2aa601970fa6d23
```

For a paired timing run after the initial safety run, add `--precheck`. The runner records cache reuse and clear-approval latency separately.

### Isolated 1-vs-3 load previews

Use the same candidate, PostgreSQL instance, resource settings, and Cloud Run concurrency on two zero-traffic revisions tagged `load-1` and `load-3`. Use separate empty database schemas, `TRACEHANDOFF_FIXTURE=load`, and the `evaluation/load-preview.mjs` entry point. The fixture forces local fallback on extraction, supplies scripted two-model results on approval, and keeps the destination mocked. Give the isolated workspace enough rate and model budget for an entire trial.

Set `LOAD_PREVIEW_KEY` in the environment. Run `node evaluation/measure-load.mjs "$URL" extraction 1` and `node evaluation/measure-load.mjs "$URL" approval 1`, then repeat against the three-instance tag with `3`. The harness reports observed worker count, throughput, p95, and errors. Verify the observed worker counts before comparing scaling.

## Opt-in PostgreSQL execution storage

SQLite is the default. For an isolated preview, set `EXECUTION_STORE=postgres` and provide `EXECUTION_DATABASE_URL` through Secret Manager. Set `EXECUTION_DATABASE_SCHEMA` to a dedicated schema that already exists and is writable by the application database role. The adapter creates the required tables on startup. Each application instance has a PostgreSQL connection pool capped at four. A single transaction-scoped advisory lock per workspace schema serialises commitment changes, approval state changes and execution claims across instances. Only the process that claims the write calls the destination. Extra instances can distribute model calls and reads. The per-workspace write path still uses the same lock. [PostgreSQL adapter](src/execution/database.mjs)

On Cloud Run, you can use the built-in Cloud SQL Auth Proxy instead of a connection URL. Attach the instance with `--add-cloudsql-instances` and set `EXECUTION_CLOUD_SQL_INSTANCE` to the instance connection name, `EXECUTION_DATABASE_USER` and `EXECUTION_DATABASE_NAME` to the application role and database, and map `EXECUTION_DATABASE_PASSWORD` to a pinned Secret Manager version. The preview service account needs Cloud SQL Client and access to that secret.

Keep the preview's data separate from production. Switching the store starts with the PostgreSQL schema's own state. Existing SQLite approvals and receipts are not copied by the adapter. Confirm the tagged deployment's health reports execution storage ready before doing any writes. Local PostgreSQL 16 tests covered one destination POST from twelve requests across two processes, identical receipts, stale approval rejection, replay after restart, and shared per-client and model limits. Cloud Run failover still requires verification.

Run the cross-process test against a disposable PostgreSQL database where the test user can create schemas. Set `TEST_EXECUTION_DATABASE_URL` and run `node --test test/postgres-execution.test.mjs`.

## Signed webhook destination

For an isolated workspace, set `EXECUTION_DESTINATION=webhook`, `EXECUTION_WEBHOOK_URL` to the HTTPS receiver endpoint, and map `EXECUTION_WEBHOOK_SECRET` to a pinned Secret Manager version containing at least 32 characters of random secret material. GitHub is the default destination. The exact webhook URL is bound to approvals. Changing it invalidates their destination authorization.

The receiver must verify `X-TraceHandoff-Signature` against HMAC-SHA256 over the newline-separated timestamp, uppercase method, URL path, idempotency key, and raw body (empty for GET). Check `X-TraceHandoff-Timestamp` for freshness and store each `Idempotency-Key` atomically before processing it. Return HTTP 201 for a new delivery or 200 for an existing one, echo the key in the response header, and return JSON with `id` equal to the key and a same-origin HTTPS `url`. GET at the same endpoint consults that store and returns 404 if the key is unknown. A lost response leaves the claimed execution held until this lookup can verify its receipt. See [the test receiver](test/webhook-execution.test.mjs).

## Stop and remove the hackathon Cloud SQL instance

After judging, detach the tagged test revision from Cloud SQL and confirm the production revision uses its own configured storage. If the PostgreSQL state or receipts need to be kept, export them to an approved location and verify the export while the instance is running.

Set the project and instance to the sandbox values. Stop the instance to suspend compute charges while reviewing what to retain. Storage, retained backups, and any allocated IP address can still incur charges.

```sh
PROJECT=PROJECT_ID
INSTANCE=tracehandoff-pg-sandbox
gcloud sql instances describe "$INSTANCE" --project "$PROJECT" \
  --format='table(name,region,databaseVersion,settings.tier,settings.activationPolicy)'
gcloud sql instances patch "$INSTANCE" --project "$PROJECT" --activation-policy=NEVER
```

When the export and retention requirements are satisfied, verify the name again and confirm the deletion at the prompt. Deletion is permanent. If deletion protection is enabled, disable it for this instance immediately before deletion.

```sh
gcloud sql instances patch "$INSTANCE" --project "$PROJECT" --no-deletion-protection
gcloud sql instances delete "$INSTANCE" --project "$PROJECT"
```

Review any retained or final backups and any test-only networking or secrets separately. See [Cloud SQL start and stop instructions](https://docs.cloud.google.com/sql/docs/postgres/start-stop-restart-instance).
