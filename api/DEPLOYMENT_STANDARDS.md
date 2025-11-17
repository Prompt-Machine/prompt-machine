# Prompt Machine Deployment Standards

**Version:** 1.0.0
**Date:** 2025-11-11
**Status:** ✅ ACTIVE

## Overview

This document defines the standardized approach for deploying applications across ALL Prompt Machine modules (InstaVibe, PE2, Gallery, Marketplace, etc.). The standardization ensures consistent user experience, proper branding, advertising integration, and feature gating across the platform.

## Core Principles

1. **Consistency** - All deployed apps have the same header, footer, and branding
2. **Modularity** - Each module can customize while maintaining standards
3. **Tier-Awareness** - All apps display user's tier and feature access
4. **Ad-Ready** - Standardized advertising integration across all modules
5. **Feature-Gated** - Premium features automatically locked for free users

## Standardized Components

### 1. Intelligent Header

**Location:** Top of every deployed app
**Features:**
- Prompt Machine branding with logo
- Module name and icon
- App name
- Navigation breadcrumbs (Home > Module > App)
- Tier badge (Free/Professional/Enterprise)
- Upgrade button (for non-enterprise users)
- Links to Home, Module, Marketplace

**Visual Example:**
```
┌─────────────────────────────────────────────────────────────┐
│ [PM Logo] Prompt Machine v4.0  │  ⚡ My App              │
│                                Built with InstaVibe         │
│                                                              │
│ Home  •  InstaVibe  •  Marketplace    [★ Professional] [⬆ Upgrade] │
│                                                              │
│ Home > InstaVibe > My App                                   │
└─────────────────────────────────────────────────────────────┘
```

### 2. Intelligent Footer

**Location:** Bottom of every deployed app
**Features:**
- Optional analytics display (views, runs, shares)
- Legal links (Privacy, Terms, Cookies, Contact, etc.)
- Copyright notice
- "Powered by Prompt Machine" branding
- "Create your own [Module] app" CTA

### 3. Advertising Integration

**Providers Supported:**
- Demo (purple gradient placeholders)
- Google AdSense
- Custom (extensible)

**Ad Placements:**
- Header banner (728x90)
- Footer banner (728x90)
- Sidebar (300x250)
- Inline content

### 4. Feature Gating System

**Client-Side JavaScript** that automatically:
- Hides premium features for free users
- Shows upgrade overlays
- Provides smooth upgrade path

**Gate Modes:**
- `hide` - Completely hide the element
- `disable` - Disable with lock icon
- `blur` - Blur content
- `overlay` - Show purple upgrade CTA

### 5. Tier Information

**Injected as `window.TIER_INFO`:**
```javascript
{
    tier: "professional",
    package: "Professional",
    packageSlug: "professional",
    features: {
        conversational_builder: true,
        advanced_code_generation: true,
        project_limit: 50,
        // ...
    }
}
```

## DeploymentInjector Service

### Location
`/opt/prompt-machine/api/src/services/deploymentInjector.js`

### Usage

#### Simple Injection (Recommended)
```javascript
const DeploymentInjector = require('../services/deploymentInjector');

const finalHTML = await DeploymentInjector.quickInject(html, {
    appName: 'My App',
    moduleName: 'InstaVibe',
    moduleSlug: 'instavibe',
    subdomain: 'my-app',
    userId: req.user.id,
    advertisingConfig: { enabled: true, provider: 'demo' }
});
```

#### Advanced Injection (Full Control)
```javascript
const finalHTML = await DeploymentInjector.injectAll({
    html: originalHTML,
    appName: 'Business Idea Evaluator',
    moduleName: 'Prompt Engineer',
    moduleSlug: 'pe2',
    subdomain: 'idea-evaluator',
    userId: req.user.id,
    advertisingConfig: {
        enabled: true,
        provider: 'google-adsense',
        publisher_id: 'ca-pub-1234567890',
        placements: {
            header: true,
            footer: true,
            sidebar: false
        }
    },
    customLinks: [
        {
            label: 'Documentation',
            url: 'https://prompt-machine.com/docs/pe2/',
            icon: 'fas fa-book',
            external: true
        }
    ],
    additionalFooterLinks: [
        {
            label: 'API Docs',
            url: 'https://prompt-machine.com/api-docs/',
            external: true
        }
    ],
    analytics: {
        views: 15420,
        runs: 3280,
        shares: 892
    },
    options: {
        injectHeader: true,
        injectFooter: true,
        injectAds: true,
        injectTierInfo: true,
        injectFeatureGate: true,
        injectCookieConsent: true,
        showBreadcrumbs: true,
        showAnalytics: true
    }
});
```

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `html` | string | **required** | Original HTML to inject into |
| `appName` | string | **required** | Name of the deployed app |
| `moduleName` | string | **required** | Module name (InstaVibe, PE2, etc.) |
| `moduleSlug` | string | **required** | Module URL slug |
| `subdomain` | string | **required** | Deployment subdomain |
| `userId` | string | **required** | User ID for tier info |
| `advertisingConfig` | object | `null` | Ad configuration |
| `customLinks` | array | `[]` | Additional header nav links |
| `additionalFooterLinks` | array | `[]` | Extra footer links |
| `analytics` | object | `{}` | Analytics stats to display |
| `options` | object | module defaults | Injection options |

### Injection Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `injectHeader` | boolean | `true` | Inject intelligent header |
| `injectFooter` | boolean | `true` | Inject intelligent footer |
| `injectAds` | boolean | `false` | Inject ad scripts and config |
| `injectTierInfo` | boolean | `true` | Inject tier information |
| `injectFeatureGate` | boolean | `true` | Inject feature gating system |
| `injectCookieConsent` | boolean | `false` | Inject cookie consent |
| `showBreadcrumbs` | boolean | `true` | Show breadcrumb navigation |
| `showAnalytics` | boolean | `false` | Show analytics in footer |

## Module-Specific Defaults

The DeploymentInjector automatically applies module-specific defaults:

### InstaVibe
```javascript
{
    injectHeader: true,
    injectFooter: true,
    injectAds: true,          // User-configured ads
    injectTierInfo: true,
    injectFeatureGate: true,
    injectCookieConsent: true,
    showBreadcrumbs: true,
    showAnalytics: false
}
```

### PE2 (Prompt Engineer)
```javascript
{
    injectHeader: true,
    injectFooter: true,
    injectAds: true,
    injectTierInfo: true,
    injectFeatureGate: true,
    injectCookieConsent: true,
    showBreadcrumbs: true,
    showAnalytics: true       // Show project stats
}
```

### Gallery
```javascript
{
    injectHeader: true,
    injectFooter: true,
    injectAds: false,         // No ads in galleries
    injectTierInfo: true,
    injectFeatureGate: true,
    injectCookieConsent: false,
    showBreadcrumbs: true,
    showAnalytics: true       // Show view counts
}
```

### Marketplace
```javascript
{
    injectHeader: true,
    injectFooter: true,
    injectAds: false,
    injectTierInfo: true,
    injectFeatureGate: true,
    injectCookieConsent: false,
    showBreadcrumbs: false,   // Marketplace has own nav
    showAnalytics: false
}
```

## Migration Guide

### Step 1: Add DeploymentInjector Import

**Before:**
```javascript
const { getHeaderHTML, getFooterHTML } = require('../templates/header-footer-templates');
```

**After:**
```javascript
const DeploymentInjector = require('../services/deploymentInjector');
```

### Step 2: Replace Manual Injection

**Before (Manual):**
```javascript
const tierInfo = await tierService.getUserTierInfo(req.user.id, 'instavibe');

const headerHTML = getHeaderHTML({
    appName: project.name,
    moduleName: 'InstaVibe',
    moduleSlug: 'instavibe',
    subdomain: req.body.subdomain,
    showBreadcrumbs: true,
    customLinks: [],
    tierInfo: tierInfo
});

const footerHTML = getFooterHTML({
    appName: project.name,
    moduleName: 'InstaVibe',
    subdomain: req.body.subdomain,
    showAnalytics: false,
    analytics: {},
    additionalLinks: []
});

finalHTML = finalHTML.replace(/<body([^>]*)>/, `<body$1>${headerHTML}`);
finalHTML = finalHTML.replace('</body>', footerHTML + '\n</body>');

// ... 50+ lines of ad injection code
```

**After (Standardized):**
```javascript
const finalHTML = await DeploymentInjector.quickInject(html, {
    appName: project.name,
    moduleName: 'InstaVibe',
    moduleSlug: 'instavibe',
    subdomain: req.body.subdomain,
    userId: req.user.id,
    advertisingConfig: advertisingConfig
});
```

### Benefits of Migration

✅ **90% less code** - From ~100 lines to ~10 lines
✅ **Consistent** - Same behavior across all modules
✅ **Maintainable** - Update once, applies everywhere
✅ **Testable** - Centralized logic easier to test
✅ **Extensible** - Add new features in one place

## Implementation Checklist

When deploying a new module or updating existing deployment logic:

- [ ] Import `DeploymentInjector` service
- [ ] Use `quickInject()` for simple cases or `injectAll()` for full control
- [ ] Pass user ID for tier info
- [ ] Pass advertising config if module supports ads
- [ ] Test with free, professional, and enterprise users
- [ ] Verify header shows correct tier badge
- [ ] Verify footer links work
- [ ] Test feature gating (if applicable)
- [ ] Check mobile responsiveness
- [ ] Verify analytics display (if enabled)

## Testing

### Manual Testing

1. **Deploy as Free User:**
   - Header shows "Free" tier badge
   - "Upgrade" button visible
   - Premium features hidden/disabled
   - Ads display correctly (if enabled)

2. **Deploy as Professional User:**
   - Header shows "Professional" tier badge with star icon
   - "Upgrade" button still visible
   - Advanced features accessible
   - Analytics displayed in footer (if enabled)

3. **Deploy as Enterprise User:**
   - Header shows "Enterprise" tier badge with crown icon
   - NO "Upgrade" button
   - All features accessible
   - Custom branding (if applicable)

### Automated Tests (TODO)

Create integration tests for:
- DeploymentInjector.injectAll()
- Module-specific defaults
- Tier badge rendering
- Feature gate initialization
- Ad injection with different providers

## File Structure

```
/opt/prompt-machine/api/
├── src/
│   ├── services/
│   │   ├── deploymentInjector.js      # ⭐ Standardized injector
│   │   ├── tierService.js             # Tier resolution
│   │   └── deploymentService.js       # Deployment management
│   ├── templates/
│   │   └── header-footer-templates.js # HTML templates
│   └── routes/
│       ├── instavibe.js               # ✅ Uses standardized system
│       ├── pe2.js                     # TODO: Migrate
│       ├── output-gallery.js          # TODO: Migrate
│       └── marketplace.js             # TODO: Migrate
├── DEPLOYMENT_STANDARDS.md            # This document
└── GRANULAR_PERMISSIONS_IMPLEMENTATION.md
```

## Frontend Assets

```
/opt/prompt-machine/frontend/
├── js/
│   └── feature-gate.js                # Client-side feature gating
├── components/
│   ├── ad-injection.js                # Ad placement system
│   └── cookie-consent.js              # Cookie consent UI
└── public/images/
    └── favicon.svg                    # Prompt Machine logo
```

## Support

### Common Issues

**Issue:** Header not showing
**Solution:** Check that HTML has `<body>` tag for injection

**Issue:** Tier badge not displayed
**Solution:** Verify `userId` is passed to `DeploymentInjector`

**Issue:** Feature gating not working
**Solution:** Ensure `injectFeatureGate: true` in options

**Issue:** Ads not displaying
**Solution:** Check `advertisingConfig.enabled` and provider configuration

### Getting Help

1. Review this documentation
2. Check `/opt/prompt-machine/api/src/services/deploymentInjector.js` for implementation details
3. Review InstaVibe implementation in `/opt/prompt-machine/api/src/routes/instavibe.js`
4. Contact platform team

## Future Enhancements

- [ ] A/B testing support
- [ ] Custom domain branding
- [ ] White-label mode (Enterprise)
- [ ] Multi-language support
- [ ] Theme customization
- [ ] Progressive Web App (PWA) support
- [ ] Automated accessibility checks
- [ ] Performance monitoring injection

---

**Last Updated:** 2025-11-11
**Maintained By:** Prompt Machine Platform Team
**Status:** Production Ready ✅
