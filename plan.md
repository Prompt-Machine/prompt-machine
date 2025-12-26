# CSRF Token Fix Plan - Final Resolution

## Root Cause Analysis

The investigation revealed **multiple compounding issues** causing the persistent CSRF 403 errors:

### Issue 1: SameSite Cookie Attribute (CRITICAL)
**Location:** `/api/src/middleware/csrf.js` line 96
```javascript
sameSite: 'lax'
```
**Problem:** `SameSite=Lax` only sends cookies on same-site requests. When frontend is on `app.prompt-machine.com` or `prompt-machine.com` and API is on `api.prompt-machine.com`, the cookie is NOT sent with PUT/POST requests.

**Fix:** Change to `sameSite: 'none'` with `secure: true` for cross-subdomain requests in production.

### Issue 2: Fetch Wrapper Chain Broken (CRITICAL)
**Location:** Script loading in HTML files
```html
<script src="/js/smart-fetch.js"></script>   <!-- Installs wrapper -->
<script src="/js/csrf-helper.js"></script>   <!-- REPLACES wrapper -->
```
**Problem:** csrf-helper.js completely replaces smart-fetch's wrapper instead of chaining with it. This means:
- Smart-fetch's retry logic is bypassed
- The CSRF wrapper calls native fetch directly via `window._originalFetch`

**Fix:** Modify csrf-helper.js to chain with smart-fetch instead of replacing it.

### Issue 3: Cookie Not Being Read Correctly
**Location:** `/frontend/js/csrf-helper.js` lines 9-18
**Problem:** When cookie is set from API subdomain with domain `.prompt-machine.com`, JavaScript on the main domain may not be able to read it correctly via `document.cookie`.

**Fix:** Ensure consistent cookie domain handling and add fallback to always fetch fresh token if cookie read fails.

## Implementation Plan

### Step 1: Fix CSRF Middleware Cookie Settings
**File:** `/opt/prompt-machine/api/src/middleware/csrf.js`

Change cookie options to:
```javascript
const cookieOptions = {
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000
};
```

Key changes:
- `sameSite: 'none'` in production (allows cross-subdomain)
- `secure: true` required when sameSite is 'none'
- Remove domain override to let browser handle it

### Step 2: Fix csrf-helper.js to Chain Properly
**File:** `/opt/prompt-machine/frontend/js/csrf-helper.js`

The wrapper should:
1. Store the CURRENT `window.fetch` (which may be smart-fetch's wrapper)
2. Add CSRF headers
3. Call the stored fetch (not `_originalFetch`)
4. Only use `_originalFetch` for the token fetch endpoint to avoid recursion

### Step 3: Ensure Credentials Are Always Included
**File:** `/opt/prompt-machine/frontend/js/csrf-helper.js`

Always set `credentials: 'include'` for API calls to ensure cookies are sent.

### Step 4: Add Debug Logging
Add temporary logging to trace:
- What token is being sent in header
- What token is in cookie (if readable)
- What the server receives

## Files to Modify

1. `/opt/prompt-machine/api/src/middleware/csrf.js` - Cookie settings
2. `/opt/prompt-machine/frontend/js/csrf-helper.js` - Wrapper chain fix

## Testing Plan

After fixes:
1. Clear browser cookies
2. Load settings.html
3. Try to save email settings
4. Verify no 403 error
5. Check that cookie is being sent with request (Network tab)
