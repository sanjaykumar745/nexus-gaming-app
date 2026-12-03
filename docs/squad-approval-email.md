# Squad approval email setup

The Admin Dashboard sends approvals through the backend endpoint
`/.netlify/functions/approve-registration`. The backend verifies the Firebase ID
token and configured admin UID, claims the pending-to-approved transition in a
Realtime Database transaction, and sends one confirmation through Resend.
Email credentials are not part of the frontend build.

## Configure the backend

1. In Resend, create an API key and verify the sending domain. Choose a `from`
   address on that verified domain.
2. In the hosting provider's **backend/function environment secrets**, set:
   - `RESEND_API_KEY`: the Resend API key.
   - `RESEND_FROM_EMAIL`: for example, `NEXUS GAMING <tournaments@example.com>`.
   - `FIREBASE_ADMIN_UID`: the Firebase Auth UID used by the Admin Dashboard.
     It must match the admin UID in `src/firebase-config.js` and
     `database.rules.json`.
   - `FIREBASE_PROJECT_ID`: `nexus-gaming-a23f6`.
   - `FIREBASE_DATABASE_URL`: the project's Realtime Database URL.
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: the full service-account JSON as a
     single environment variable. Give this service account access to Firebase
     Authentication token verification and Realtime Database. On a server
     configured with Google Application Default Credentials, this variable can
     be omitted.
3. Keep these values in backend secrets only. Do not name secret variables
   `VITE_*`, add real values to `.env.example`, or expose them to client code.
   For local development, put backend values in an ignored `.env` file.
4. Publish `database.rules.json` to Firebase Realtime Database, then redeploy
   the site/functions so the approval function receives its environment values.

Approval attempts are recorded on each registration. The email is not retried
if Resend reports a failure or the send outcome is uncertain; the admin sees an
error and the stored notification status records the failed attempt. This
prevents duplicate approval messages.
