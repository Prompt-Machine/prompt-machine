# Deployed App Header Component

## Overview
All InstaVibe deployed applications now include a consistent branded header with:
- **Prompt Machine branding** with logo and version
- **Module information** (InstaVibe version)
- **App name** that created the tool
- **Navigation links** to login, home, and My Apps
- **Optional search bar** (configurable)

## Visual Layout

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  [PM Logo] Prompt Machine    │    ⚡ App Name                    Home  My Apps  Login │
│             v4.0.0-rc         │      Built with InstaVibe v1.0.0-rc              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Features

### Sticky Header
- Stays at top of page when scrolling
- Gradient purple background matching Prompt Machine theme
- Glassmorphism effect with backdrop blur

### Responsive Design
- Adapts to mobile devices with flex-wrap
- Links collapse gracefully on smaller screens
- Touch-friendly button sizes

### Navigation Links
- **Home**: Links to https://prompt-machine.com
- **My Apps**: Links to InstaVibe dashboard
- **Login**: Links to login page (or shows user info if logged in)

### Branding
- **Left Side**: Prompt Machine logo + version + app info
- **Right Side**: Navigation and action buttons
- **Visual Divider**: Between platform and app information

## Automatic Injection

The header is **automatically injected** into all deployed InstaVibe apps during the deployment process.

### Deployment Process:
1. User creates app in InstaVibe builder
2. User clicks "Deploy"
3. API injects header configuration into `<head>`
4. Header script loads and creates header at top of `<body>`
5. App displays with branded header

### Configuration Object:
```javascript
window.DEPLOYED_APP_CONFIG = {
    platformName: 'Prompt Machine',
    platformVersion: '4.0.0-rc',
    moduleName: 'InstaVibe',
    moduleVersion: '1.0.0-rc',
    appName: 'Your App Name',  // From project.name
    showSearch: false,          // Can be enabled per app
    logoUrl: 'https://prompt-machine.com/public/images/favicon.svg',
    homeUrl: 'https://prompt-machine.com'
};
```

## Files

- **Component**: `/opt/prompt-machine/frontend/components/deployed-app-header.js`
- **Injected by**: `/opt/prompt-machine/api/src/routes/instavibe.js` (deploy endpoint)
- **Example**: https://lifetime-meter.tool.prompt-machine.com/

## Customization

### Enable Search Bar
Set `showSearch: true` in the deployment configuration:
```javascript
window.DEPLOYED_APP_CONFIG = {
    // ... other config
    showSearch: true
};
```

### Custom Branding
Modify the config before deployment to customize:
- Platform name/version
- Module name/version
- Logo URL
- Home URL

## Benefits

1. **Consistent Branding**: All deployed apps show Prompt Machine branding
2. **Easy Navigation**: Users can easily return to main platform
3. **Professional Look**: Modern, polished header design
4. **SEO Friendly**: Provides context and navigation for crawlers
5. **User Retention**: Easy access to create more apps
6. **Version Tracking**: Shows what version created each app

## Technical Details

- **Load Time**: Header injects on DOMContentLoaded
- **Dependencies**: Font Awesome (auto-loaded if not present)
- **z-index**: 1000 (ensures header stays on top)
- **Position**: Sticky (follows user when scrolling)
- **Performance**: Lightweight (<9KB)

## Future Enhancements

Potential features for future versions:
- User account dropdown (when logged in)
- Breadcrumb navigation
- App-specific quick actions
- Analytics integration
- Dark mode toggle
- Language selector
