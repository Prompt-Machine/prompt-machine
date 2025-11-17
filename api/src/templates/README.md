# Intelligent Header & Footer Templates

**Context-aware, module-aware, adaptive branding for all deployed apps**

## Overview

These templates provide consistent, intelligent branding across all Prompt Machine deployed applications. They automatically adapt based on:

- **Module type** (InstaVibe, PE2, Gallery, Marketplace, etc.)
- **App context** (name, subdomain, analytics)
- **Navigation needs** (breadcrumbs, custom links)
- **Analytics display** (optional views/runs/shares)

## Usage

### Basic Usage (InstaVibe)

```javascript
const { getHeaderHTML, getFooterHTML } = require('../templates/header-footer-templates');

const headerHTML = getHeaderHTML({
    appName: 'Lifetime Meter',
    moduleName: 'InstaVibe',
    moduleSlug: 'instavibe',
    subdomain: 'lifetime-meter',
    showBreadcrumbs: true
});

const footerHTML = getFooterHTML({
    appName: 'Lifetime Meter',
    moduleName: 'InstaVibe',
    subdomain: 'lifetime-meter'
});

// Inject into HTML
finalHTML = finalHTML.replace(/<body([^>]*)>/, `<body$1>${headerHTML}`);
finalHTML = finalHTML.replace('</body>', footerHTML + '\n</body>');
```

### Advanced Usage (with analytics & custom links)

```javascript
const headerHTML = getHeaderHTML({
    appName: 'Business Idea Evaluator',
    moduleName: 'Prompt Engineer',
    moduleSlug: 'pe2',
    subdomain: 'idea-evaluator',
    showBreadcrumbs: true,
    customLinks: [
        {
            label: 'Documentation',
            url: 'https://prompt-machine.com/docs/pe2/',
            icon: 'fas fa-book',
            external: true
        },
        {
            label: 'Examples',
            url: 'https://prompt-machine.com/pe2/examples/',
            icon: 'fas fa-lightbulb',
            external: true
        }
    ]
});

const footerHTML = getFooterHTML({
    appName: 'Business Idea Evaluator',
    moduleName: 'Prompt Engineer',
    subdomain: 'idea-evaluator',
    showAnalytics: true,
    analytics: {
        views: 15420,
        runs: 3280,
        shares: 892
    },
    additionalLinks: [
        {
            label: 'API Docs',
            url: 'https://prompt-machine.com/api-docs/',
            external: true
        },
        {
            label: 'Support',
            url: 'https://prompt-machine.com/support/',
            external: true
        }
    ]
});
```

## Header Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `appName` | string | 'Web App' | Name of the deployed application |
| `moduleName` | string | 'InstaVibe' | Module name (InstaVibe, Prompt Engineer, Gallery, etc.) |
| `moduleSlug` | string | 'instavibe' | URL slug for module link |
| `subdomain` | string | '' | Deployment subdomain |
| `showBreadcrumbs` | boolean | true | Show navigation breadcrumbs |
| `customLinks` | array | [] | Additional navigation links |

### Custom Link Format

```javascript
{
    label: 'Link Text',      // Display text
    url: '/path/or/url',     // Link destination
    icon: 'fas fa-icon',     // Font Awesome icon (optional)
    external: true/false     // Open in new tab
}
```

## Footer Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `appName` | string | 'Web App' | Name of the deployed application |
| `moduleName` | string | 'InstaVibe' | Module name |
| `subdomain` | string | '' | Deployment subdomain |
| `showAnalytics` | boolean | false | Display analytics stats |
| `analytics` | object | {} | Analytics data (views, runs, shares) |
| `additionalLinks` | array | [] | Extra footer links |

### Analytics Format

```javascript
{
    views: 12345,   // Total page views
    runs: 3456,     // Total executions/runs
    shares: 789     // Total social shares
}
```

## Module Icons

The header automatically selects the appropriate icon based on module name:

| Module | Icon |
|--------|------|
| InstaVibe | `fa-magic` |
| Prompt Engineer | `fa-code` |
| Gallery | `fa-images` |
| Marketplace | `fa-store` |
| AI Config | `fa-robot` |
| *Default* | `fa-bolt` |

## Example: Prompt Engineer (PE2)

```javascript
const headerHTML = getHeaderHTML({
    appName: toolName,
    moduleName: 'Prompt Engineer',
    moduleSlug: 'pe2',
    subdomain: deploymentSubdomain,
    showBreadcrumbs: true,
    customLinks: [
        {
            label: 'Templates',
            url: 'https://prompt-machine.com/pe2/templates/',
            icon: 'fas fa-file-code',
            external: true
        }
    ]
});

const footerHTML = getFooterHTML({
    appName: toolName,
    moduleName: 'Prompt Engineer',
    subdomain: deploymentSubdomain,
    showAnalytics: true,
    analytics: {
        views: project.view_count || 0,
        runs: project.run_count || 0,
        shares: project.share_count || 0
    }
});
```

## Example: Gallery

```javascript
const headerHTML = getHeaderHTML({
    appName: galleryName,
    moduleName: 'Gallery',
    moduleSlug: 'gallery',
    subdomain: gallerySubdomain,
    showBreadcrumbs: true,
    customLinks: [
        {
            label: 'Upload',
            url: '/upload',
            icon: 'fas fa-upload',
            external: false
        },
        {
            label: 'Collections',
            url: '/collections',
            icon: 'fas fa-folder',
            external: false
        }
    ]
});

const footerHTML = getFooterHTML({
    appName: galleryName,
    moduleName: 'Gallery',
    subdomain: gallerySubdomain,
    showAnalytics: true,
    analytics: {
        views: gallery.views,
        runs: gallery.downloads,
        shares: gallery.shares
    }
});
```

## Features

### ✅ Intelligent

- **Module-aware**: Automatically adapts icons, links, and branding based on module type
- **Context-aware**: Shows relevant navigation based on deployment context
- **Analytics-ready**: Optional analytics display with automatic formatting

### ✅ Adaptive

- **Breadcrumbs**: Automatic navigation trail (Home > Module > App)
- **Custom links**: Add module-specific navigation easily
- **Additional footer links**: Extend footer with custom links

### ✅ Consistent

- **Brand identity**: Prompt Machine logo and branding on all deployed apps
- **Legal compliance**: Automatic inclusion of all required legal links
- **Professional**: Clean, modern design with hover effects and tooltips

### ✅ SEO-Friendly

- **Semantic HTML**: Proper header/footer tags
- **Alt text**: Image descriptions for accessibility
- **Tooltips**: Helpful title attributes on links
- **Structured navigation**: Clear breadcrumb trail for search engines

## Implementation Checklist

When adding to a new module:

- [ ] Import the templates
- [ ] Determine module name and slug
- [ ] Configure header options (breadcrumbs, custom links)
- [ ] Configure footer options (analytics, additional links)
- [ ] Inject header after `<body>` tag
- [ ] Inject footer before `</body>` tag
- [ ] Test on deployed app
- [ ] Verify all links work
- [ ] Check mobile responsiveness

## Support

For questions or issues with the header/footer templates:

1. Check this documentation
2. Review existing implementations (InstaVibe, PE2)
3. Contact the platform team

---

**Version**: 1.0.0
**Last Updated**: 2025-11-11
**Maintainer**: Prompt Machine Platform Team
