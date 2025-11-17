# Progressive Web App Features Documentation

## Overview

This document covers the new PWA (Progressive Web App) features added to Prompt Machine, including A/B testing, service workers, push notifications, notification preferences, and dashboard enhancements.

## Table of Contents

1. [A/B Testing Framework](#ab-testing-framework)
2. [Service Worker & Offline Support](#service-worker--offline-support)
3. [Push Notifications](#push-notifications)
4. [Notification Settings UI](#notification-settings-ui)
5. [Dashboard Enhancements](#dashboard-enhancements)
6. [Integration Guide](#integration-guide)
7. [Testing](#testing)
8. [Troubleshooting](#troubleshooting)

---

## A/B Testing Framework

### File Location
`/frontend/js/ab-testing.js`

### Features
- Client-side variant assignment with weighted randomization
- localStorage-based persistence
- Conversion and interaction tracking
- Analytics integration
- Multiple concurrent tests support

### Quick Start

```javascript
// Create a test
const test = ABTest.create('hero-cta-test', {
    variants: ['control', 'variant-a', 'variant-b'],
    weights: [0.33, 0.33, 0.34],  // Must sum to 1.0
    persistent: true  // Remember user's variant
});

// Get assigned variant
const variant = test.getVariant();

// Apply variant
if (variant === 'variant-a') {
    document.getElementById('cta').textContent = 'Try Free Now';
} else if (variant === 'variant-b') {
    document.getElementById('cta').textContent = 'Get Started Today';
}

// Track interactions
document.getElementById('cta').addEventListener('click', () => {
    test.trackConversion('cta_click');
});
```

### API Reference

#### `ABTest.create(testId, config)`

Creates or retrieves an A/B test.

**Parameters:**
- `testId` (string): Unique identifier for the test
- `config` (object):
  - `variants` (array): Array of variant names (min 2)
  - `weights` (array): Optional weights (must sum to 1.0)
  - `persistent` (boolean): Whether to persist variant (default: true)

**Returns:** `ABTest` instance

#### `test.getVariant()`

Returns the assigned variant name.

#### `test.isVariant(variantName)`

Checks if current variant matches the given name.

**Parameters:**
- `variantName` (string): Variant to check

**Returns:** boolean

#### `test.trackInteraction(eventName, metadata)`

Tracks a user interaction with the variant.

**Parameters:**
- `eventName` (string): Event name (default: 'interaction')
- `metadata` (object): Additional event data

#### `test.trackConversion(eventName, metadata)`

Tracks a conversion event.

**Parameters:**
- `eventName` (string): Event name (default: 'conversion')
- `metadata` (object): Additional data (can include `value` property)

#### `test.getStats()`

Returns test statistics.

**Returns:** Object with:
- `testId`: Test identifier
- `variant`: Assigned variant
- `assignedAt`: ISO timestamp of assignment
- `interactions`: Number of interactions
- `conversions`: Number of conversions
- `conversionRate`: Conversion rate percentage

#### `test.end()`

Ends the test and removes data.

#### `ABTest.getActiveTests()`

Returns array of all active tests.

#### `ABTest.clearAll()`

Clears all test data (useful for debugging).

### Best Practices

1. **Test One Thing**: Each test should focus on a single hypothesis
2. **Meaningful Sample Size**: Run tests until statistical significance
3. **Consistent Variants**: Keep variant logic simple and consistent
4. **Track Both**: Track both interactions and conversions
5. **Clean Up**: End tests after conclusion with `test.end()`

### Example Tests

#### Button Text Test
```javascript
const ctaTest = ABTest.create('cta-text', {
    variants: ['control', 'urgent', 'benefit'],
    weights: [0.33, 0.33, 0.34]
});

const texts = {
    control: 'Get Started',
    urgent: 'Start Now - Limited Time',
    benefit: 'Build Your First Tool Free'
};

document.getElementById('cta').textContent = texts[ctaTest.getVariant()];
```

#### Layout Test
```javascript
const layoutTest = ABTest.create('hero-layout', {
    variants: ['image', 'video']
});

if (layoutTest.isVariant('video')) {
    loadVideoHero();
} else {
    loadImageHero();
}
```

#### Pricing Display Test
```javascript
const pricingTest = ABTest.create('pricing-order', {
    variants: ['monthly-first', 'annual-first']
});

if (pricingTest.isVariant('annual-first')) {
    document.querySelector('.annual').style.order = 1;
    document.querySelector('.monthly').style.order = 2;
}
```

---

## Service Worker & Offline Support

### File Locations
- Service Worker: `/frontend/sw.js`
- Registration Manager: `/frontend/js/sw-register.js`

### Features
- Offline support with fallback page
- Multiple caching strategies
- Static asset pre-caching
- API response caching with freshness checking
- Automatic updates with user notification
- Cache management

### Architecture

#### Cache Strategies

1. **Cache-First** (Static Assets)
   - Try cache first
   - Fall back to network
   - Update cache in background
   - Used for: JS, CSS, images, fonts

2. **Network-First** (Dynamic Content)
   - Try network first
   - Fall back to cache if offline
   - Cache successful responses
   - Used for: API calls, HTML pages

3. **API Caching**
   - 5-minute freshness window
   - Timestamp headers for age checking
   - Automatic stale response handling

#### Cache Configuration

```javascript
// In sw.js
const CACHE_VERSION = 'prompt-engineer-v1.0.0';
const API_CACHE_MAX_AGE = 5 * 60; // 5 minutes
const MAX_RUNTIME_CACHE_SIZE = 50;
```

### Usage

#### Basic Integration

Include in your HTML pages:

```html
<!-- Service Worker Registration -->
<script src="/frontend/js/sw-register.js"></script>
```

This automatically:
- Registers the service worker
- Handles updates
- Initializes push notifications
- Sets up event listeners

#### Checking Status

```javascript
// Get service worker status
const status = window.swManager.getStatus();

console.log('Supported:', status.supported);
console.log('Registered:', status.registered);
console.log('Push Supported:', status.pushSupported);
console.log('Push Permission:', status.pushPermission);
```

#### Cache Management

```javascript
// Get cache size
const size = await window.swManager.getCacheSize();
console.log('Cache size:', size);

// Clear all caches
await window.swManager.clearCache();

// Check for updates
await window.swManager.registration.update();
```

#### Showing Notifications

```javascript
// Show a local notification
await window.swManager.showNotification('Title', {
    body: 'Notification body',
    icon: '/frontend/images/icon-192.png',
    badge: '/frontend/images/badge-72.png',
    vibrate: [200, 100, 200],
    tag: 'unique-tag',
    requireInteraction: false
});
```

### Update Flow

1. New service worker detected
2. User sees update banner
3. User clicks "Update Now"
4. `SKIP_WAITING` message sent to worker
5. Worker activates immediately
6. Page reloads automatically

### Offline Experience

When offline:
- Cached pages load normally
- Cached API responses served
- Custom offline page for uncached resources
- Offline indicator shows in UI

### Configuration

#### Adding Static Assets

Edit `STATIC_ASSETS` array in `/frontend/sw.js`:

```javascript
const STATIC_ASSETS = [
    '/frontend/index.html',
    '/frontend/js/app.js',
    '/frontend/css/styles.css',
    // Add more assets
];
```

#### Changing Cache TTL

Modify `API_CACHE_MAX_AGE` in `/frontend/sw.js`:

```javascript
const API_CACHE_MAX_AGE = 10 * 60; // 10 minutes
```

---

## Push Notifications

### Features
- Web Push API integration
- Permission management
- Push subscription handling
- VAPID key support (backend required)
- Notification display
- Action buttons support

### Setup

#### Backend Configuration (Required)

1. Generate VAPID keys:
```bash
npm install web-push
npx web-push generate-vapid-keys
```

2. Add to environment variables:
```bash
VAPID_PUBLIC_KEY=your_public_key
VAPID_PRIVATE_KEY=your_private_key
```

3. Update `sw-register.js` with public key:
```javascript
const vapidPublicKey = 'YOUR_VAPID_PUBLIC_KEY_HERE';
```

#### Frontend Integration

```javascript
// Request permission
const granted = await window.swManager.requestPermission();

if (granted) {
    console.log('Notifications enabled');
} else {
    console.log('Permission denied');
}
```

#### Sending Notifications

##### From Frontend (Local)
```javascript
await window.swManager.showNotification('New Tool Available', {
    body: 'Check out our latest AI tool',
    icon: '/frontend/images/icon-192.png',
    badge: '/frontend/images/badge-72.png',
    vibrate: [200, 100, 200],
    tag: 'new-tool',
    data: {
        url: '/tools/new-tool'
    },
    actions: [
        { action: 'view', title: 'View Tool' },
        { action: 'dismiss', title: 'Dismiss' }
    ]
});
```

##### From Backend (Push)

Example Node.js implementation:

```javascript
const webpush = require('web-push');

// Configure VAPID
webpush.setVapidDetails(
    'mailto:admin@prompt-machine.com',
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
);

// Send notification
async function sendPushNotification(subscription, payload) {
    try {
        await webpush.sendNotification(subscription, JSON.stringify(payload));
        console.log('Push sent successfully');
    } catch (error) {
        console.error('Push failed:', error);
    }
}

// Usage
const payload = {
    title: 'New Message',
    body: 'You have a new message',
    icon: '/images/icon.png',
    data: { url: '/messages' }
};

await sendPushNotification(userSubscription, payload);
```

### Notification Handling

#### Click Events

In service worker (`sw.js`), add:

```javascript
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.action === 'view') {
        // Open specific URL
        const urlToOpen = event.notification.data.url || '/';
        event.waitUntil(
            clients.openWindow(urlToOpen)
        );
    }
});
```

---

## Notification Settings UI

### File Location
`/frontend/js/notification-settings.js`

### Features
- Master notification toggle
- Category-specific preferences (5 categories)
- Quiet hours configuration
- Sound and vibrate preferences
- Browser support detection
- Test notification
- localStorage persistence

### Integration

```html
<div id="notification-settings"></div>

<script src="/frontend/js/notification-settings.js"></script>
<script>
    // Initialize
    new NotificationSettings('notification-settings');
</script>
```

### Notification Categories

1. **New Tools** (`newTools`): Notifications for new AI tools
2. **Tool Updates** (`toolUpdates`): Updates to frequently used tools
3. **Newsletter** (`newsletter`): Weekly digest of tips and insights
4. **Promotions** (`promotions`): Special offers and discounts
5. **System Updates** (`systemUpdates`): Important system announcements

### Checking Preferences

```javascript
// Get the settings instance
const settings = window.NotificationSettings;

// Get current preferences
const prefs = settings.getPreferences();

console.log('Notifications enabled:', prefs.enabled);
console.log('New tools notifications:', prefs.categories.newTools);
console.log('Quiet hours:', prefs.quiet_hours);

// Check if currently in quiet hours
const isQuiet = settings.isQuietHours();
```

### Quiet Hours

Quiet hours prevent notifications during specified times:

```javascript
{
    quiet_hours: {
        enabled: true,
        start: '22:00',  // 10 PM
        end: '08:00'     // 8 AM
    }
}
```

The system correctly handles quiet hours that span midnight.

### Preference Structure

```javascript
{
    enabled: false,
    categories: {
        newTools: true,
        toolUpdates: true,
        newsletter: true,
        promotions: false,
        systemUpdates: true
    },
    quiet_hours: {
        enabled: false,
        start: '22:00',
        end: '08:00'
    },
    sound: true,
    vibrate: true
}
```

### Backend Integration

When sending notifications from backend, check user preferences:

```javascript
// Example API endpoint
app.post('/api/notifications/send', async (req, res) => {
    const { userId, category, title, body } = req.body;

    // Get user preferences (from database)
    const prefs = await getUserNotificationPreferences(userId);

    // Check if user wants this category
    if (!prefs.enabled || !prefs.categories[category]) {
        return res.json({ skipped: true, reason: 'User preference' });
    }

    // Check quiet hours
    if (isInQuietHours(prefs.quiet_hours)) {
        return res.json({ skipped: true, reason: 'Quiet hours' });
    }

    // Send notification
    await sendPushNotification(userId, { title, body });

    res.json({ sent: true });
});
```

---

## Dashboard Enhancements

### File Location
`/frontend/js/dashboard-enhancements.js`

### Features
- Quick actions panel with 4 primary actions
- Recent activity feed with time-ago formatting
- Weekly usage bar chart
- Performance metrics widget
- Today's stats widget
- Current time display (updates every minute)
- Offline indicator
- Auto-initialization

### Integration

```html
<!-- Include the script -->
<script src="/frontend/js/dashboard-enhancements.js"></script>

<!-- Required page structure -->
<main>
    <!-- Welcome message or page title -->
    <div id="welcome">...</div>

    <!-- Stats container (enhancements inject after this) -->
    <div id="statsContainer">...</div>

    <!-- Modules grid (activity injects before this) -->
    <div id="modulesGrid">...</div>

    <!-- Admin sections (settings inject at end) -->
    <div id="adminSections">...</div>
</main>
```

The script automatically:
1. Loads user information
2. Fetches dashboard stats from API
3. Fetches recent activity
4. Injects all enhancement widgets
5. Sets up auto-refresh

### API Endpoints Required

#### Get Current User
```
GET /api/auth/me
Response: { user: { id, email, name, role, ... } }
```

#### Get Dashboard Stats
```
GET /api/dashboard/stats
Response: {
    stats: {
        totalTools: 10,
        toolsUsedToday: 3,
        totalGenerations: 45,
        successRate: 95,
        avgResponseTime: 0.5,
        timeSaved: 2.5
    }
}
```

#### Get Recent Activity
```
GET /api/dashboard/activity?limit=10
Response: {
    activity: [
        {
            type: 'tool_created',
            description: 'Created new tool: Email Writer',
            timestamp: '2025-10-23T10:30:00Z',
            link: '/tools/123'
        },
        // More activities...
    ]
}
```

### Activity Types

Supported activity types with icons:
- `tool_created`: Tool creation (plus-circle icon)
- `tool_used`: Tool usage (play-circle icon)
- `tool_deployed`: Tool deployment (rocket icon)
- `tool_shared`: Tool sharing (share-alt icon)
- `subscription_upgraded`: Subscription upgrade (arrow-up icon)
- `default`: Generic activity (circle icon)

### Manual Refresh

```javascript
// Refresh activity feed
await window.dashboardEnhancements.refreshActivity();

// Reload stats
await window.dashboardEnhancements.loadStats();
```

### Customization

#### Changing Quick Actions

Edit `injectQuickActions()` method in `/frontend/js/dashboard-enhancements.js`:

```javascript
injectQuickActions() {
    const quickActionsHTML = `
        <div class="bg-gradient-to-r from-purple-600 to-indigo-600...">
            <button onclick="navigateTo('/your-page')">
                <i class="fas fa-your-icon"></i>
                <div>Your Action</div>
            </button>
        </div>
    `;
    // ...
}
```

#### Modifying Widgets

Each widget is injected by a separate method:
- `injectQuickActions()`: Quick actions panel
- `injectRecentActivity()`: Activity feed
- `injectAnalyticsWidgets()`: Charts and stats
- `injectNotificationSettings()`: Notification link
- `injectOfflineIndicator()`: Offline banner

Override or modify these methods as needed.

---

## Integration Guide

### Complete Page Setup

Here's a complete example of integrating all features:

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Dashboard - Prompt Machine</title>

    <!-- PWA Meta Tags -->
    <meta name="theme-color" content="#7c3aed">
    <link rel="manifest" href="/manifest.json">

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
</head>
<body class="bg-gradient-to-br from-purple-50 to-indigo-100 min-h-screen">
    <main class="container mx-auto px-4 py-8">
        <!-- Welcome Message -->
        <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900">Welcome Back!</h1>
        </div>

        <!-- Stats Container -->
        <div id="statsContainer" class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <!-- Stats cards here -->
        </div>

        <!-- Modules Grid -->
        <div id="modulesGrid" class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <!-- Module cards here -->
        </div>

        <!-- Admin Sections -->
        <div id="adminSections" class="mt-8">
            <!-- Admin content here -->
        </div>
    </main>

    <!-- Load All Features -->
    <script src="/frontend-config.js"></script>
    <script src="/frontend/js/ab-testing.js"></script>
    <script src="/frontend/js/sw-register.js"></script>
    <script src="/frontend/js/notification-settings.js"></script>
    <script src="/frontend/js/dashboard-enhancements.js"></script>

    <script>
        // Page-specific A/B tests
        const headerTest = ABTest.create('header-design', {
            variants: ['minimal', 'detailed']
        });

        if (headerTest.isVariant('detailed')) {
            // Apply detailed header variant
        }

        // Track page view
        if (window.trackEvent) {
            trackEvent('page_view', { page: 'dashboard' });
        }
    </script>
</body>
</html>
```

### PWA Manifest

Create `/frontend/manifest.json`:

```json
{
    "name": "Prompt Machine",
    "short_name": "Prompt Machine",
    "description": "AI-Powered Tool Creation Platform",
    "start_url": "/",
    "display": "standalone",
    "background_color": "#ffffff",
    "theme_color": "#7c3aed",
    "icons": [
        {
            "src": "/frontend/images/icon-192.png",
            "sizes": "192x192",
            "type": "image/png"
        },
        {
            "src": "/frontend/images/icon-512.png",
            "sizes": "512x512",
            "type": "image/png"
        }
    ]
}
```

### Required Images

Create the following icon files:
- `/frontend/images/icon-192.png` (192x192px)
- `/frontend/images/icon-512.png` (512x512px)
- `/frontend/images/badge-72.png` (72x72px, for notifications)

---

## Testing

### Test Page

Access the comprehensive test page:
```
/frontend/feature-test.html
```

This page includes:
- Service worker status monitoring
- Push notification testing
- A/B test demonstrations
- Cache management tools
- Real-time test logging

### Manual Testing Checklist

#### A/B Testing
- [ ] Variants assigned consistently
- [ ] Weights properly distributed
- [ ] Interactions tracked correctly
- [ ] Conversions recorded
- [ ] localStorage persists data
- [ ] Tests can be reset

#### Service Worker
- [ ] Service worker registers successfully
- [ ] Static assets cached on install
- [ ] Offline page displays when offline
- [ ] Cache-first strategy works for assets
- [ ] Network-first works for API calls
- [ ] Update notification appears
- [ ] Cache can be cleared

#### Push Notifications
- [ ] Permission request works
- [ ] Permission state detected correctly
- [ ] Local notifications display
- [ ] Notification actions work
- [ ] Click events handled correctly

#### Notification Settings
- [ ] UI renders correctly
- [ ] Preferences save to localStorage
- [ ] Category toggles work
- [ ] Quiet hours calculated correctly
- [ ] Test notification sends
- [ ] Browser support detected

#### Dashboard Enhancements
- [ ] Quick actions render
- [ ] Current time updates
- [ ] Recent activity loads
- [ ] Activity feed refreshes
- [ ] Charts display correctly
- [ ] Stats widgets show data
- [ ] Offline indicator appears when offline

### Automated Testing

Example test structure:

```javascript
// test/ab-testing.test.js
describe('A/B Testing Framework', () => {
    test('should assign variant consistently', () => {
        const test = ABTest.create('test-1', {
            variants: ['a', 'b']
        });

        const variant1 = test.getVariant();
        const variant2 = test.getVariant();

        expect(variant1).toBe(variant2);
    });

    test('should track conversions', () => {
        const test = ABTest.create('test-2', {
            variants: ['a', 'b']
        });

        test.trackConversion('test_event');
        const stats = test.getStats();

        expect(stats.conversions).toBe(1);
    });
});
```

### Performance Testing

Monitor these metrics:
- Service worker install time
- Cache lookup speed
- Offline page load time
- Notification delivery time
- localStorage operations

---

## Troubleshooting

### Service Worker Issues

#### Service Worker Not Registering

**Problem**: Service worker fails to register

**Solutions**:
1. Check browser support:
   ```javascript
   if ('serviceWorker' in navigator) {
       // Supported
   }
   ```

2. Verify HTTPS (required in production):
   - Service workers require HTTPS
   - Exception: localhost for development

3. Check scope:
   ```javascript
   navigator.serviceWorker.register('/frontend/sw.js', {
       scope: '/'  // Must match your app structure
   });
   ```

4. Check browser console for errors

#### Cached Content Not Updating

**Problem**: Old content served from cache

**Solutions**:
1. Increment cache version:
   ```javascript
   const CACHE_VERSION = 'prompt-engineer-v1.0.1';  // Update version
   ```

2. Clear cache manually:
   ```javascript
   await window.swManager.clearCache();
   ```

3. Hard refresh page (Ctrl+Shift+R)

4. Check DevTools → Application → Cache Storage

#### Offline Page Not Showing

**Problem**: Generic browser error instead of custom offline page

**Solutions**:
1. Verify offline page is cached:
   - Check `STATIC_ASSETS` includes necessary files

2. Test network-first strategy is working:
   - Check `isAPIRequest()` function logic

3. Simulate offline in DevTools:
   - Network tab → Offline checkbox

### Push Notification Issues

#### Permission Request Not Working

**Problem**: Permission dialog doesn't appear

**Solutions**:
1. Check HTTPS requirement (localhost exempt)

2. Verify push support:
   ```javascript
   if ('PushManager' in window) {
       // Push supported
   }
   ```

3. Check if already granted/denied:
   ```javascript
   console.log(Notification.permission);
   // 'default', 'granted', or 'denied'
   ```

4. Reset permissions in browser settings

#### Notifications Not Displaying

**Problem**: No notifications appear after permission granted

**Solutions**:
1. Check notification permission:
   ```javascript
   if (Notification.permission !== 'granted') {
       await Notification.requestPermission();
   }
   ```

2. Verify service worker is active:
   ```javascript
   const status = window.swManager.getStatus();
   console.log('Registered:', status.registered);
   ```

3. Check system notification settings (OS level)

4. Test with local notification first:
   ```javascript
   await window.swManager.showNotification('Test', {
       body: 'Testing...'
   });
   ```

#### VAPID Key Issues

**Problem**: Push subscription fails with VAPID error

**Solutions**:
1. Generate proper VAPID keys:
   ```bash
   npx web-push generate-vapid-keys
   ```

2. Update public key in `sw-register.js`:
   ```javascript
   const vapidPublicKey = 'YOUR_PUBLIC_KEY_HERE';
   ```

3. Configure backend with private key

4. Verify key format (base64url encoded)

### A/B Testing Issues

#### Variants Not Consistent

**Problem**: User gets different variants on refresh

**Solutions**:
1. Check `persistent` option is true:
   ```javascript
   ABTest.create('test', {
       variants: ['a', 'b'],
       persistent: true  // Enable persistence
   });
   ```

2. Verify localStorage is enabled:
   ```javascript
   try {
       localStorage.setItem('test', '1');
       localStorage.removeItem('test');
   } catch (e) {
       console.error('localStorage not available');
   }
   ```

3. Check for localStorage quota exceeded

#### Weights Not Respected

**Problem**: Variant distribution doesn't match weights

**Solutions**:
1. Verify weights sum to 1.0:
   ```javascript
   const weights = [0.33, 0.33, 0.34];
   const sum = weights.reduce((a, b) => a + b);
   console.log(sum);  // Should be 1.0
   ```

2. Check weight array length matches variants:
   ```javascript
   variants.length === weights.length
   ```

3. Increase sample size (need more users for accurate distribution)

### Dashboard Enhancement Issues

#### Widgets Not Appearing

**Problem**: Dashboard enhancements don't show

**Solutions**:
1. Verify required DOM elements exist:
   ```javascript
   document.getElementById('statsContainer');
   document.getElementById('modulesGrid');
   ```

2. Check script loading order:
   ```html
   <!-- Load after DOM elements -->
   <script src="/frontend/js/dashboard-enhancements.js"></script>
   ```

3. Check browser console for errors

4. Verify API endpoints are accessible

#### API Calls Failing

**Problem**: Stats or activity not loading

**Solutions**:
1. Check API endpoints are implemented:
   - `GET /api/auth/me`
   - `GET /api/dashboard/stats`
   - `GET /api/dashboard/activity`

2. Verify authentication:
   ```javascript
   // All API calls include credentials
   fetch(url, {
       credentials: 'include'
   });
   ```

3. Check CORS configuration

4. Examine network tab in DevTools

### General Debugging

#### Enable Verbose Logging

Add to your pages:

```javascript
// Enable debug logging
window.DEBUG = true;

// Override console.log to also display in UI
const originalLog = console.log;
console.log = function(...args) {
    originalLog.apply(console, args);
    if (window.DEBUG) {
        displayInUI(args);  // Custom function to show logs
    }
};
```

#### Browser DevTools

1. **Application Tab**:
   - Check service worker status
   - View cache storage
   - Inspect localStorage
   - Check manifest

2. **Network Tab**:
   - Monitor API calls
   - Check cache hits/misses
   - Simulate offline mode
   - View service worker requests

3. **Console Tab**:
   - View error messages
   - Check for warnings
   - Test code snippets

4. **Sources Tab**:
   - Debug service worker
   - Set breakpoints
   - Inspect variables

---

## Support

For additional help:
- Test page: `/frontend/feature-test.html`
- Project repository: [Link to repo]
- Documentation: This file

## Version History

- **v1.0.0** (2025-10-23): Initial release
  - A/B testing framework
  - Service worker with offline support
  - Push notifications infrastructure
  - Notification settings UI
  - Dashboard enhancements
