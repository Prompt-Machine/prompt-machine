# PWA Features - Path Fix Applied

## Issue Resolved

**Date:** 2025-10-23
**Problem:** 404 errors when loading JavaScript files

### Root Cause

The Nginx configuration sets the document root to `/opt/prompt-machine/frontend`, so URLs should **not** include the `/frontend/` prefix.

**Nginx Config:**
```nginx
root /opt/prompt-machine/frontend;
```

**What was happening:**
- URL: `https://app.prompt-machine.com/frontend/js/ab-testing.js`
- Nginx looked for: `/opt/prompt-machine/frontend/frontend/js/ab-testing.js`
- Result: 404 Not Found

### Fix Applied

Changed all URLs from `/frontend/...` to `/...`:

**Before (❌ Wrong):**
```html
<script src="/frontend/js/ab-testing.js"></script>
<script src="/frontend/js/notification-settings.js"></script>
<script src="/frontend/js/sw-register.js"></script>
<script src="/frontend/frontend-config.js"></script>
```

**After (✅ Correct):**
```html
<script src="/js/ab-testing.js"></script>
<script src="/js/notification-settings.js"></script>
<script src="/js/sw-register.js"></script>
<script src="/frontend-config.js"></script>
```

## Files Updated

### JavaScript Files

1. **`/frontend/js/sw-register.js`**
   - Service worker registration path: `/frontend/sw.js` → `/sw.js`
   - Icon paths: `/frontend/images/...` → `/images/...`

2. **`/frontend/js/notification-settings.js`**
   - Icon paths: `/frontend/images/...` → `/images/...`

3. **`/frontend/sw.js`** (Service Worker)
   - Static asset paths: `/frontend/...` → `/...`

### Test Pages

4. **`/frontend/feature-test.html`**
   - All script src paths updated

5. **`/frontend/pwa-diagnostic.html`**
   - All script src paths updated
   - Service worker registration path updated

6. **`/frontend/script-test.html`**
   - All file check URLs updated
   - All script loading URLs updated

7. **`/frontend/notification-test.html`**
   - All script src paths updated

## Testing

### Quick Test (30 seconds)

1. **Hard refresh** your browser:
   - Windows/Linux: `Ctrl + Shift + R`
   - Mac: `Cmd + Shift + R`

2. **Open test page:**
   ```
   https://app.prompt-machine.com/feature-test.html
   ```

3. **Check browser console** - should see:
   ```
   ✓ All scripts loaded successfully
   ✓ Service worker registered
   ✓ A/B tests initialized
   ✓ Notification settings initialized
   ```

### Verify Script Loading

Open browser console and run:

```javascript
// All should return 200 (OK), not 404
fetch('/js/ab-testing.js').then(r => console.log('ab-testing:', r.status));
fetch('/js/notification-settings.js').then(r => console.log('notification-settings:', r.status));
fetch('/js/sw-register.js').then(r => console.log('sw-register:', r.status));
fetch('/frontend-config.js').then(r => console.log('frontend-config:', r.status));
```

**Expected output:**
```
ab-testing: 200
notification-settings: 200
sw-register: 200
frontend-config: 200
```

### Verify Features Load

```javascript
console.log('ABTest:', typeof ABTest);              // "object"
console.log('NotificationSettings:', typeof NotificationSettings); // "function"
console.log('swManager:', typeof window.swManager);  // "object"
console.log('getApiUrl:', typeof getApiUrl);         // "function"
```

All should show defined types, not "undefined".

## URL Pattern Reference

### ✅ Correct URLs (Use These)

```
/                                    → /opt/prompt-machine/frontend/index.html
/js/ab-testing.js                    → /opt/prompt-machine/frontend/js/ab-testing.js
/frontend-config.js                  → /opt/prompt-machine/frontend/frontend-config.js
/sw.js                               → /opt/prompt-machine/frontend/sw.js
/images/icon-192.png                 → /opt/prompt-machine/frontend/images/icon-192.png
/api/auth/me                         → Proxied to localhost:3001
```

### ❌ Wrong URLs (Don't Use)

```
/frontend/js/ab-testing.js           → Would look for: .../frontend/frontend/js/...
/frontend/frontend-config.js         → Would look for: .../frontend/frontend/...
/frontend/sw.js                      → Would look for: .../frontend/frontend/sw.js
```

## Integration Guide

When creating new HTML pages, use these correct paths:

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>My Page</title>

    <!-- Correct paths -->
    <link rel="manifest" href="/manifest.json">
    <link rel="icon" href="/images/icon-192.png">
</head>
<body>
    <!-- Your content -->

    <!-- Load scripts with correct paths -->
    <script src="/frontend-config.js"></script>
    <script src="/js/ab-testing.js"></script>
    <script src="/js/notification-settings.js"></script>
    <script src="/js/sw-register.js"></script>

    <script>
        // Your page-specific code
    </script>
</body>
</html>
```

## Status

✅ **All path issues resolved**
✅ **All test pages updated**
✅ **All JavaScript files corrected**
✅ **Ready for testing**

## Next Steps

1. **Clear browser cache** (hard refresh)
2. **Test feature page:** `/feature-test.html`
3. **Verify console has no 404 errors**
4. **Test PWA features work correctly**

## Additional Notes

### Missing Icons

The following icon files are referenced but not yet created:
- `/images/icon-192.png`
- `/images/icon-512.png`
- `/images/badge-72.png`

See `/images/PWA_ICONS_NEEDED.md` for how to create these.

**Impact:** PWA features work without icons, but notifications will use browser default icons instead of custom ones.

---

**Fixed By:** Claude Code
**Date:** 2025-10-23
**Version:** 1.0.2
