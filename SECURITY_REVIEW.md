# ReelCraft — Security Review

**Scope:** Next.js frontend (`src/`), Express API (`server/src/`), BullMQ workers (`server/src/worker/`), Cloudflare R2 storage, MongoDB models, AI generation & chat endpoints, and Razorpay test-mode billing.

## 1. Controls Implemented & Verified

### Authentication, RBAC & Account Blocking
- Every private route verifies Firebase Auth ID tokens server-side with revocation checking (`verifyIdToken(idToken, true)`) in `server/src/middleware/auth.ts`.
- Data queries are strictly scoped to `userId: req.authUser.userId` across projects, clips, jobs, assets, generations, and billing orders.
- Role-based access control (`role: "user" | "admin"`) is enforced server-side via `requireAdmin` on every `/api/admin/*` endpoint. Initial admins bootstrap via `ADMIN_EMAILS`.
- Blocked users (`isBlocked: true`) receive immediate `403 USER_BLOCKED` on all private routes. Administrators cannot block themselves.

### Direct Upload Security & Moderation
- Videos, assets, and generation reference images upload directly to private Cloudflare R2 buckets via short-lived presigned PUT URLs locked to content type and exact byte length.
- Server verifies uploaded object existence/size with `HeadObject`, verifies duration/streams with `ffprobe`, sanitizes filenames with `path.basename`, and rejects prohibited metadata keywords.
- Projects enter the admin moderation queue (`moderationStatus: "pending" | "approved" | "flagged" | "removed"`). Removing a violating project deletes its stored R2 objects and clips.
- Media playback URLs are short-lived presigned GET URLs (`3600s` default); no public R2 bucket access is required.

### Payment & Webhook Integrity (Razorpay Test Mode)
- Orders are created server-to-server using Basic Auth against `POST https://api.razorpay.com/v1/orders` with optional `Idempotency-Key` support.
- Checkout signatures (`order_id|payment_id`) are verified using HMAC-SHA256 + `crypto.timingSafeEqual`.
- Webhooks (`POST /api/billing/webhook`) are mounted with `express.raw({ type: "application/json" })` **before** `express.json()` and verified against `x-razorpay-signature` using `RAZORPAY_WEBHOOK_SECRET`.
- Double-layer idempotency: unique `WebhookEvent.eventId` prevents replay, and atomic `BillingOrder.findOneAndUpdate({ razorpayOrderId, status: { $ne: "paid" } }, ...)` ensures Pro plans and credits are granted **exact once**.

### AI Safety, Cost Caps & Prompt Injection Defense
- Chat editing (`server/src/services/chat-editor.ts`) never executes LLM-generated code — only Zod-validated JSON actions on `EditDoc`.
- `/api/generations` runs deterministic pre-flight safety filtering (stripping zero-width evasion characters) AND handles provider-side RAI/safety blocks (`raiMediaFiltered*`, `promptFeedback.blockReason`, `finishReason`).
- Strictly **one active generation per user** via both pre-check and MongoDB partial unique index (`one_active_generation_per_user`).
- Atomic per-user and site-wide daily spend reservation in `SpendLedger`, with automatic rollback/refund on failure or safety block.

### Logging, Error Monitoring, Backups & Data Deletion
- `helmet()` security headers, strict CORS allowlist, `express.json({ limit: "2mb" })`, and per-route `express-rate-limit`.
- Structured JSON request/error logging with correlation `X-Request-Id` and recursive secret redaction (`server/src/services/logger.ts`).
- Production `500` responses hide stack traces and persist sanitized records to `ErrorEvent` for admin triage.
- Public abuse reporting (`/api/reports`) and frontend error reporting (`/api/monitoring/client-error`) are strictly rate-limited and Zod-validated.
- Gzipped MongoDB snapshots export privately to R2 under `backups/` (`POST /api/admin/backups` or `npm --prefix server run backup`).
- Account deletion (`DELETE /api/users/me` requiring `{ confirm: "DELETE" }`) erases R2 objects, MongoDB documents across all collections, and the Firebase Auth user.

## 2. Pre-Launch Hardening Checklist (Action Required Before Production)
- [ ] **Legal Review:** Replace draft wording on `/terms` and `/privacy` after counsel review (GDPR, CCPA/CPRA, India DPDP, GST/refund policies).
- [ ] **R2 Lifecycle Rules:** Configure Cloudflare R2 lifecycle rules on `exports/` (7d), `generations/` (7d), and `backups/` (e.g. 30–90d) as defense-in-depth alongside worker cleanup.
- [ ] **Backup Encryption & Restore Drill:** Enable R2 server-side encryption / customer-managed encryption for `backups/` and run a periodic restore drill into a staging MongoDB database.
- [ ] **Razorpay Live Cutover:** Switch `RAZORPAY_KEY_ID` from `rzp_test_` to live keys only after webhook endpoint HTTPS TLS and GST invoices are verified.
- [ ] **Content-Security-Policy (CSP):** Add a tuned Next.js CSP header allowing your API origin, R2 signed URL domain, Firebase Auth, and `https://checkout.razorpay.com`.
- [ ] **External Alerting:** Pipe `ErrorEvent` / stdout JSON logs to an external alerting sink (Sentry, Datadog, or Cloud Logging) for PagerDuty/Slack notifications.
- [ ] **Automated Media Moderation:** Consider adding automated video frame NSFW/CSAM hash scanning on uploaded source videos prior to public sharing features.
- [ ] **Secret Rotation:** Rotate all API keys (`GEMINI_API_KEY`, `LLM_API_KEY`, `WHISPER_API_KEY`, `RAZORPAY_*`, `R2_*`, `FIREBASE_PRIVATE_KEY`) and store them in a secret manager rather than `.env` files on disk.
