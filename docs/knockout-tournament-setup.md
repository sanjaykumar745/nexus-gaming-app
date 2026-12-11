# Knockout tournament setup

The bracket and result API runs as Cloudflare Pages Functions. Private bracket state is stored at
`/knockoutTournaments/{tournamentId}` in Realtime Database; the rules deny direct client access.
The public bracket endpoint removes result submissions and screenshot object names before returning
match status and winners. Screenshots are uploaded only by the backend to private Cloud Storage.

## Required Cloudflare secrets

In the Cloudflare dashboard, open **Workers & Pages → nexus-gaming-app → Settings → Variables and
Secrets**. Add the following to every environment where the site is deployed:

- `FIREBASE_PROJECT_ID`: `nexus-gaming-a23f6`
- `FIREBASE_DATABASE_URL`: the existing project's Realtime Database URL
- `FIREBASE_ADMIN_UID`: the existing configured administrator UID
- `FIREBASE_STORAGE_BUCKET`: `nexus-gaming-a23f6.firebasestorage.app`
- `FIREBASE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON, stored as a secret

The service account must belong to `nexus-gaming-a23f6` and have Realtime Database read/write
access and Cloud Storage object create/read/delete access on the screenshot bucket. The backend
uses the service account only after verifying a Firebase ID token, and separately checks the
configured admin UID for bracket generation, confirmation, and result decisions. Never add the
service-account JSON to source control, client environment variables, or browser code.

Grant the account the Google Cloud IAM roles `Firebase Realtime Database Admin` and
`Storage Object Admin`, scoped as narrowly as your project policy allows. These privileges are
used by the Cloudflare backend; no browser receives the service account or its OAuth token.

## Required Firebase Storage setup

Initialize the existing Firebase Storage bucket in the Firebase console if it has not already been
initialized. Publish [storage.rules](../storage.rules); direct client reads and writes to
`tournament-results/` are denied. Keep the bucket private: do not grant `allUsers` access, and do
not create public download tokens or public object ACLs. The backend returns screenshots through
an authenticated, no-store admin endpoint.

The Realtime Database rules include a private `/knockoutTournaments` path. Publish the updated
[database.rules.json](../database.rules.json) in the Firebase console. No Firebase client
configuration or project credentials need to change.

## Workflow

An administrator generates a draft bracket from approved registrations and explicitly confirms it.
Confirmation opens result submissions. A captain can submit one screenshot for an active match;
after rejection, a new submission is allowed. A tie advances no one, and can be resolved by a replay
submission or an administrator-selected tie-break winner. Approved results advance within an
ETag-guarded Realtime Database transaction. Repeating an approval is idempotent.
