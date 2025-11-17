# PWA Features Integration Checklist

Quick reference for integrating PWA features into Prompt Machine pages.

## 🚀 Quick Start (5 Minutes)

### Minimal Integration

Add to any HTML page:

```html
<!-- In <head> -->
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#7c3aed">

<!-- Before </body> -->
<script src="/frontend-config.js"></script>
<script src="/js/ab-testing.js"></script>
<script src="/js/sw-register.js"></script>
```

**Important:** Do NOT include `/frontend/` prefix in URLs - Nginx root is already set to `/opt/prompt-machine/frontend`

**Result**: Service worker registered, offline support enabled, A/B testing available.

---

## 📋 Feature-by-Feature Checklist

### ✅ Service Worker & Offline Support

**Files to include:**
```html
<script src="/js/sw-register.js"></script>
```

**Automatic features:**
- [x] Offline support with fallback page
- [x] Static asset caching
- [x] API response caching (5-minute TTL)
- [x] Update notifications

**Optional enhancements:**
```javascript
// Check if service worker is active
if (window.swManager && window.swManager.getStatus().registered) {
    console.log('Service worker active');
}

// Show cache size in UI
const size = await window.swManager.getCacheSize();
document.getElementById('cache-info').textContent = `Cache: ${size}`;
```

**Testing:**
1. Open DevTools → Application → Service Workers
2. Check "Offline" in Network tab
3. Refresh page - should still load

---

### ✅ A/B Testing

**Files to include:**
```html
<script src="/js/ab-testing.js"></script>
```

**Basic usage:**
```javascript
// 1. Create test
const test = ABTest.create('feature-test', {
    variants: ['control', 'variant-a'],
    weights: [0.5, 0.5]
});

// 2. Get variant
const variant = test.getVariant();

// 3. Apply variant
if (variant === 'variant-a') {
    // Show variant A
}

// 4. Track conversion
document.getElementById('cta').addEventListener('click', () => {
    test.trackConversion('cta_click');
});
```

**Common test patterns:**

**Button text test:**
```javascript
const ctaTest = ABTest.create('cta-text', {
    variants: ['control', 'urgent', 'benefit']
});

const texts = {
    control: 'Get Started',
    urgent: 'Start Now',
    benefit: 'Try Free'
};

button.textContent = texts[ctaTest.getVariant()];
button.onclick = () => ctaTest.trackConversion('click');
```

**Layout test:**
```javascript
const layoutTest = ABTest.create('hero-layout', {
    variants: ['image', 'video']
});

if (layoutTest.isVariant('video')) {
    heroContainer.innerHTML = '<video...>';
} else {
    heroContainer.innerHTML = '<img...>';
}
```

**Testing:**
1. Open browser console
2. Run: `ABTest.getActiveTests()`
3. Check localStorage: `pm_ab_tests`
4. Reset tests: `ABTest.clearAll()`

---

### ✅ Push Notifications

**Files to include:**
```html
<script src="/js/sw-register.js"></script>
<!-- Service worker registration includes push support -->
```

**Basic implementation:**

**Request permission:**
```javascript
async function enableNotifications() {
    const granted = await window.swManager.requestPermission();

    if (granted) {
        console.log('Notifications enabled');
    } else {
        alert('Please enable notifications in browser settings');
    }
}
```

**Send local notification:**
```javascript
await window.swManager.showNotification('Title', {
    body: 'Notification message',
    icon: '/frontend/images/icon-192.png',
    badge: '/frontend/images/badge-72.png',
    vibrate: [200, 100, 200],
    tag: 'unique-id',
    data: {
        url: '/target-page'
    }
});
```

**Check permission status:**
```javascript
const status = window.swManager.getStatus();

switch (status.pushPermission) {
    case 'granted':
        showNotificationsEnabled();
        break;
    case 'denied':
        showPermissionDeniedMessage();
        break;
    case 'default':
        showEnableNotificationsButton();
        break;
}
```

**Backend integration (Node.js):**
```javascript
// Install: npm install web-push
const webpush = require('web-push');

// Configure VAPID keys (one-time setup)
webpush.setVapidDetails(
    'mailto:admin@prompt-machine.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
);

// Send push notification
await webpush.sendNotification(
    userSubscription,  // From database
    JSON.stringify({
        title: 'New Tool Available',
        body: 'Check out our latest AI tool',
        icon: '/images/icon.png',
        data: { url: '/tools/new' }
    })
);
```

**Testing:**
1. Click notification permission button
2. Grant permission
3. Open DevTools → Application → Notifications
4. Send test notification
5. Verify notification appears

---

### ✅ Notification Settings UI

**Files to include:**
```html
<div id="notification-settings"></div>

<script src="/js/sw-register.js"></script>
<script src="/js/notification-settings.js"></script>
<script>
    // Wait for scripts to load
    setTimeout(() => {
        if (typeof NotificationSettings !== 'undefined') {
            new NotificationSettings('notification-settings');
        }
    }, 1000);
</script>
```

**Check user preferences:**
```javascript
// Get settings instance
const settings = new NotificationSettings('container-id');

// Get preferences
const prefs = settings.getPreferences();

// Check specific category
if (prefs.categories.newTools) {
    console.log('User wants new tool notifications');
}

// Check if in quiet hours
if (settings.isQuietHours()) {
    console.log('Currently in quiet hours - skip notification');
}
```

**Backend integration:**
```javascript
// Check before sending notification
async function shouldSendNotification(userId, category) {
    const prefs = await getUserPreferences(userId);

    // Check if notifications enabled
    if (!prefs.enabled) return false;

    // Check category preference
    if (!prefs.categories[category]) return false;

    // Check quiet hours
    if (isInQuietHours(prefs.quiet_hours)) return false;

    return true;
}
```

**Testing:**
1. Toggle master notification switch
2. Enable/disable categories
3. Set quiet hours
4. Click "Send Test Notification"
5. Check localStorage: `pm_notification_prefs`

---

### ✅ Dashboard Enhancements

**Files to include:**
```html
<!-- Required page structure -->
<main>
    <div id="statsContainer"></div>
    <div id="modulesGrid"></div>
    <div id="adminSections"></div>
</main>

<script src="/frontend/js/dashboard-enhancements.js"></script>
<!-- Auto-initializes on page load -->
```

**API endpoints required:**
```javascript
// GET /api/auth/me
{ user: { id, email, name, role } }

// GET /api/dashboard/stats
{
    stats: {
        totalTools: 10,
        toolsUsedToday: 3,
        totalGenerations: 45,
        successRate: 95,
        avgResponseTime: 0.5,
        timeSaved: 2.5
    }
}

// GET /api/dashboard/activity?limit=10
{
    activity: [
        {
            type: 'tool_created',
            description: 'Created Email Writer',
            timestamp: '2025-10-23T10:30:00Z',
            link: '/tools/123'
        }
    ]
}
```

**Manual refresh:**
```javascript
// Refresh activity feed
await window.dashboardEnhancements.refreshActivity();

// Reload stats
await window.dashboardEnhancements.loadStats();
```

**Testing:**
1. Load dashboard page
2. Verify quick actions panel appears
3. Check recent activity feed
4. Verify weekly usage chart
5. Check performance metrics
6. Test offline indicator (disable network)

---

## 🧪 Complete Integration Example

### Full-Featured Dashboard Page

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dashboard - Prompt Machine</title>

    <!-- PWA Meta -->
    <meta name="theme-color" content="#7c3aed">
    <link rel="manifest" href="/manifest.json">
    <link rel="icon" href="/frontend/images/icon-192.png">

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
</head>
<body class="bg-gradient-to-br from-purple-50 to-indigo-100 min-h-screen">
    <main class="container mx-auto px-4 py-8">
        <!-- Page Title -->
        <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900">Dashboard</h1>
        </div>

        <!-- Stats Container (dashboard-enhancements injects after this) -->
        <div id="statsContainer" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div class="bg-white rounded-lg shadow-md p-6">
                <div class="text-3xl font-bold text-purple-600">10</div>
                <div class="text-sm text-gray-600">Total Tools</div>
            </div>
        </div>

        <!-- Modules Grid (recent activity injects before this) -->
        <div id="modulesGrid" class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <!-- Module cards -->
        </div>

        <!-- Admin Sections (settings inject here) -->
        <div id="adminSections" class="mt-8">
            <!-- Admin content -->
        </div>
    </main>

    <!-- Load PWA Features -->
    <script src="/frontend-config.js"></script>
    <script src="/js/ab-testing.js"></script>
    <script src="/js/sw-register.js"></script>
    <script src="/js/notification-settings.js"></script>
    <script src="/js/dashboard-enhancements.js"></script>

    <script>
        // A/B test: Dashboard layout
        const dashboardTest = ABTest.create('dashboard-layout', {
            variants: ['classic', 'modern']
        });

        if (dashboardTest.isVariant('modern')) {
            document.body.classList.add('modern-layout');
        }

        // Track page view
        dashboardTest.trackInteraction('page_view');

        // Log feature status
        console.log('Service Worker:', window.swManager?.getStatus());
        console.log('A/B Tests:', ABTest.getActiveTests());
    </script>
</body>
</html>
```

---

## 🔍 Testing Checklist

### Before Deployment

**Service Worker:**
- [ ] Service worker registers successfully
- [ ] Offline mode works (test with DevTools → Network → Offline)
- [ ] Cache size is reasonable (< 50MB)
- [ ] Update notification appears on new version
- [ ] Static assets load from cache
- [ ] API calls work with network-first strategy

**A/B Testing:**
- [ ] Variants assigned consistently
- [ ] Conversions tracked correctly
- [ ] localStorage persists data
- [ ] Multiple tests can run simultaneously
- [ ] Tests can be reset

**Push Notifications:**
- [ ] Permission request dialog appears
- [ ] Permission state detected correctly
- [ ] Local notifications display
- [ ] Notification clicks open correct pages
- [ ] VAPID keys configured (if using push)

**Notification Settings:**
- [ ] UI renders correctly
- [ ] All toggles work
- [ ] Quiet hours configuration saves
- [ ] Test notification sends
- [ ] Preferences persist in localStorage

**Dashboard Enhancements:**
- [ ] All widgets render
- [ ] API calls succeed
- [ ] Activity feed loads
- [ ] Charts display correctly
- [ ] Offline indicator appears when offline
- [ ] Time updates every minute

---

## 🐛 Common Issues & Debugging

### Diagnostic Page

First, use the diagnostic page to identify issues:
```
/frontend/pwa-diagnostic.html
```

This page will show:
- Browser support status
- Script loading status
- Service worker registration details
- Real-time console output

### Issue: Service Worker Not Registering

**Symptoms:**
- Error: "Service Worker Manager not available"
- Service worker status shows "Not registered"

**Solution:**
```javascript
// 1. Check browser support
if ('serviceWorker' in navigator) {
    console.log('Service Workers supported');
} else {
    console.error('Service Workers not supported');
}

// 2. Check if HTTPS is enabled (required except on localhost)
console.log('Protocol:', window.location.protocol);

// 3. Manually register to see specific error
navigator.serviceWorker.register('/frontend/sw.js', { scope: '/' })
    .then(reg => console.log('SW registered:', reg))
    .catch(err => console.error('SW registration failed:', err));

// 4. Check DevTools → Application → Service Workers for errors
```

**Common causes:**
- Page not served over HTTPS (except localhost)
- Service worker file path incorrect
- Scope configuration mismatch
- Browser doesn't support service workers

### Issue: "NotificationSettings is not defined"

**Symptoms:**
- Error: "NotificationSettings is not defined"
- Error: "ABTest is not defined"
- Features not initializing

**Solution:**

Scripts may need time to load. Use proper initialization:

```javascript
// Wait for scripts to load before initializing
function waitForScripts(callback, maxAttempts = 10) {
    let attempts = 0;

    const check = () => {
        attempts++;

        const scriptsLoaded =
            typeof ABTest !== 'undefined' &&
            typeof NotificationSettings !== 'undefined';

        if (scriptsLoaded) {
            callback();
        } else if (attempts < maxAttempts) {
            setTimeout(check, 500);
        } else {
            console.error('Script loading timeout');
            callback(); // Proceed anyway
        }
    };

    check();
}

// Use it
document.addEventListener('DOMContentLoaded', () => {
    waitForScripts(() => {
        // Now it's safe to use all features
        const test = ABTest.create('my-test', {...});
        new NotificationSettings('container-id');
    });
});
```

**Script loading order matters:**
```html
<!-- Load in this order -->
<script src="/frontend/frontend-config.js"></script>
<script src="/frontend/js/ab-testing.js"></script>
<script src="/frontend/js/notification-settings.js"></script>
<script src="/frontend/js/sw-register.js"></script>
<!-- sw-register.js loads last because it auto-initializes -->
```

### Issue: Notifications Not Showing

**Solution:**
```javascript
// Check permission
console.log('Permission:', Notification.permission);

// Request if needed
if (Notification.permission === 'default') {
    await window.swManager.requestPermission();
}

// Check service worker is active
console.log('SW Status:', window.swManager.getStatus());
```

### Issue: A/B Test Variants Changing

**Solution:**
```javascript
// Verify persistent option
const test = ABTest.create('test', {
    variants: ['a', 'b'],
    persistent: true  // Must be true
});

// Check localStorage
console.log(localStorage.getItem('pm_ab_tests'));
```

### Issue: Dashboard Widgets Not Appearing

**Solution:**
```javascript
// Verify DOM elements exist
console.log('Stats:', document.getElementById('statsContainer'));
console.log('Modules:', document.getElementById('modulesGrid'));

// Check API responses
fetch('/api/dashboard/stats', { credentials: 'include' })
    .then(r => r.json())
    .then(console.log);
```

---

## 📚 Additional Resources

- **Full Documentation**: `/docs/PWA_FEATURES.md`
- **Test Page**: `/frontend/feature-test.html`
- **Example Implementation**: See files above

## 🆘 Support

For issues or questions:
1. Check browser console for errors
2. Review `/docs/PWA_FEATURES.md` troubleshooting section
3. Test with `/frontend/feature-test.html`
4. Contact development team

---

## ✨ Quick Wins

### Add Offline Support (2 minutes)
```html
<script src="/js/sw-register.js"></script>
```

### Add A/B Testing (5 minutes)
```html
<script src="/js/ab-testing.js"></script>
<script>
const test = ABTest.create('my-test', {
    variants: ['a', 'b']
});
// Use test.getVariant() to show different versions
</script>
```

### Add Push Notifications (10 minutes)
```html
<script src="/js/sw-register.js"></script>
<button onclick="window.swManager.requestPermission()">
    Enable Notifications
</button>
```

### Add Notification Settings (2 minutes)
```html
<div id="settings"></div>
<script src="/js/notification-settings.js"></script>
<script>
    setTimeout(() => {
        if (typeof NotificationSettings !== 'undefined') {
            new NotificationSettings('settings');
        }
    }, 1000);
</script>
```

### Enhance Dashboard (2 minutes)
```html
<!-- Add required structure -->
<div id="statsContainer"></div>
<div id="modulesGrid"></div>

<!-- Include script -->
<script src="/js/dashboard-enhancements.js"></script>
```

---

**Last Updated**: 2025-10-23
**Version**: 1.0.0
