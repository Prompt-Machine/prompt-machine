# Permission-Based Routing System

## Overview

Prompt Machine v4.0.1 uses **permission-based routing**, NOT directory-based routing.

## ❌ OLD Way (Being Phased Out)
- Pages in `/admin/` directory for admins
- Pages in `/user/` directory for users
- Access controlled by URL path
- Hardcoded navigation based on role

## ✅ NEW Way (Current System)
- Pages in neutral directories (`/monetization/`, `/ai-prompt-engineer/`, etc.)
- Access controlled by **permissions**, not directory
- Navigation uses `checkPageAccess(permissions)` function
- Dynamic routing based on user permissions

## Page Locations

### Monetization System
- **Packages Management**: `/monetization/packages.html`
  - Permission required: `packages:manage`, `packages:view`, or `admin:access`
  - NOT at: ~/admin/monetization.html~ (deprecated)

- **Advertising Settings**: `/monetization/advertising.html`
  - Permission required: `advertising:manage` or `admin:access`
  - NOT at: ~/admin/advertising-settings.html~ (deprecated)

### AI Prompt Engineer
- **Tool Manager**: `/ai-prompt-engineer/pe-tool-manager.html`
  - Permission based on tool ownership and permissions

### Other Modules
- All modules follow the same pattern: neutral directory + permission checks

## How It Works

1. **Page Access Check**:
```javascript
// Every page calls this on load
const hasAccess = await checkPageAccess(['required:permission']);
if (!hasAccess) {
    return; // User redirected to appropriate dashboard
}
```

2. **API Permission Check**:
- Frontend calls `GET /api/permissions`
- Backend returns user's permissions based on:
  - Role (superadmin, admin, user)
  - Assigned permissions
  - Package subscriptions
  - Custom grants

3. **Navigation**:
```javascript
// DON'T do this:
window.location.href = '/admin/monetization.html';

// DO this:
window.location.href = '/monetization/packages.html';
// Access will be checked automatically when page loads
```

## Permission Examples

### Superadmin
- Has ALL permissions automatically
- Can access ANY page
- Bypasses all permission checks

### Admin (Client)
- Has admin-level permissions for their organization
- Can access pages with `admin:access` permission
- Future: Will be scoped to `client_id`

### User
- Has user-level permissions based on subscription
- Can access pages with `user:access` permission
- May have additional granted permissions

## Migration Status

- ✅ Permission check system: **Complete**
- ✅ API `/permissions` endpoint: **Implemented**
- ✅ `checkPageAccess()` function: **Working**
- ⚠️ Legacy `/admin/` and `/user/` paths: **Being phased out**
- 🔄 All new pages: **Use neutral directories + permissions**

## Creating New Pages

When creating a new page:

1. **Location**: Put it in a module directory, NOT `/admin/` or `/user/`
   ```
   ✅ /monetization/new-page.html
   ✅ /analytics/reports.html
   ❌ /admin/reports.html
   ❌ /user/settings.html
   ```

2. **Access Control**: Add permission check at page load
   ```javascript
   window.addEventListener('DOMContentLoaded', async function() {
       const hasAccess = await checkPageAccess(['feature:permission']);
       if (!hasAccess) return;
       
       // Page initialization code...
   });
   ```

3. **Navigation**: Link to the direct path
   ```html
   <!-- Direct path, no role-based prefix -->
   <a href="/monetization/packages.html">Packages</a>
   ```

## Testing Access

1. Login as different users
2. Navigate to page directly (e.g., `/monetization/packages.html`)
3. If user has permission: Page loads
4. If user lacks permission: Redirected to their dashboard

## Future: Multi-Tenancy

When full multi-tenancy is implemented:
- Superadmin pages: `/superadmin/*`
- Admin (client-scoped) pages: Neutral directories with `client_id` scoping
- User pages: Neutral directories with permission checks

All routing will remain permission-based, not path-based.

