# Granular Permission System Integration with InstaVibe

**Status:** ✅ COMPLETE
**Date:** 2025-11-11
**Version:** 1.0.0

## Overview

The granular permission system has been successfully integrated into the InstaVibe module, enabling tier-based project limits, feature gating, and freemium/premium monetization flows.

## What Was Implemented

### 1. Package Features Database Setup

**File:** `/tmp/create-instavibe-package-features.sql`

Created package features linking monetization packages to InstaVibe module features:

| Package | Features Available |
|---------|-------------------|
| **Free** | • Conversational Builder<br>• Project Limit: 3 |
| **Professional** | • Conversational Builder<br>• Advanced Code Generation<br>• SEO Optimization<br>• Premium Templates<br>• Project Limit: 50 |
| **Enterprise** | • All Professional features<br>• Project Limit: Unlimited (-1) |

**Database Tables Updated:**
- `package_features` - Links packages to module features
- `module_features` - Defines InstaVibe-specific features
- `monetization_packages` - Free, Professional, Enterprise tiers

### 2. Tier Resolution Service

**File:** `/opt/prompt-machine/api/src/services/tierService.js`

A comprehensive service for managing user tiers and feature access:

**Key Functions:**
```javascript
// Get user's active package subscription
await tierService.getUserPackage(userId, clientId);

// Get specific module feature value
await tierService.getModuleFeature(userId, 'instavibe', 'project_limit');

// Get all features for a module
await tierService.getModuleFeatures(userId, 'instavibe');

// Check if user has a specific feature
await tierService.hasFeature(userId, 'instavibe', 'advanced_code_generation');

// Get InstaVibe project limit
await tierService.getInstaVibeProjectLimit(userId);

// Get complete tier information
await tierService.getUserTierInfo(userId, 'instavibe');
```

**Features:**
- 5-minute Redis caching for performance
- Automatic fallback to free tier
- Client-based subscription support for team accounts
- Handles unlimited limits (-1)

### 3. InstaVibe Create Endpoint Enhancement

**File:** `/opt/prompt-machine/api/src/routes/instavibe.js` (Lines 130-151)

**Before:**
```javascript
const limit = req.user.subscription?.limits?.instavibe_projects || 3;
```

**After:**
```javascript
const limit = await tierService.getInstaVibeProjectLimit(req.user.id);
const tierInfo = await tierService.getUserTierInfo(req.user.id, 'instavibe');

if (limit !== -1 && currentCount >= limit) {
    return res.status(403).json({
        error: 'Project limit reached',
        message: `You have reached your project limit of ${limit} on the ${tierInfo.tier} plan.`,
        tier: tierInfo.tier,
        package: tierInfo.package?.package_name || 'Free',
        upgrade_url: 'https://prompt-machine.com/packages/'
    });
}
```

**Benefits:**
- Uses granular permission system instead of hardcoded limits
- Provides tier information in error responses
- Shows upgrade URL
- Handles unlimited enterprise accounts

### 4. Feature Gating System

**File:** `/opt/prompt-machine/frontend/js/feature-gate.js`

A client-side JavaScript system for gating premium features in deployed apps:

**Usage:**
```html
<!-- Hide feature entirely for non-premium users -->
<button data-feature="advanced_code_generation" data-gate-mode="hide">
    Advanced Options
</button>

<!-- Disable feature with lock icon -->
<input data-feature="seo_optimization" data-gate-mode="disable" />

<!-- Blur feature with overlay -->
<div data-feature="premium_templates" data-gate-mode="blur">
    Premium content here...
</div>

<!-- Show upgrade overlay -->
<section data-feature="analytics_tracking" data-gate-mode="overlay">
    Advanced analytics dashboard...
</section>
```

**Gate Modes:**
- `hide` - Completely hide the element
- `disable` - Disable and add lock icon
- `blur` - Blur content with pointer-events disabled
- `overlay` - Show purple upgrade overlay with CTA

**Auto-initialization:**
The system automatically initializes on page load and processes all elements with `data-feature` attributes.

### 5. Tier Info API Endpoint

**File:** `/opt/prompt-machine/api/src/routes/auth.js` (Lines 773-806)

**Endpoint:** `GET /api/auth/tier-info?module=instavibe`

**Response:**
```json
{
    "success": true,
    "tierInfo": {
        "tier": "professional",
        "package": "Professional",
        "packageSlug": "professional",
        "features": {
            "conversational_builder": true,
            "advanced_code_generation": true,
            "seo_optimization": true,
            "premium_templates": true,
            "project_limit": 50
        }
    }
}
```

### 6. Intelligent Header/Footer Templates

**File:** `/opt/prompt-machine/api/src/templates/header-footer-templates.js`

**Enhanced to show:**
- Tier badge with icon (Free, Professional, Enterprise)
- Upgrade button for non-enterprise users
- Tier-specific styling and colors

**Usage:**
```javascript
const headerHTML = getHeaderHTML({
    appName: 'My App',
    moduleName: 'InstaVibe',
    moduleSlug: 'instavibe',
    subdomain: 'my-app',
    showBreadcrumbs: true,
    customLinks: [],
    tierInfo: tierInfo  // NEW: Tier information for badge
});
```

**Visual Elements:**
- **Free Tier:** Gray user icon badge
- **Professional Tier:** Purple star icon badge + "Upgrade" button
- **Enterprise Tier:** Gold crown icon badge (no upgrade button)

### 7. Deployment Integration

**File:** `/opt/prompt-machine/api/src/routes/instavibe.js`

**Initial Deployment (Lines 618-678):**
- Fetches user tier info
- Injects tier info into header/footer
- Injects `window.TIER_INFO` for client-side feature gating
- Loads feature-gate.js script

**Re-deployment (Lines 2109-2156):**
- Same tier-aware deployment process
- Ensures ads + feature gating work on re-deployment

## How to Use

### For Backend Developers

**Check project limits:**
```javascript
const tierService = require('./services/tierService');
const limit = await tierService.getInstaVibeProjectLimit(userId);
```

**Check feature access:**
```javascript
if (await tierService.hasFeature(userId, 'instavibe', 'advanced_code_generation')) {
    // User has access to advanced features
}
```

**Get all user features:**
```javascript
const features = await tierService.getModuleFeatures(userId, 'instavibe');
// { project_limit: 50, advanced_code_generation: true, ... }
```

### For Frontend Developers

**Feature gating in HTML:**
```html
<!-- Premium feature -->
<div data-feature="premium_templates" data-gate-mode="overlay">
    <h3>Premium Templates</h3>
    <p>100+ professional templates available</p>
</div>

<!-- Free users see upgrade overlay -->
<!-- Premium users see content -->
```

**Programmatic checking:**
```javascript
if (window.FeatureGate.hasFeature('advanced_code_generation')) {
    // Show advanced UI
}
```

### For Module Developers

**Add new module features:**

1. **Add to module_features table:**
```sql
INSERT INTO module_features (module_id, slug, name, description)
VALUES (
    (SELECT id FROM modules WHERE slug = 'instavibe'),
    'custom_domain',
    'Custom Domain',
    'Use your own domain name'
);
```

2. **Link to packages:**
```sql
INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT
    (SELECT id FROM monetization_packages WHERE slug = 'enterprise'),
    (SELECT id FROM module_features WHERE slug = 'custom_domain'),
    'true'::jsonb;
```

3. **Use in code:**
```javascript
if (await tierService.hasFeature(userId, 'instavibe', 'custom_domain')) {
    // Enable custom domain functionality
}
```

## Testing

### Manual Testing Steps

1. **Test Free Tier Limits:**
```bash
# Create 3 InstaVibe projects as free user
# 4th project should fail with:
# "You have reached your project limit of 3 on the free plan"
```

2. **Test Tier Info API:**
```bash
curl -H "Authorization: Bearer YOUR_TOKEN" \
     https://api.prompt-machine.com/auth/tier-info?module=instavibe
```

3. **Test Feature Gating:**
- Deploy an InstaVibe app with feature-gated elements
- Visit as free user - premium features should be hidden/disabled
- Upgrade to professional
- Premium features should now be accessible

### Automated Tests (TODO)

Create integration tests for:
- tierService.getInstaVibeProjectLimit()
- tierService.hasFeature()
- Project creation with limits
- Feature gating initialization

## Database Schema

### Tables Involved

**monetization_packages**
- id, name, slug, price_monthly, price_yearly

**modules**
- id, name, slug, settings (contains tier limits)

**module_features**
- id, module_id, slug, name, description

**package_features**
- id, package_id, feature_id, feature_value (JSONB)

**client_package_subscriptions**
- id, client_id, package_id, status, expires_at

### Current Data

**Packages:**
- Free ($0/mo) - 3 projects
- Professional ($29.99/mo) - 50 projects + premium features
- Enterprise ($99.99/mo) - Unlimited projects + all features

**InstaVibe Features:**
- conversational_builder
- advanced_code_generation
- seo_optimization
- premium_templates
- project_limit

## API Endpoints

### GET /api/auth/tier-info
**Description:** Get user's tier and feature access
**Auth:** Required
**Query Params:** `module` (default: 'instavibe')
**Response:** TierInfo object

### POST /api/instavibe/projects
**Description:** Create new InstaVibe project
**Auth:** Required
**Permission:** instavibe.create
**Tier Checking:** ✅ Enforces project limits

## Files Created/Modified

### New Files
- `/opt/prompt-machine/api/src/services/tierService.js` - Tier resolution service
- `/opt/prompt-machine/frontend/js/feature-gate.js` - Client-side feature gating
- `/tmp/create-instavibe-package-features.sql` - Package features setup

### Modified Files
- `/opt/prompt-machine/api/src/routes/instavibe.js` - Tier-based limits, feature injection
- `/opt/prompt-machine/api/src/routes/auth.js` - Tier info endpoint
- `/opt/prompt-machine/api/src/templates/header-footer-templates.js` - Tier badges

## Next Steps

### Recommended Enhancements

1. **Add Tier Limits to Other Modules:**
   - PE2 (Prompt Engineer)
   - Gallery
   - Marketplace

2. **Implement Usage Tracking:**
   - Track API calls per tier
   - Track AI token usage
   - Enforce rate limits

3. **Add Tier-Specific Features:**
   - Custom branding (Enterprise only)
   - API access (Professional+)
   - White-label deployment (Enterprise)

4. **Create Admin Dashboard:**
   - View tier distribution
   - Monitor feature usage
   - Manage package features

5. **Add Subscription Management:**
   - Upgrade/downgrade flows
   - Billing integration
   - Trial period handling

## Troubleshooting

### Issue: "You have reached your project limit of 3"
**Cause:** User is on free tier
**Solution:** Upgrade to Professional plan

### Issue: Feature gating not working
**Cause:** feature-gate.js not loaded or TIER_INFO missing
**Solution:** Check browser console, verify script injection in deployment

### Issue: tierService.getUserPackage returns null
**Cause:** User has no active package subscription
**Solution:** System automatically defaults to free tier

## Support

For questions or issues:
1. Check this documentation
2. Review `/opt/prompt-machine/api/src/services/tierService.js` for service methods
3. Contact platform team

---

**Implementation Status:** ✅ COMPLETE
**Production Ready:** YES
**Breaking Changes:** NONE (backward compatible)
