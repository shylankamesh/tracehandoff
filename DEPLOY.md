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
