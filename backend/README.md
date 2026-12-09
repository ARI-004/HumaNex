# HumaNex Backend - Authentication, Appointments & Video Consultations

This backend handles authentication (JWT + bcrypt + HTTP cookies), patient-doctor appointments, and Stream Video consultation credentials, backed by MySQL (local or cloud-hosted).

---

## Architecture Overview

All authentication and authorization logic is organized in the `auth/` directory:

```
backend/
├── auth/
│   ├── config/
│   │   └── db.js            # MySQL connection pool + SSL support + auto-schema initialization
│   ├── controllers/
│   │   └── auth.controller.js # Signup, Login, Logout, Profile (me), Role validation
│   ├── middleware/
│   │   └── auth.middleware.js # authenticateToken (JWT) & authorizeRoles (RBAC)
│   ├── models/
│   │   └── user.model.js    # MySQL user queries (findByEmail, findById, create)
│   ├── routes/
│   │   └── auth.routes.js   # Public & role-protected route definitions
│   ├── schema.sql           # SQL schema for direct DB creation
│   └── index.js             # Unified module exports
├── src/
│   ├── lib/
│   │   └── env.js           # Environment variable validation
│   ├── routes/
│   │   └── auth.route.js    # Mounts auth/routes into Express
│   └── server.js            # Express server (CORS, cookies, error handling)
├── .env                     # Your local/cloud credentials (ignored in git)
└── .env.example             # Template for configuration
```

---

## Deploying MySQL to the Cloud

You can deploy your MySQL database on any cloud provider, such as:
- **TiDB Cloud** (Free Serverless MySQL)
- **Aiven for MySQL** (Free tier available)
- **Railway** / **Clever Cloud** / **Render**
- **AWS RDS** / **Google Cloud SQL** / **DigitalOcean**

### Option A: Using Single Connection URL
In your `.env` file, set:
```env
MYSQL_URL=mysql://<username>:<password>@<host>:<port>/<database_name>?ssl={"rejectUnauthorized":false}
```

### Option B: Using Discrete Environment Variables
```env
MYSQL_HOST=your-cloud-db-host.com
MYSQL_PORT=3306
MYSQL_USER=your_db_username
MYSQL_PASSWORD=your_db_password
MYSQL_DATABASE=humanex_db
MYSQL_SSL=true
```

> **Note on Auto-Table Creation**:
> When the backend server boots up, `initDB()` in `auth/config/db.js` creates the existing `users` and `appointments` tables if needed. The video-call initializer separately creates `video_calls`; all use `CREATE TABLE IF NOT EXISTS` and the existing MySQL pool.

---

## Roles and Authorization

The system supports 3 primary roles matching the frontend:
1. **`patient`**: Access to Patient Dashboard (`Date of birth` required on registration).
2. **`doctor`**: Access to Clinician Dashboard (`Medical registration number` required on registration).
3. **`hospital`**: Access to Hospital Management (`Hospital / organization name` required on registration).

### Endpoints:
- `POST /api/auth/signup`: Create user account (`name`, `email`, `password`, `role`, `extra`).
- `POST /api/auth/login`: Authenticate existing user (`email`, `password`, `role`).
- `POST /api/auth/logout`: Invalidate session and clear auth cookie.
- `GET /api/auth/me`: Fetch authenticated user profile (requires Bearer token or cookie).
- `GET /api/auth/patient-only`: Protected route requiring `patient` role.
- `GET /api/auth/doctor-only`: Protected route requiring `doctor` role.
- `GET /api/auth/hospital-only`: Protected route requiring `hospital` role.

---

## Running the Backend

```bash
cd HumaNex/backend
npm install
npm run dev
```

The server runs on `http://localhost:5000` by default.

## Appointment API

The backend initializes an `appointments` table with `CREATE TABLE IF NOT EXISTS`
using the existing MySQL pool. It references the existing `users` table and does
not create or seed users. Appointment endpoints require the existing JWT as a
Bearer token or the existing `token` cookie.

- `GET /api/appointments/doctors` — patient only; returns registered doctors' IDs and names.
- `POST /api/appointments` — patient only; body: `doctorId`, `appointmentDateTime` (future ISO 8601 date-time with timezone), optional `reason`.
- `GET /api/appointments` — patient sees their own bookings; doctor sees bookings assigned to them.
- `PATCH /api/appointments/:appointmentId/status` — assigned doctor can complete or cancel; patient can cancel their own booking. Only `booked` appointments can transition to `cancelled` or `completed`.

Example booking body:

```json
{
  "doctorId": 12,
  "appointmentDateTime": "2027-01-10T10:30:00Z",
  "reason": "Follow-up consultation"
}
```

Status update body:

```json
{ "status": "cancelled" }
```

### Postman verification

1. Start the backend with `npm run dev` from `backend/` and confirm the startup log says the appointments table is ready.
2. Sign up or log in as a patient using the existing `/api/auth/signup` or `/api/auth/login` endpoint. Copy the returned token.
3. Call `GET http://localhost:5000/api/appointments/doctors` with `Authorization: Bearer <patient-token>`. Confirm it contains registered doctor IDs and only public names.
4. Book with `POST http://localhost:5000/api/appointments`, the patient token, JSON content type, and the example body using a future date/time. Confirm a `201` response with a real appointment ID and patient/doctor details.
5. Call `GET http://localhost:5000/api/appointments` as the patient and confirm that booking appears. Log in as the assigned doctor and repeat; confirm the same appointment appears. Other patients and doctors should not see it.
6. Try an unknown or patient-role `doctorId` while booking; expect `404`. Try a past or invalid date-time; expect `400`. Try an appointment ID not associated with the logged-in account for status changes; expect `403`.
7. As the patient, PATCH their appointment to `completed`; expect `403`. As the assigned doctor, PATCH it to `completed`; expect success. Try changing the completed appointment again; expect `409`. A patient can cancel their own booked appointment; the assigned doctor can cancel it as well.
8. Try each protected endpoint without a token; expect `401`. Try with a hospital account; expect `403`.


The repository does not include an automated test suite or a configured test database, so the database and role checks above require a MySQL-backed Postman run. Do not use mock IDs: create real patient and doctor accounts through the existing auth API first.

## Stream Video consultations

Install the backend dependency with `npm install` from `backend/`. Configure these values in the backend `.env` using the placeholders in `.env.example`:

```env
STREAM_API_KEY=your_stream_api_key
STREAM_API_SECRET=your_stream_api_secret
STREAM_CALL_TYPE=humanex_consultation
```

The Stream API secret is backend-only. The API key is public and is returned with authorized video credentials. If the API key or secret is missing, authenticated video endpoints return `503`; the rest of the backend can continue running. The backend maps MySQL IDs to stable Stream IDs in the form `humanex_user_<mysql_user_id>`, upserts real patient and doctor users, and issues a one-hour Stream user token. No Stream tokens are stored in MySQL.

The `video_calls` table has a unique appointment foreign key, so the system allows at most one session per appointment. It stores the Stream call type and ID, creator, lifecycle status and timestamps. Call lifecycle states are `creating`, `active`, `ending`, and `ended`. `video_call_jobs` is a durable MySQL outbox; it stores operation metadata only, never Stream tokens or secrets.

The backend worker processes `ENSURE_CALL`, `END_CALL`, and `CANCEL_CALL` jobs in ID order per call. It leases jobs for 60 seconds, reclaims abandoned leases, and retries failures with exponential delay up to one hour. Two workers use a compare-and-set lease so one job is not claimed by both. Stream requests happen outside database transactions. Startup and periodic reconciliation queue work for interrupted creation/ending and cancelled appointments. Failures remain retryable and are retained in the job table.

Patient and doctor appointment cancellations retain the existing authorization checks. If a call is creating, active, or ending, the same cancellation transaction transitions it to `ending` and enqueues a `CANCEL_CALL`. After commit, the API attempts cleanup immediately; the worker retries if Stream is unavailable. The cancellation response includes `videoCleanupPending` when cleanup has not yet completed. Cancellation soft-deletes only that Stream call (`hard: false`); it does not delete Stream users. Doctor ending queues `END_CALL`, calls Stream outside the transaction, and returns `202` with `status: "ending"` and `cleanupPending: true` while work is pending. Neither operation completes the appointment.

### Stream Dashboard configuration

Before testing, create the custom Video call type named `humanex_consultation` in the Stream Dashboard. Configure permissions so the ordinary `user` role has `JoinCall` disabled, and the `call_member` role has `JoinCall` enabled and `JoinEndedCall` disabled. The backend adds exactly the assigned patient and doctor as `call_member` members. Membership alone does not restrict call access, so these permissions are required to prevent ordinary authenticated users joining another participant's call and to prevent rejoining a doctor-ended call. These settings cannot be verified by source code; verify them in the Stream Dashboard. Do not substitute the open default call type. Leave recording and transcription disabled.

### Video API

All routes require existing HumaNex authentication and a current patient or doctor account. Every route checks the authenticated database ID against the appointment participants; user IDs supplied by the frontend are not accepted.

- `POST /api/video/appointments/:appointmentId/start` — assigned doctor only; queues/ensures the appointment's unique Stream call and returns credentials when active. If creation/recovery is still running, responds `202` with `status: "creating"` and `operationPending: true`.
- `POST /api/video/appointments/:appointmentId/join` — assigned patient or doctor; only returns credentials for an active call on a still-booked appointment.
- `GET /api/video/appointments/:appointmentId/status` — assigned participant only; returns `not_started`, `creating`, `active`, or `ended`.
- `POST /api/video/appointments/:appointmentId/end` — assigned doctor only; queues an idempotent Stream end. Returns `202` with `status: "ending"` and `cleanupPending: true` while retryable cleanup is pending. It does not complete the appointment. A patient leaving normally should use Stream's client-side leave operation, not this endpoint.

Start/join credentials contain the Stream API key, short-lived user token, mapped Stream user identity, call ID/type and appointment ID. The Stream API secret is never returned.

### Postman verification

Use the existing login API and `Authorization: Bearer <token>` for each step. Use real patient, doctor and appointment records; do not copy the returned Stream token into logs or shared output.

1. Log in as the doctor assigned to a booked appointment. `POST /api/video/appointments/:id/start` should return that doctor's mapped Stream identity and a call ID, or `202` while the durable ensure job is pending. Confirm one `video_calls` row exists with status `active` after the worker finishes.
2. Log in as the assigned patient. `POST /api/video/appointments/:id/join` should return a token for the patient's mapped Stream identity and the same call ID/type.
3. Try joining as an unrelated patient; expect `403`. Try starting as a different doctor; expect `403`.
4. Try ending as the patient; expect `403`. End as the assigned doctor; expect status `ended` and a populated `ended_at`, or `202` while the durable end job is pending. Repeating the end request should return success without a duplicate session.
5. Try joining after ending; expect `409`. Try starting or joining for cancelled/completed appointments; expect `409`.
6. With Stream credentials unset, authenticated video requests should return `503` without terminating backend startup.

When a patient or doctor cancels an appointment with a call, expect the normal appointment response plus `videoCleanupPending`; if true, poll the database/job state or wait for the worker retry before considering Stream cleanup complete. The Stream call is soft-deleted, while the MySQL row remains for audit history.

Run deterministic worker tests with `npm test` from `backend/`. Database-backed Postman calls and live Stream operations still require configured MySQL, Stream credentials, and the Dashboard call type/permission setup. Unit tests and JavaScript syntax checks do not verify those external integrations.
