# InstaVibe Permissions Architecture

## Overview
This document outlines the deep permissions structure for InstaVibe modules, enabling fine-grained control over features based on user permission levels.

## Goals
1. **Modular Control**: Enable/disable specific features per user
2. **Scalable**: Support multiple permission tiers (free, pro, enterprise, etc.)
3. **Dynamic UI**: Frontend adapts based on user permissions
4. **Backward Compatible**: Works with existing InstaVibe functionality
5. **Future-Ready**: Supports team-based permissions and sharing

---

## Database Schema

### 1. Permission Tiers Table
```sql
CREATE TABLE permission_tiers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    priority INTEGER NOT NULL DEFAULT 0,  -- Higher = more permissions
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Default tiers
INSERT INTO permission_tiers (name, display_name, description, priority) VALUES
('free', 'Free', 'Basic InstaVibe features', 0),
('pro', 'Pro', 'Advanced features and customization', 10),
('enterprise', 'Enterprise', 'Full feature access and priority support', 20),
('admin', 'Administrator', 'Platform administration access', 100);
```

### 2. Modules Table
```sql
CREATE TABLE permission_modules (
    id SERIAL PRIMARY KEY,
    module_key VARCHAR(100) UNIQUE NOT NULL,  -- e.g., 'instavibe.advanced_ai'
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    category VARCHAR(50),  -- 'ai', 'deployment', 'analytics', 'customization'
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- InstaVibe modules
INSERT INTO permission_modules (module_key, display_name, description, category) VALUES
-- AI Features
('instavibe.basic_ai', 'Basic AI Builder', 'Standard AI conversation and generation', 'ai'),
('instavibe.advanced_ai', 'Advanced AI Models', 'Access to premium AI models (GPT-4, Claude)', 'ai'),
('instavibe.ai_iterations', 'Unlimited AI Iterations', 'No limit on conversation turns', 'ai'),

-- Deployment Features
('instavibe.basic_deploy', 'Basic Deployment', 'Deploy apps with default settings', 'deployment'),
('instavibe.custom_subdomain', 'Custom Subdomains', 'Choose custom subdomain names', 'deployment'),
('instavibe.custom_domain', 'Custom Domains', 'Use your own domain name', 'deployment'),
('instavibe.ssl_certificates', 'SSL Certificates', 'HTTPS for custom domains', 'deployment'),

-- Visibility & Sharing
('instavibe.unlisted_apps', 'Unlisted Apps', 'Create apps accessible via link', 'visibility'),
('instavibe.public_apps', 'Public Apps', 'Make apps discoverable in gallery', 'visibility'),
('instavibe.private_apps', 'Private Apps', 'Login-required apps', 'visibility'),
('instavibe.social_sharing', 'Social Sharing', 'Enable social media share buttons', 'visibility'),
('instavibe.team_sharing', 'Team Sharing', 'Share apps with team members', 'visibility'),

-- Analytics Features
('instavibe.basic_analytics', 'Basic Analytics', 'View page views and visits', 'analytics'),
('instavibe.advanced_analytics', 'Advanced Analytics', 'User behavior, conversion tracking', 'analytics'),
('instavibe.export_analytics', 'Export Analytics', 'Download analytics data', 'analytics'),

-- Customization Features
('instavibe.basic_customization', 'Basic Customization', 'Standard templates and colors', 'customization'),
('instavibe.advanced_customization', 'Advanced Customization', 'Custom CSS, JavaScript', 'customization'),
('instavibe.branding_removal', 'Remove Branding', 'Hide "Built with InstaVibe" footer', 'customization'),
('instavibe.custom_fonts', 'Custom Fonts', 'Upload and use custom fonts', 'customization'),

-- Advertising Features
('instavibe.ad_free', 'Ad-Free Apps', 'No advertisements on deployed apps', 'advertising'),
('instavibe.ad_revenue_share', 'Ad Revenue Sharing', 'Earn from ads on your apps', 'advertising'),

-- Resource Limits
('instavibe.project_limit_5', '5 Projects', 'Create up to 5 projects', 'limits'),
('instavibe.project_limit_20', '20 Projects', 'Create up to 20 projects', 'limits'),
('instavibe.project_limit_unlimited', 'Unlimited Projects', 'No project limit', 'limits'),
('instavibe.storage_1gb', '1GB Storage', '1GB file storage', 'limits'),
('instavibe.storage_10gb', '10GB Storage', '10GB file storage', 'limits'),
('instavibe.storage_100gb', '100GB Storage', '100GB file storage', 'limits'),

-- API Access
('instavibe.api_access', 'API Access', 'Programmatic access to InstaVibe', 'api'),
('instavibe.webhook_access', 'Webhooks', 'Event-driven integrations', 'api');
```

### 3. Tier-Module Mapping Table
```sql
CREATE TABLE tier_module_permissions (
    id SERIAL PRIMARY KEY,
    tier_id INTEGER REFERENCES permission_tiers(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES permission_modules(id) ON DELETE CASCADE,
    granted BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tier_id, module_id)
);

-- Free tier permissions
INSERT INTO tier_module_permissions (tier_id, module_id, granted)
SELECT
    (SELECT id FROM permission_tiers WHERE name = 'free'),
    id,
    true
FROM permission_modules
WHERE module_key IN (
    'instavibe.basic_ai',
    'instavibe.basic_deploy',
    'instavibe.unlisted_apps',
    'instavibe.basic_analytics',
    'instavibe.basic_customization',
    'instavibe.project_limit_5',
    'instavibe.storage_1gb'
);

-- Pro tier permissions (includes all free + more)
INSERT INTO tier_module_permissions (tier_id, module_id, granted)
SELECT
    (SELECT id FROM permission_tiers WHERE name = 'pro'),
    id,
    true
FROM permission_modules
WHERE module_key IN (
    'instavibe.basic_ai',
    'instavibe.advanced_ai',
    'instavibe.ai_iterations',
    'instavibe.basic_deploy',
    'instavibe.custom_subdomain',
    'instavibe.unlisted_apps',
    'instavibe.public_apps',
    'instavibe.private_apps',
    'instavibe.social_sharing',
    'instavibe.basic_analytics',
    'instavibe.advanced_analytics',
    'instavibe.export_analytics',
    'instavibe.basic_customization',
    'instavibe.advanced_customization',
    'instavibe.custom_fonts',
    'instavibe.ad_free',
    'instavibe.project_limit_20',
    'instavibe.storage_10gb',
    'instavibe.api_access'
);

-- Enterprise tier permissions (everything)
INSERT INTO tier_module_permissions (tier_id, module_id, granted)
SELECT
    (SELECT id FROM permission_tiers WHERE name = 'enterprise'),
    id,
    true
FROM permission_modules;

-- Admin tier permissions (everything)
INSERT INTO tier_module_permissions (tier_id, module_id, granted)
SELECT
    (SELECT id FROM permission_tiers WHERE name = 'admin'),
    id,
    true
FROM permission_modules;
```

### 4. User Permissions Table
```sql
-- Add to users table or create user_permissions table
ALTER TABLE users ADD COLUMN permission_tier_id INTEGER REFERENCES permission_tiers(id);
ALTER TABLE users ADD COLUMN custom_permissions JSONB DEFAULT '{}';

-- Set default tier for existing users
UPDATE users SET permission_tier_id = (SELECT id FROM permission_tiers WHERE name = 'free')
WHERE permission_tier_id IS NULL;

-- User-specific permission overrides
CREATE TABLE user_permission_overrides (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES permission_modules(id) ON DELETE CASCADE,
    granted BOOLEAN NOT NULL,
    reason TEXT,  -- Why this override was granted
    granted_by INTEGER REFERENCES users(id),
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, module_id)
);
```

---

## Permission Checking Logic

### Backend Middleware

```javascript
// api/src/middleware/permissions.js

class PermissionService {
    constructor() {
        this.cache = new Map(); // Cache user permissions
        this.cacheTTL = 300000; // 5 minutes
    }

    /**
     * Check if user has permission to access a module
     * @param {number} userId - User ID
     * @param {string} moduleKey - Module key (e.g., 'instavibe.advanced_ai')
     * @returns {Promise<boolean>}
     */
    async hasPermission(userId, moduleKey) {
        const cacheKey = `${userId}:${moduleKey}`;

        // Check cache
        if (this.cache.has(cacheKey)) {
            const cached = this.cache.get(cacheKey);
            if (Date.now() - cached.timestamp < this.cacheTTL) {
                return cached.value;
            }
        }

        // Query permission
        const result = await query(`
            SELECT
                COALESCE(
                    (SELECT granted FROM user_permission_overrides
                     WHERE user_id = $1 AND module_id = pm.id
                     AND (expires_at IS NULL OR expires_at > NOW())
                     LIMIT 1),
                    (SELECT tmp.granted FROM tier_module_permissions tmp
                     WHERE tmp.tier_id = u.permission_tier_id
                     AND tmp.module_id = pm.id),
                    false
                ) as has_permission
            FROM users u
            CROSS JOIN permission_modules pm
            WHERE u.id = $1 AND pm.module_key = $2
        `, [userId, moduleKey]);

        const hasAccess = result.rows[0]?.has_permission || false;

        // Cache result
        this.cache.set(cacheKey, {
            value: hasAccess,
            timestamp: Date.now()
        });

        return hasAccess;
    }

    /**
     * Get all permissions for a user
     * @param {number} userId - User ID
     * @returns {Promise<Array>}
     */
    async getUserPermissions(userId) {
        const result = await query(`
            SELECT
                pm.module_key,
                pm.display_name,
                pm.category,
                COALESCE(
                    (SELECT granted FROM user_permission_overrides
                     WHERE user_id = $1 AND module_id = pm.id
                     AND (expires_at IS NULL OR expires_at > NOW())
                     LIMIT 1),
                    (SELECT tmp.granted FROM tier_module_permissions tmp
                     WHERE tmp.tier_id = u.permission_tier_id
                     AND tmp.module_id = pm.id),
                    false
                ) as granted
            FROM users u
            CROSS JOIN permission_modules pm
            WHERE u.id = $1 AND pm.is_active = true
        `, [userId]);

        return result.rows;
    }

    /**
     * Get user's permission tier info
     * @param {number} userId - User ID
     * @returns {Promise<Object>}
     */
    async getUserTier(userId) {
        const result = await query(`
            SELECT pt.*
            FROM permission_tiers pt
            JOIN users u ON u.permission_tier_id = pt.id
            WHERE u.id = $1
        `, [userId]);

        return result.rows[0];
    }

    /**
     * Check multiple permissions at once
     * @param {number} userId - User ID
     * @param {Array<string>} moduleKeys - Array of module keys
     * @returns {Promise<Object>} - Map of moduleKey -> boolean
     */
    async hasPermissions(userId, moduleKeys) {
        const permissions = {};
        await Promise.all(
            moduleKeys.map(async (key) => {
                permissions[key] = await this.hasPermission(userId, key);
            })
        );
        return permissions;
    }

    /**
     * Middleware to require permission for route
     * @param {string} moduleKey - Required module key
     */
    requirePermission(moduleKey) {
        return async (req, res, next) => {
            if (!req.user || !req.user.id) {
                return res.status(401).json({ error: 'Unauthorized' });
            }

            const hasAccess = await this.hasPermission(req.user.id, moduleKey);

            if (!hasAccess) {
                return res.status(403).json({
                    error: 'Permission denied',
                    message: `You need the '${moduleKey}' permission to access this feature`,
                    upgrade_required: true
                });
            }

            next();
        };
    }

    /**
     * Clear permission cache for user
     * @param {number} userId - User ID
     */
    clearUserCache(userId) {
        for (const key of this.cache.keys()) {
            if (key.startsWith(`${userId}:`)) {
                this.cache.delete(key);
            }
        }
    }
}

module.exports = new PermissionService();
```

### Express Route Protection

```javascript
// Example usage in routes
const permissionService = require('../middleware/permissions');

// Protect specific routes
router.post('/api/instavibe/apps/:id/custom-domain',
    authenticateToken,
    permissionService.requirePermission('instavibe.custom_domain'),
    async (req, res) => {
        // Handle custom domain setup
    }
);

// Check permissions in route handler
router.get('/api/instavibe/projects/:id/analytics',
    authenticateToken,
    async (req, res) => {
        const hasAdvanced = await permissionService.hasPermission(
            req.user.id,
            'instavibe.advanced_analytics'
        );

        if (hasAdvanced) {
            // Return detailed analytics
        } else {
            // Return basic analytics only
        }
    }
);
```

---

## Frontend Integration

### 1. Permission Context Provider

```javascript
// frontend/js/permissionContext.js

class PermissionContext {
    constructor() {
        this.permissions = {};
        this.tier = null;
        this.loaded = false;
    }

    async load() {
        try {
            const response = await fetch('/api/user/permissions', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                this.permissions = data.permissions.reduce((acc, perm) => {
                    acc[perm.module_key] = perm.granted;
                    return acc;
                }, {});
                this.tier = data.tier;
                this.loaded = true;
            }
        } catch (error) {
            console.error('Failed to load permissions:', error);
        }
    }

    has(moduleKey) {
        return this.permissions[moduleKey] === true;
    }

    any(...moduleKeys) {
        return moduleKeys.some(key => this.has(key));
    }

    all(...moduleKeys) {
        return moduleKeys.every(key => this.has(key));
    }

    getTier() {
        return this.tier;
    }

    isLoaded() {
        return this.loaded;
    }
}

// Global instance
window.permissionContext = new PermissionContext();

// Load on app init
document.addEventListener('DOMContentLoaded', async () => {
    if (localStorage.getItem('token')) {
        await window.permissionContext.load();
    }
});
```

### 2. Dynamic UI Helpers

```javascript
// frontend/js/permissionUI.js

/**
 * Show/hide elements based on permissions
 * Usage: <div data-requires-permission="instavibe.advanced_ai">...</div>
 */
function applyPermissionUI() {
    document.querySelectorAll('[data-requires-permission]').forEach(element => {
        const required = element.dataset.requiresPermission;
        const hasPermission = window.permissionContext.has(required);

        if (hasPermission) {
            element.style.display = '';
            element.classList.remove('permission-locked');
        } else {
            element.style.display = 'none';
            element.classList.add('permission-locked');
        }
    });

    // Handle upgrade prompts
    document.querySelectorAll('[data-requires-permission-show-upgrade]').forEach(element => {
        const required = element.dataset.requiresPermissionShowUpgrade;
        const hasPermission = window.permissionContext.has(required);

        if (!hasPermission) {
            element.innerHTML += `
                <div class="permission-upgrade-prompt">
                    <span class="text-sm text-gray-500">
                        🔒 Upgrade to unlock this feature
                    </span>
                    <a href="/pricing" class="text-blue-600 text-sm ml-2">View Plans</a>
                </div>
            `;
            element.style.opacity = '0.6';
            element.style.pointerEvents = 'none';
        }
    });
}

/**
 * Filter select options based on permissions
 * Usage: <option value="public" data-requires-permission="instavibe.public_apps">Public</option>
 */
function filterPermissionOptions() {
    document.querySelectorAll('select').forEach(select => {
        Array.from(select.options).forEach(option => {
            if (option.dataset.requiresPermission) {
                const hasPermission = window.permissionContext.has(option.dataset.requiresPermission);
                option.disabled = !hasPermission;
                if (!hasPermission) {
                    option.text += ' 🔒';
                }
            }
        });
    });
}

// Auto-apply on load and when permissions change
window.addEventListener('permissionsLoaded', () => {
    applyPermissionUI();
    filterPermissionOptions();
});
```

---

## Integration with Existing InstaVibe Code

### Updated Visibility Dropdown (builder.html)

```html
<select id="app-visibility" class="w-full p-2 border border-gray-300 rounded-lg">
    <option value="private" data-requires-permission="instavibe.private_apps">
        🔒 Private - Only me (requires login)
    </option>
    <option value="unlisted" data-requires-permission="instavibe.unlisted_apps" selected>
        🔗 Unlisted - Anyone with the link
    </option>
    <option value="public" data-requires-permission="instavibe.public_apps">
        🌐 Public - Discoverable (search engines, galleries)
    </option>
</select>
```

### Backend Route Updates

```javascript
// PUT /api/instavibe/apps/:id - Add permission checks
router.put('/api/instavibe/apps/:id', authenticateToken, async (req, res) => {
    const { visibility, subdomain } = req.body;

    // Check visibility permission
    if (visibility === 'public') {
        const canPublish = await permissionService.hasPermission(
            req.user.id,
            'instavibe.public_apps'
        );
        if (!canPublish) {
            return res.status(403).json({
                error: 'Permission denied',
                message: 'Upgrade to Pro to make apps public',
                upgrade_required: true
            });
        }
    }

    // Check custom subdomain permission
    if (subdomain) {
        const canCustomSubdomain = await permissionService.hasPermission(
            req.user.id,
            'instavibe.custom_subdomain'
        );
        if (!canCustomSubdomain) {
            return res.status(403).json({
                error: 'Permission denied',
                message: 'Upgrade to Pro for custom subdomains',
                upgrade_required: true
            });
        }
    }

    // Continue with update...
});
```

---

## API Endpoints

### New Permission Endpoints

```javascript
// GET /api/user/permissions - Get current user's permissions
router.get('/api/user/permissions', authenticateToken, async (req, res) => {
    const permissions = await permissionService.getUserPermissions(req.user.id);
    const tier = await permissionService.getUserTier(req.user.id);

    res.json({
        permissions,
        tier,
        user_id: req.user.id
    });
});

// GET /api/permissions/tiers - Get all available tiers
router.get('/api/permissions/tiers', async (req, res) => {
    const tiers = await query(`
        SELECT
            pt.*,
            COUNT(tmp.module_id) as module_count
        FROM permission_tiers pt
        LEFT JOIN tier_module_permissions tmp ON tmp.tier_id = pt.id AND tmp.granted = true
        WHERE pt.is_active = true
        GROUP BY pt.id
        ORDER BY pt.priority ASC
    `);

    res.json({ tiers: tiers.rows });
});

// GET /api/permissions/modules - Get all modules (optionally filtered by tier)
router.get('/api/permissions/modules', async (req, res) => {
    const { tier_id } = req.query;

    let modules;
    if (tier_id) {
        modules = await query(`
            SELECT pm.*, tmp.granted
            FROM permission_modules pm
            LEFT JOIN tier_module_permissions tmp
                ON tmp.module_id = pm.id AND tmp.tier_id = $1
            WHERE pm.is_active = true
            ORDER BY pm.category, pm.display_name
        `, [tier_id]);
    } else {
        modules = await query(`
            SELECT * FROM permission_modules
            WHERE is_active = true
            ORDER BY category, display_name
        `);
    }

    res.json({ modules: modules.rows });
});
```

---

## Migration Strategy

### Phase 1: Database Setup
1. Create permission tables
2. Insert default tiers and modules
3. Set up tier-module mappings
4. Assign default tier to existing users

### Phase 2: Backend Implementation
1. Implement PermissionService
2. Add permission middleware
3. Add new API endpoints
4. Update existing routes with permission checks

### Phase 3: Frontend Integration
1. Create PermissionContext
2. Add permission UI helpers
3. Update visibility dropdown
4. Apply permission attributes to UI elements

### Phase 4: Testing & Rollout
1. Test with different permission tiers
2. Verify upgrade prompts work
3. Test permission caching
4. Deploy to production

---

## Future Enhancements

1. **Team Permissions**: Share projects with team members with specific roles
2. **Time-Limited Access**: Grant temporary permissions (trials, promotions)
3. **Usage-Based Limits**: Track and enforce API calls, storage usage
4. **Custom Permission Packages**: Allow admins to create custom tier bundles
5. **Permission History**: Audit log of permission changes
6. **Granular Module Permissions**: Sub-permissions within modules

---

## Security Considerations

1. **Always validate on backend**: Frontend permission checks are UX only
2. **Cache invalidation**: Clear cache when permissions change
3. **Permission escalation**: Log and alert on permission grants
4. **Rate limiting**: Prevent permission check abuse
5. **Audit trail**: Track who granted permissions and why

---

## Example Usage Scenarios

### Scenario 1: Free User Tries to Make App Public
1. User selects "Public" from dropdown
2. Frontend shows upgrade prompt (option disabled + 🔒)
3. If bypassed, backend rejects with 403 + upgrade_required flag
4. Frontend shows upgrade modal

### Scenario 2: Pro User Deploys with Custom Subdomain
1. User enters custom subdomain
2. Frontend validates format
3. Backend checks `instavibe.custom_subdomain` permission
4. If granted, subdomain is saved
5. If not granted, 403 with upgrade message

### Scenario 3: Admin Grants Temporary Pro Access
1. Admin uses override system
2. Grants specific modules to user with expiration
3. User sees new features in UI
4. After expiration, permissions automatically revoke
5. Cache is cleared, UI updates

---

This architecture provides a solid foundation for implementing granular permissions across InstaVibe while remaining flexible for future expansion.
