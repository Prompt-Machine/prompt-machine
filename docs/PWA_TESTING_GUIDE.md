# PWA Features Testing Guide

Quick guide for testing all PWA features in Prompt Machine.

## 🔍 Diagnostic Tools

### 1. Diagnostic Page
**URL:** `/frontend/pwa-diagnostic.html`

**What it shows:**
- ✓ Browser compatibility check
- ✓ Real-time script loading status
- ✓ Service worker registration details
- ✓ Live console output capture

**Use this first** when troubleshooting any PWA feature issues.

### 2. Full Feature Test Page
**URL:** `/frontend/feature-test.html`

**What it includes:**
- Complete A/B testing demos
- Service worker controls
- Push notification testing
- Notification settings UI
- Dashboard enhancement preview
- Cache management tools
- Real-time test logging

## ✅ Testing Checklist

### Service Worker & Offline Support

**Quick Test (2 minutes):**

1. Open `/frontend/pwa-diagnostic.html`
2. Check "Service Worker" section shows:
   - ✓ Browser support: OK
   - ✓ Registration: Active

3. Open DevTools → Application → Service Workers
4. Verify service worker is "activated and running"

**Offline Test (3 minutes):**

1. Load any page (e.g., `/frontend/feature-test.html`)
2. Open DevTools → Network tab
3. Select "Offline" from throttling dropdown
4. Refresh page
5. **Expected:** Page loads from cache OR shows custom offline page
6. Return to "Online"
7. Refresh again - should load normally

**Cache Test:**

```javascript
// In browser console
await window.swManager.getCacheSize()
// Should return something like "2.5 MB"

await window.swManager.clearCache()
// Clears all caches

// Check status
window.swManager.getStatus()
// Should show: { supported: true, registered: true, ... }
```

---

### A/B Testing

**Quick Test (1 minute):**

1. Open browser console
2. Run:
```javascript
const test = ABTest.create('test-1', {
    variants: ['a', 'b'],
    weights: [0.5, 0.5]
});

console.log('My variant:', test.getVariant());
// Note the variant you get

// Refresh page and run again
console.log('My variant:', test.getVariant());
// Should be the SAME variant (persistent)
```

3. Check localStorage:
```javascript
localStorage.getItem('pm_ab_tests')
// Should show your test data
```

**Conversion Tracking Test:**

```javascript
const test = ABTest.create('conversion-test', {
    variants: ['control', 'variant']
});

// Track some interactions
test.trackInteraction('click');
test.trackInteraction('scroll');
test.trackConversion('purchase');

// Check stats
console.log(test.getStats());
// Should show: interactions: 2, conversions: 1
```

**Reset Test:**

```javascript
ABTest.clearAll();
// Clears all tests - you'll get new variants on next test
```

---

### Push Notifications

**Permission Test (1 minute):**

1. Open `/frontend/feature-test.html` or diagnostic page
2. Look for notification permission status
3. If "default", click "Enable Notifications"
4. Browser should show permission dialog
5. Grant permission

**Local Notification Test:**

```javascript
// Send test notification
await window.swManager.showNotification('Test Title', {
    body: 'This is a test notification',
    icon: '/frontend/images/icon-192.png',
    badge: '/frontend/images/badge-72.png',
    vibrate: [200, 100, 200],
    tag: 'test-notification'
});

// Notification should appear (desktop or mobile)
```

**Check Permission Status:**

```javascript
const status = window.swManager.getStatus();
console.log('Push permission:', status.pushPermission);
// Should be: 'granted', 'denied', or 'default'

console.log('Push supported:', status.pushSupported);
// Should be: true (in modern browsers)
```

**Troubleshooting:**

If notifications don't appear:
1. Check system notification settings (OS level)
2. Check browser notification settings
3. Verify HTTPS (required except localhost)
4. Check browser console for errors

---

### Notification Settings UI

**Integration Test (2 minutes):**

1. Create test HTML:
```html
<!DOCTYPE html>
<html>
<head>
    <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="p-8">
    <div id="settings"></div>

    <script src="/frontend/js/sw-register.js"></script>
    <script src="/frontend/js/notification-settings.js"></script>
    <script>
        // Wait for scripts to load
        setTimeout(() => {
            if (typeof NotificationSettings !== 'undefined') {
                new NotificationSettings('settings');
                console.log('Settings initialized');
            } else {
                console.error('NotificationSettings not loaded');
            }
        }, 1000);
    </script>
</body>
</html>
```

2. Open page - should see full settings UI

**Feature Test:**

1. Toggle master notification switch → Should enable/disable
2. Enable "Quiet Hours" → Should show time inputs
3. Set quiet hours: 22:00 to 08:00 → Should save
4. Toggle categories → Should persist
5. Click "Send Test Notification" → Should send notification
6. Refresh page → Settings should persist

**Check Preferences:**

```javascript
const prefs = JSON.parse(localStorage.getItem('pm_notification_prefs'));
console.log(prefs);
// Should show all your settings
```

**Quiet Hours Test:**

```javascript
// Test if current time is in quiet hours
const settings = new NotificationSettings('container');
console.log('In quiet hours:', settings.isQuietHours());
```

---

### Dashboard Enhancements

**Integration Test (3 minutes):**

1. Create test dashboard page with required structure:
```html
<main>
    <div id="statsContainer"></div>
    <div id="modulesGrid"></div>
    <div id="adminSections"></div>
</main>

<script src="/frontend/js/dashboard-enhancements.js"></script>
```

2. Open page
3. **Expected to see:**
   - ✓ Quick actions panel (gradient background, 4 buttons)
   - ✓ Recent activity feed
   - ✓ Weekly usage chart
   - ✓ Performance metrics
   - ✓ Today's stats
   - ✓ Notification settings link
   - ✓ Current time (updating)

**API Mock Test:**

If API endpoints aren't ready, mock them:

```javascript
// Mock API responses
const originalFetch = window.fetch;
window.fetch = function(url, options) {
    if (url.includes('/api/auth/me')) {
        return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
                user: { id: 1, email: 'test@test.com', name: 'Test User', role: 'user' }
            })
        });
    }

    if (url.includes('/api/dashboard/stats')) {
        return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
                stats: {
                    totalTools: 10,
                    toolsUsedToday: 3,
                    totalGenerations: 45,
                    successRate: 95,
                    avgResponseTime: 0.5,
                    timeSaved: 2.5
                }
            })
        });
    }

    if (url.includes('/api/dashboard/activity')) {
        return Promise.resolve({
            ok: true,
            json: () => Promise.resolve({
                activity: [
                    {
                        type: 'tool_created',
                        description: 'Created Email Writer tool',
                        timestamp: new Date().toISOString(),
                        link: '/tools/1'
                    },
                    {
                        type: 'tool_used',
                        description: 'Used Blog Post Generator',
                        timestamp: new Date(Date.now() - 3600000).toISOString(),
                        link: '/tools/2'
                    }
                ]
            })
        });
    }

    return originalFetch.apply(this, arguments);
};

// Reload dashboard enhancements
window.dashboardEnhancements.init();
```

**Offline Indicator Test:**

1. Open page with dashboard enhancements
2. Open DevTools → Network
3. Select "Offline"
4. **Expected:** Red "You're offline" indicator appears bottom-left
5. Select "Online"
6. **Expected:** Indicator disappears

---

## 🔧 Common Issues & Solutions

### Issue: Scripts Not Loading

**Check in browser console:**
```javascript
console.log('ABTest:', typeof ABTest);
console.log('NotificationSettings:', typeof NotificationSettings);
console.log('swManager:', typeof window.swManager);
console.log('getApiUrl:', typeof getApiUrl);
```

**If any show 'undefined':**

1. Check browser console for 404 errors
2. Verify script paths are correct
3. Check file permissions (should be readable)
4. Try loading diagnostic page first

**Solution - Wait for Scripts:**

```javascript
function waitForScripts(callback) {
    const check = () => {
        if (typeof ABTest !== 'undefined' &&
            typeof NotificationSettings !== 'undefined') {
            callback();
        } else {
            setTimeout(check, 500);
        }
    };
    check();
}

// Use it
waitForScripts(() => {
    // Safe to use features now
});
```

---

### Issue: Service Worker Not Registering

**Check requirements:**

1. **HTTPS required** (except localhost)
   ```javascript
   console.log('Protocol:', window.location.protocol);
   // Should be 'https:' or 'http:' (only if localhost)
   ```

2. **Browser support**
   ```javascript
   console.log('SW supported:', 'serviceWorker' in navigator);
   // Should be true
   ```

3. **Correct file path**
   ```javascript
   fetch('/frontend/sw.js')
       .then(r => console.log('SW file exists:', r.ok))
       .catch(e => console.error('SW file not found'));
   ```

**Manual registration test:**

```javascript
navigator.serviceWorker.register('/frontend/sw.js', { scope: '/' })
    .then(reg => {
        console.log('✓ Registration successful');
        console.log('Scope:', reg.scope);
        console.log('State:', reg.active?.state);
    })
    .catch(err => {
        console.error('✗ Registration failed:', err);
    });
```

---

### Issue: Timing Issues

If features work inconsistently, it's likely a timing issue.

**Symptoms:**
- Works on refresh but not initial load
- Sometimes works, sometimes doesn't
- "undefined is not a function" errors

**Solution - Proper Initialization:**

```javascript
document.addEventListener('DOMContentLoaded', () => {
    // Step 1: Wait for all scripts
    function waitForScripts(callback, maxAttempts = 20) {
        let attempts = 0;

        const check = () => {
            attempts++;

            const allLoaded =
                typeof ABTest !== 'undefined' &&
                typeof NotificationSettings !== 'undefined' &&
                typeof getApiUrl !== 'undefined';

            if (allLoaded) {
                callback();
            } else if (attempts < maxAttempts) {
                console.log(`Waiting for scripts... ${attempts}/${maxAttempts}`);
                setTimeout(check, 500);
            } else {
                console.error('Script loading timeout');
            }
        };

        check();
    }

    // Step 2: Initialize features
    waitForScripts(() => {
        console.log('All scripts loaded');

        // A/B Testing
        const test = ABTest.create('my-test', {
            variants: ['a', 'b']
        });

        // Notification Settings
        if (document.getElementById('settings-container')) {
            new NotificationSettings('settings-container');
        }

        // Service Worker (may take longer)
        setTimeout(() => {
            if (window.swManager) {
                console.log('Service worker ready:', window.swManager.getStatus());
            }
        }, 2000);
    });
});
```

---

## 📊 Success Criteria

### All Features Working:

- [ ] Diagnostic page shows all green checkmarks
- [ ] Service worker registers successfully
- [ ] Offline mode works (page loads when offline)
- [ ] A/B tests assign consistent variants
- [ ] Push notifications can be enabled and sent
- [ ] Notification settings UI renders and saves
- [ ] Dashboard enhancements appear correctly
- [ ] No console errors
- [ ] All features survive page refresh

### Performance:

- [ ] Page load time < 3 seconds
- [ ] Service worker install time < 2 seconds
- [ ] Cache size < 50 MB
- [ ] Offline page appears within 1 second

---

## 🎯 Quick Test Sequence (5 Minutes)

1. **Open Diagnostic Page** (1 min)
   - `/frontend/pwa-diagnostic.html`
   - Verify all green checkmarks

2. **Test Service Worker** (1 min)
   - Check registration status
   - Try offline mode

3. **Test A/B Testing** (1 min)
   - Create test in console
   - Verify persistence

4. **Test Notifications** (1 min)
   - Request permission
   - Send test notification

5. **Test Feature Page** (1 min)
   - `/frontend/feature-test.html`
   - Verify all sections load
   - Check console for errors

**All tests pass?** ✅ PWA features are working correctly!

---

## 📚 Additional Resources

- **Full Documentation:** `/docs/PWA_FEATURES.md`
- **Integration Guide:** `/docs/PWA_INTEGRATION_CHECKLIST.md`
- **Diagnostic Page:** `/frontend/pwa-diagnostic.html`
- **Test Page:** `/frontend/feature-test.html`

---

**Last Updated:** 2025-10-23
**Version:** 1.0.0
