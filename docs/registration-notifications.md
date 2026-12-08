# Registration email notifications

The registration endpoint is a Cloudflare Pages Function at `POST /api/registrations`. It verifies the Firebase ID token, checks that the registration belongs to that UID, reserves a stable registration ID in the notification Durable Object, writes the existing registration record to Realtime Database, and commits two email events to the outbox.

The Firebase record remains at `registrations/{pushKey}` and keeps the existing fields and `pending` status. `createdAt` is set with the Realtime Database server timestamp placeholder. No notification fields are added to the registration record.

## Cloudflare resources and configuration

The Pages project binds to a separately deployed SQLite-backed Durable Object Worker:

- Worker name: `nexus-gaming-notification-outbox`
- Durable Object class: `NotificationOutbox`
- Pages binding: `NOTIFICATION_OUTBOX`
- Durable Object identity: `registration-notification-outbox`

Deploy/configure the Durable Object Worker before configuring the Pages binding. Cloudflare Pages cannot create or deploy a Durable Object itself. The root `wrangler.toml` `name` must match the existing Pages project name before anyone deploys it.

Pages environment variables:

- `FIREBASE_PROJECT_ID`
- `FIREBASE_DATABASE_URL`
- `FIREBASE_ADMIN_UID`
- `REGISTRATION_ADMIN_EMAIL`

Outbox Worker secrets:

- `APPS_SCRIPT_WEB_APP_URL`
- `APPS_SCRIPT_HMAC_SECRET`

Set these values in Cloudflare’s environment/secret settings. Do not put real values in `wrangler.toml`, `.env.example`, frontend variables, or GitHub. For local development, put local-only values in ignored `.dev.vars` files in the Pages and Worker project directories.

## Apps Script request contract

The outbox sends an HTTPS POST to the Apps Script web app. The request body is a JSON envelope:

```json
{
  "timestamp": "unix-seconds",
  "eventId": "registration-confirmation:<registration-id>",
  "payload": "{\"eventId\":\"...\",\"registrationId\":\"...\",\"type\":\"registration-confirmation\",\"recipient\":\"...\",\"subject\":\"...\",\"text\":\"...\",\"html\":\"...\"}",
  "signature": "lowercase-hex-hmac-sha256"
}
```

The signature is HMAC-SHA256 using the shared secret and this exact UTF-8 message:

```text
<timestamp>
<eventId>
<payload>
```

The `payload` field is a JSON string so both runtimes sign the exact same bytes. Apps Script should:

1. Parse `e.postData.contents` and reject malformed envelopes.
2. Reject timestamps more than five minutes from current time.
3. Recompute the HMAC with the secret stored in Script Properties and compare the lowercase hex signature without early-exit comparison.
4. Parse `payload` only after signature validation.
5. Accept only `registration-confirmation` and `new-registration-admin` event types.
6. Persist the event ID and completion state so a repeated request returns success without sending the email again.
7. Send with `GmailApp.sendEmail(recipient, subject, text, { htmlBody: html })` and return JSON in the form `{"ok":true,"eventId":"<same event ID>"}`.

Store the same HMAC secret in Cloudflare Worker secrets and Apps Script Project Settings → Script Properties. The Apps Script URL is configured only as a Cloudflare Worker secret. Apps Script source is external to this repository; update the existing `doPost(e)` handler before enabling the Pages endpoint.

## Idempotency, retries, and status

The form keeps the same idempotency key after a failed attempt with unchanged form data. The Durable Object stores the UID/key mapping, payload fingerprint, chosen Firebase push ID, and both notification records before the Firebase write. Reuse of the same key with changed registration data returns a conflict. If the Firebase write succeeded but the browser or Pages Function lost the response, a retry reuses that ID. The create-only Firebase write may be denied because the record already exists; the endpoint then reads the owner-visible record, verifies that its fields match, and commits the existing events.

After Firebase succeeds, the outbox marks the events pending and schedules an alarm. Each event has a stable event ID. The Durable Object records attempts, last-attempt time, sent time, and a bounded error message. Transient network errors, HTTP 408/429, and HTTP 5xx are retried with exponential backoff; other HTTP 4xx responses are marked failed. Retries stop after ten attempts or 24 hours, whichever comes first. The admin-only status route is:

```text
GET /api/admin/registration-notifications/{registrationId}
Authorization: Bearer <Firebase ID token>
```

Email delivery is at-least-once across the Cloudflare/Gmail boundary. Apps Script event-ID deduplication prevents repeat sends after an ambiguous response, but Gmail sending and Apps Script persistence are not one transaction, so strict exactly-once delivery cannot be guaranteed.

Cloudflare Free quotas apply to the Worker, Pages Function, Durable Object requests/alarms, and SQLite operations. If a quota is reached, new operations may fail; the endpoint reports a failed reservation rather than claiming success. Monitor status and Cloudflare usage. Apps Script/Gmail quotas are separate.

## Local checks and rollout

Run:

```sh
npm run build
npm run lint
npm run test:registration-notifications
npm run test:approval
```

For local Pages/DO integration, start the outbox Worker with Wrangler in `workers/notification-outbox`, and run `wrangler pages dev ./dist` from the repository root with the local Durable Object binding and local secrets configured. Do not point local tests at production Firebase or Gmail.

Before any deployment, verify the Pages project name in `wrangler.toml`, set the production/preview variables and secrets, deploy the outbox Worker, configure the Pages binding, and test with a non-production Apps Script deployment. Rollback by restoring the previous client-side Firebase registration submission and disabling/removing the Pages Function binding; this pauses new emails while retaining the existing Resend approval implementation.
