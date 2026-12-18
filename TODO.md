# BrandOS Fix Plan — Task List

## Previous Root Causes Found
1. **Export PDF buttons 500** — Cloudinary creds invalid (API secret placeholder, 10 chars) → `401 Invalid Signature` → `renderPdf` throws 500 after PDFKit fallback.
2. **MongoDB hangs 10s** — unreachable Atlas URI leaves Mongoose buffering operations (`bufferCommands` default true) → signup/login/DB lookups time out.
3. **`npm run seed` broken** — package.json points to non-existent `src/utils/seed.js`.

---

## Current Fix — Render Backend Crash (exits early, no output)

### Goal
Fix the "Application exited early with no output" crash on Render by making startup errors visible and removing Render-specific crash risks.

### Steps
- [x] 1. Edit `server/src/utils/logger.js` — always add Console transport (even in production)
- [x] 2. Edit `server/src/index.js` — add early visible startup/crash logging
- [x] 3. Edit `server/package.json` — move `mongodb-memory-server` to devDependencies
- [x] 4. Edit `server/src/config/cloudinary.js` — safe fallback if credentials missing / package corrupt
- [x] 5. Test server boots locally in production mode
- [x] 6. Make `uploadToCloudinary` defensive (guard null / unconfigured)
- [x] 7. Regenerate package-lock.json to sync devDependencies
- [ ] 8. (Manual) Commit, push, redeploy on Render and check logs

## Real Crash Found After Logging Fix
`[FATAL uncaughtException] Error: Cannot find module './analytics/getSDKVersions'` — from corrupt/incomplete `cloudinary` package in Render's cached `node_modules`. `npm install` reused cache (423ms "up to date"). Defensive require now prevents this from crashing the server. A clean install (Render "Clear build cache" or new commit) will restore Cloudinary uploads.

---

# Google Sign-In / Logon / Dashboard Reliability Fix Plan

## Verified Working (live, real MongoDB)
- Signup 201, login 200, `/auth/me` 200, `/orgs/current` 200, `/orgs/stats` 200, `/brandkits` 200, `/assets` 200
- Refresh-token rotation with httpOnly cookie ✓
- Google Client ID matches on client + server ✓
- Real Gemini AI card generation (`gemini-flash-latest`) returns 200 ✓

## Fixes
- [x] 1. `server/src/utils/tokenUtils.js` — add `getJwtSecret()` fallback (same `demo-fallback-secret-brandos-2024` as middleware) so token generation always matches verification
- [x] 2. `server/src/utils/demoStore.js` — move `let demoMembers` declaration above getters (fix hoisting hazard)
- [x] 3. `client/src/components/auth/GoogleButton.jsx` — harden GSI init: reuse existing script tag, re-attach onload on remount, never remove shared script (fixes StrictMode + login↔signup flicker)
- [x] 4. `client/src/api/auth.js` + `client/src/context/AuthContext.jsx` + `client/src/pages/LoginPage.jsx` — wire "Remember me" through to `/auth/login`
- [x] 5. `server/src/controllers/authController.js` — `login` accepts `rememberMe` → 30-day cookie vs default 7-day
- [x] 6. `api/index.js` — replace `'*'` CORS with allow-list parity (`CLIENT_URL`, localhost, *.vercel.app), keeps Google + cookies working on Vercel
- [x] 7. Create `verify_auth_dashboard.js` — consolidated one-command regression suite (PASS/FAIL report)
- [x] 8. Restart server → run `verify_auth_dashboard.js` → `npm run build` in client

### Verification Result (2026-08-02)
**17/17 PASS** via `verify_auth_dashboard.js`:
- health 200, signup 201 + httpOnly cookie, /auth/me 200
- Dashboard: /orgs/current 200, /orgs/stats 200, /brandkits 200, /assets 200
- Login (existing) 200 + remember-me Max-Age=2592000 (30 days)
- Refresh rotation 200 + cookie rotated + new token works on stats
- Demo login 200 + demo stats 200
- Google Client ID present & matching on client + server
- Client production build (vite build) OK

## Known (deferred per plan)
- Seeded `demo@brandos.io` user not present in the current Atlas DB → use fresh signup or demo login to test
- `VITE_GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_ID` present & matching (Google button renders)

---

## ✨ Gemini AI-Powered Card Generation (New Card)

### Goal
Make the **"New Card"** asset page work with the configured `GEMINI_API_KEY` — generate a complete card design (Fabric.js elements: shapes + text) from a text prompt using the brand kit's colors/fonts/logo.

### Steps
- [x] 1. Create `server/src/controllers/aiController.js` — `generateCard` + `generateCardCopy` using `@google/generative-ai`
- [x] 2. Create `server/src/routes/aiRoutes.js` — protected `/api/ai/*` routes
- [x] 3. Mount AI routes in `server/src/index.js`
- [x] 4. Add demo-mode fallbacks — `demoController.js` handlers + `demoRoutes.js` + `client/src/api/client.js` rewrites
- [x] 5. Add client API helpers — `client/src/api/ai.js`
- [x] 6. Update `client/src/pages/CardEditor.jsx` — AI Generate button + prompt input + AI copy
- [ ] 7. Restart server and test `POST /api/ai/generate-card`
- [ ] 8. Manual browser test — login → New Card → ✨ AI Generate

### Verification Checklist
- [ ] `GEMINI_API_KEY` present in `server/.env`
- [ ] Server boots and `/api/health` returns ok
- [ ] `POST /api/ai/generate-card` returns Fabric elements JSON
- [ ] Card editor renders generated shapes/text on canvas
- [ ] Save generated card persists to Assets
- [ ] Demo mode AI generation works without DB/Gemini

