# Prompt Machine Freemium SDK

A lightweight JavaScript SDK for integrating freemium features into your deployed tools.

## Features

- ✅ **Usage Limit Tracking** - Automatic tracking with atomic operations
- ✅ **Feature Gating** - Show/hide content based on user tier
- ✅ **Upgrade Prompts** - Beautiful modal prompts when limits are reached
- ✅ **Usage Badges** - Display remaining usage to users
- ✅ **Conversion Tracking** - Track upgrade funnel automatically
- ✅ **Zero Dependencies** - Pure vanilla JavaScript
- ✅ **Race Condition Safe** - Uses atomic check-and-track endpoint

## Installation

### CDN (Recommended)

```html
<script src="https://api.prompt-machine.com/sdk/freemium-sdk.js"></script>
```

### NPM (Coming Soon)

```bash
npm install @prompt-machine/freemium-sdk
```

## Quick Start

```html
<!DOCTYPE html>
<html>
<head>
    <title>My Tool</title>
</head>
<body>
    <button onclick="useFeature()">Generate Content</button>
    <div id="usage-display"></div>

    <!-- Load SDK -->
    <script src="https://api.prompt-machine.com/sdk/freemium-sdk.js"></script>

    <script>
        // Initialize SDK
        const freemium = new PromptMachineFreemium({
            toolId: 'your-tool-uuid-here',
            apiUrl: 'https://api.prompt-machine.com'
        });

        // Use feature function
        async function useFeature() {
            // Atomic check + track (prevents race conditions)
            const result = await freemium.useFeature('daily_uses', 1);

            if (result.allowed) {
                // User can use the feature
                console.log('Remaining uses:', result.remaining);
                // ... do your feature logic here
            } else {
                // Limit exceeded - SDK automatically shows upgrade prompt!
                console.log('Limit exceeded');
            }
        }

        // Show usage badge
        freemium.showUsageBadge('daily_uses', 'usage-display');
    </script>
</body>
</html>
```

## API Reference

### Constructor

```javascript
const freemium = new PromptMachineFreemium(config);
```

**Config Options:**

| Option | Type | Required | Default | Description |
|--------|------|----------|---------|-------------|
| `toolId` | string | ✅ Yes | - | Your tool's UUID |
| `apiUrl` | string | ❌ No | `https://api.prompt-machine.com` | API base URL |
| `debug` | boolean | ❌ No | `false` | Enable debug logging |

### Methods

#### `useFeature(limitKey, requestedAmount)`

**Recommended method** - Atomically checks limit and tracks usage in one operation.

```javascript
const result = await freemium.useFeature('daily_uses', 1);

if (result.allowed) {
    // ✅ User can proceed
    console.log('Current usage:', result.current_usage);
    console.log('Remaining:', result.remaining);
} else {
    // ❌ Limit exceeded - upgrade prompt shown automatically
    console.log('Limit exceeded:', result.message);
}
```

**Parameters:**
- `limitKey` (string) - The limit to check (e.g., 'daily_uses', 'monthly_tokens')
- `requestedAmount` (number) - Amount to consume (default: 1)

**Returns:** Promise<Result>
- `allowed` (boolean) - Whether user can proceed
- `tracked` (boolean) - Whether usage was tracked
- `current_usage` (number) - Current usage count
- `limit` (number) - User's limit
- `remaining` (number) - Remaining usage
- `reason` (string) - 'within_limit', 'within_grace', or 'limit_exceeded'

---

#### `checkFeature(featureKey)`

Check if user has access to a feature.

```javascript
const result = await freemium.checkFeature('advanced_mode');

if (result.allowed) {
    // Show advanced features
    enableAdvancedMode();
}
```

**Returns:** Promise<Result>
- `allowed` (boolean)
- `value` (any) - Feature configuration value
- `tier` (string) - User's current tier

---

#### `checkLimit(limitKey, requestedAmount)`

Check if user would exceed limit (without tracking).

```javascript
const result = await freemium.checkLimit('daily_uses', 1);

if (result.allowed) {
    // User has quota remaining
}
```

---

#### `trackUsage(limitKey, usageValue)`

Manually track usage (use `useFeature` instead for atomic operation).

```javascript
await freemium.trackUsage('daily_uses', 1);
```

---

#### `showUsageBadge(limitKey, containerId)`

Display a usage badge on the page.

```javascript
freemium.showUsageBadge('daily_uses', 'badge-container');
```

Creates a badge showing current usage and limit:
```
┌─────────────┐
│ daily_uses  │
│ ████░░░░░░  │
│  4 / 10     │
└─────────────┘
```

---

#### `gateFeature(featureKey, elementId, options)`

Show/hide content based on feature access.

```javascript
await freemium.gateFeature('premium_feature', 'premium-content', {
    showUpgradeButton: true,
    upgradeButtonText: 'Unlock Premium',
    displayWhenAllowed: 'block'
});
```

**Options:**
- `showUpgradeButton` (boolean) - Show unlock button when locked
- `upgradeButtonText` (string) - Button text
- `displayWhenAllowed` (string) - CSS display value when allowed

---

#### `showUpgradePrompt(limitKey, limitInfo)`

Manually show upgrade modal.

```javascript
freemium.showUpgradePrompt('daily_uses', {
    current_usage: 10,
    limit: 10
});
```

---

#### `trackConversion(eventType, triggerLimitKey)`

Track conversion funnel events.

```javascript
// Track that user clicked upgrade button
await freemium.trackConversion('upgrade_clicked', 'daily_uses');
```

**Event Types:**
- `limit_reached` - User hit their limit
- `upgrade_prompt_shown` - Modal was displayed
- `upgrade_clicked` - User clicked upgrade button
- `upgraded` - User completed upgrade

---

#### `getUsageStats(limitKey)`

Get current usage statistics.

```javascript
const stats = freemium.getUsageStats('daily_uses');

console.log(stats);
// {
//   current: 4,
//   limit: 10,
//   remaining: 6,
//   percentage: 40,
//   unlimited: false
// }
```

---

#### `loadConfig()`

Reload tool configuration from server.

```javascript
await freemium.loadConfig();
```

Automatically called on initialization. Call manually to refresh.

---

## Examples

### Example 1: Simple Usage Tracking

```html
<button id="generate-btn">Generate</button>

<script>
const freemium = new PromptMachineFreemium({
    toolId: 'your-tool-id'
});

document.getElementById('generate-btn').addEventListener('click', async () => {
    const result = await freemium.useFeature('daily_uses', 1);

    if (result.allowed) {
        // Proceed with generation
        generateContent();
    }
    // Upgrade prompt shown automatically if limit exceeded
});
</script>
```

### Example 2: Premium Features

```html
<div id="basic-features">
    <!-- Always visible -->
</div>

<div id="premium-features">
    <!-- Only for premium users -->
    <h2>Advanced Analytics</h2>
    <p>Unlock detailed insights!</p>
</div>

<script>
const freemium = new PromptMachineFreemium({
    toolId: 'your-tool-id'
});

// Gate premium content
freemium.gateFeature('advanced_analytics', 'premium-features', {
    showUpgradeButton: true,
    upgradeButtonText: '⭐ Upgrade to Pro'
});
</script>
```

### Example 3: Usage Progress Bar

```html
<div class="usage-meter">
    <div id="progress-container"></div>
</div>

<script>
const freemium = new PromptMachineFreemium({
    toolId: 'your-tool-id'
});

// Show usage badge
freemium.showUsageBadge('daily_uses', 'progress-container');

// Update every 30 seconds
setInterval(async () => {
    await freemium.loadConfig();
    document.getElementById('progress-container').innerHTML = '';
    freemium.showUsageBadge('daily_uses', 'progress-container');
}, 30000);
</script>
```

### Example 4: Token-Based Limits

```javascript
// For AI tools that use tokens instead of simple counts
const result = await freemium.useFeature('monthly_tokens', estimatedTokens);

if (result.allowed) {
    // User has enough tokens
    const response = await callAI(prompt);

    // Track actual tokens used
    const actualTokens = response.usage.total_tokens;
    await freemium.trackUsage('monthly_tokens', actualTokens);
}
```

## Styling

The SDK injects minimal styles for modals and badges. You can override with CSS:

```css
/* Customize upgrade modal */
.pm-freemium-dialog {
    border-radius: 20px;
    max-width: 600px;
}

.pm-freemium-btn-primary {
    background: your-brand-color;
}

/* Customize usage badge */
.pm-usage-badge {
    background: #f9f9f9;
    border: 2px solid your-brand-color;
}
```

## Best Practices

### ✅ DO:

- Use `useFeature()` for atomic operations (prevents race conditions)
- Show usage stats to users so they know their limits
- Customize upgrade messages to your tool's branding
- Track conversions to optimize your upgrade funnel
- Refresh config periodically to keep stats fresh

### ❌ DON'T:

- Use separate `checkLimit()` + `trackUsage()` calls (race condition prone)
- Trust frontend validation only (users can bypass)
- Forget to track usage after allowing feature use
- Hide usage limits from users (transparency builds trust)

## Browser Support

- ✅ Chrome 60+
- ✅ Firefox 55+
- ✅ Safari 12+
- ✅ Edge 79+

Requires: `fetch`, `Promise`, `crypto.getRandomValues`, `localStorage`

## Security

- All limits enforced server-side
- Session IDs cryptographically generated
- CSRF protection on all endpoints
- Rate limiting prevents abuse
- Fail-closed security model

## Troubleshooting

### Issue: "Session ID not set"

**Solution:** Ensure localStorage is enabled in browser.

```javascript
// Check if localStorage works
try {
    localStorage.setItem('test', 'test');
    localStorage.removeItem('test');
} catch (e) {
    console.error('localStorage not available');
}
```

### Issue: "CORS errors"

**Solution:** Ensure your tool is deployed from allowed origin.

### Issue: "Limits not updating"

**Solution:** Call `loadConfig()` to refresh:

```javascript
await freemium.loadConfig();
```

## License

MIT License - See LICENSE file

## Support

- 📧 Email: support@prompt-machine.com
- 📚 Docs: https://docs.prompt-machine.com
- 🐛 Issues: https://github.com/prompt-machine/sdk/issues

---

**Made with 💜 by Prompt Machine**
