# RBAC Security Specification for Prompt Engineer v3.5.0 Enhanced Demo
## Comprehensive Permission-Based Access Control for Tool Management

**Document Version:** 1.0.0
**Created:** 2025-10-18
**System:** Prompt Machine v4.0.1
**Module:** Prompt Engineer v3.5.0 Enhanced Demo

---

## Executive Summary

This document defines the complete Role-Based Access Control (RBAC) security model for the Prompt Engineer v3.5.0 Enhanced Demo tool management system. It maps all tool operations to granular permissions, establishes ownership rules, and provides comprehensive middleware requirements for secure implementation.

**Key Principles:**
- **Permission-First Architecture**: Every operation checks specific permissions, not just roles
- **Defense in Depth**: Both frontend (UX) and backend (security) enforce permissions
- **Superadmin Dual Nature**: Superadmins have platform access AND user-level tool access
- **Fail Secure**: Deny access by default when permission checks are ambiguous
- **Audit Everything**: Log all sensitive operations for compliance and security

---

## Table of Contents

1. [Permission Mapping](#1-permission-mapping)
2. [Access Control Matrix](#2-access-control-matrix)
3. [Ownership Rules](#3-ownership-rules)
4. [Backend Middleware Requirements](#4-backend-middleware-requirements)
5. [Frontend Permission Gates](#5-frontend-permission-gates)
6. [Audit Logging Requirements](#6-audit-logging-requirements)
7. [Multi-Tenancy Considerations](#7-multi-tenancy-considerations)
8. [Security Best Practices](#8-security-best-practices)
9. [Implementation Checklist](#9-implementation-checklist)
10. [API Endpoint Security Matrix](#10-api-endpoint-security-matrix)

---

## 1. Permission Mapping

### 1.1 Core Tool Permissions (Already Defined)

The following permissions exist in the `permissions` table and map to Prompt Engineer operations:

| Permission Name | Resource | Action | Operation Mapping |
|----------------|----------|--------|-------------------|
| `view:tools` | tools | view | View tool list, View tool details, View tool analytics |
| `create:tools` | tools | create | Create new PE tool via AI generation or manual builder |
| `edit:tools` | tools | edit | Edit prompts, fields, settings, metadata |
| `delete:tools` | tools | delete | Permanently delete tools (requires ownership or admin) |
| `deploy:tools` | tools | deploy | Deploy tool to subdomain or custom domain |

### 1.2 Additional Permissions Needed for PE v3.5.0

The following permissions should be added to support enhanced features:

```sql
INSERT INTO permissions (name, resource, action, description, category, is_system) VALUES
-- Prompt Engineer Advanced Features
('analyze:tools', 'tools', 'analyze', 'Use AI to analyze tool requirements', 'tools', true),
('optimize:tools', 'tools', 'optimize', 'AI-powered tool optimization and enhancement', 'tools', true),
('enable:tools', 'tools', 'enable', 'Enable/disable tools without deletion', 'tools', true),
('export:tools', 'tools', 'export', 'Export tool configurations and data', 'tools', true),
('clone:tools', 'tools', 'clone', 'Clone existing tools', 'tools', true),

-- Template Management
('view:templates', 'templates', 'view', 'View tool templates library', 'tools', true),
('create:templates', 'templates', 'create', 'Create reusable tool templates', 'tools', true),

-- Field Permissions
('view:premium_fields', 'fields', 'view_premium', 'Access premium field features', 'tools', true),

-- Calculation Engine
('use:calculations', 'calculations', 'use', 'Use calculation and scoring features', 'tools', true)
ON CONFLICT (name) DO NOTHING;
```

### 1.3 Permission-to-Operation Mapping

| **Operation** | **Permission(s) Required** | **Ownership Required?** | **Additional Checks** |
|--------------|---------------------------|------------------------|----------------------|
| **View Tool List** | `view:tools` | No | Filter by client_id if client member |
| **View Tool Details** | `view:tools` | No (if public) / Yes (if private) | Check is_public flag |
| **Create New Tool** | `create:tools` | N/A | Check subscription limits |
| **AI Tool Analysis** | `create:tools` + `analyze:tools` | N/A | Check AI usage quota |
| **Edit Tool Prompts** | `edit:tools` | Yes | Must own or have admin override |
| **Edit Tool Fields** | `edit:tools` | Yes | Must own or have admin override |
| **Edit Tool Settings** | `edit:tools` | Yes | Must own or have admin override |
| **Enable/Disable Tool** | `enable:tools` | Yes | Must own or have admin override |
| **Deploy Tool** | `deploy:tools` | Yes | Check deployment quota |
| **Delete Tool** | `delete:tools` | Yes | Must own or have admin override |
| **Clone Tool** | `view:tools` + `clone:tools` | No | Can clone any accessible tool |
| **Optimize Tool** | `edit:tools` + `optimize:tools` | Yes | AI-powered enhancement |
| **Export Tool** | `view:tools` + `export:tools` | Yes or Admin | Export configuration |
| **View Analytics** | `view:analytics` | Yes or Admin | Tool-specific analytics |
| **Use Calculations** | `use:calculations` | N/A | Package-based feature |
| **Access Premium Fields** | `view:premium_fields` | N/A | Package-based feature |

---

## 2. Access Control Matrix

### 2.1 Role-Based Permission Assignment

| Permission | User (Free) | User (Pro) | Admin | Superadmin |
|-----------|------------|-----------|-------|-----------|
| `view:tools` | ✅ Own only | ✅ Own only | ✅ All in org | ✅ Platform-wide |
| `create:tools` | ✅ Limited | ✅ Unlimited | ✅ | ✅ |
| `edit:tools` | ✅ Own only | ✅ Own only | ✅ All in org | ✅ Platform-wide |
| `delete:tools` | ❌ | ✅ Own only | ✅ All in org | ✅ Platform-wide |
| `deploy:tools` | ❌ | ✅ Limited | ✅ | ✅ |
| `analyze:tools` | ❌ | ✅ | ✅ | ✅ |
| `optimize:tools` | ❌ | ✅ | ✅ | ✅ |
| `enable:tools` | ✅ Own only | ✅ Own only | ✅ All in org | ✅ Platform-wide |
| `clone:tools` | ✅ | ✅ | ✅ | ✅ |
| `export:tools` | ❌ | ✅ Own only | ✅ All in org | ✅ Platform-wide |
| `view:templates` | ✅ | ✅ | ✅ | ✅ |
| `create:templates` | ❌ | ✅ | ✅ | ✅ |
| `use:calculations` | ❌ | ✅ | ✅ | ✅ |
| `view:premium_fields` | ❌ | ✅ | ✅ | ✅ |

### 2.2 Default Role Permission Assignments (SQL)

```sql
-- User (Free): Basic permissions
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'user', id, NULL
FROM permissions
WHERE name IN (
    'view:tools', 'create:tools', 'edit:tools', 'enable:tools',
    'clone:tools', 'view:templates'
)
ON CONFLICT DO NOTHING;

-- Admin: Full organization management
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'admin', id, NULL
FROM permissions
WHERE name IN (
    'view:tools', 'create:tools', 'edit:tools', 'delete:tools', 'deploy:tools',
    'analyze:tools', 'optimize:tools', 'enable:tools', 'clone:tools', 'export:tools',
    'view:templates', 'create:templates', 'use:calculations', 'view:premium_fields'
)
ON CONFLICT DO NOTHING;

-- Superadmin: Already has ALL permissions via bypass logic
```

---

## 3. Ownership Rules

### 3.1 Ownership Determination

**Resource Ownership** is determined by the `projects.user_id` column.

```javascript
// Ownership check logic
async function isToolOwner(userId, toolId) {
    const result = await query(
        'SELECT user_id FROM projects WHERE id = $1',
        [toolId]
    );
    return result.rows[0]?.user_id === userId;
}
```

### 3.2 Ownership-Based Access Rules

| **User Role** | **Can Access Own Tools** | **Can Access Team Tools** | **Can Access All Tools** |
|--------------|-------------------------|--------------------------|-------------------------|
| **User** | ✅ Full CRUD (with permissions) | ❌ No | ❌ No |
| **Admin** | ✅ Full CRUD | ✅ All tools in client organization | ❌ Only their organization |
| **Superadmin** | ✅ Full CRUD | ✅ All tools across all clients | ✅ Platform-wide access |

### 3.3 Ownership Override Permissions

Admins and superadmins can bypass ownership checks if they have the required permission:

```javascript
// Example: Admin can edit ANY tool in their organization
// even if they don't own it, because they have 'edit:tools' permission
// and the checkOwnershipWithPermission middleware provides override

const canEdit =
    isOwner(userId, toolId) ||
    (hasPermission(userId, 'edit:tools') && isSameOrganization(userId, toolId));
```

### 3.4 Client Scoping Rules

When a user is a member of a client organization (via `client_team_members`):

1. **User Role**: Can only see/edit their own tools, even if other team members exist
2. **Admin Role**: Can see/edit ALL tools created by ANY team member in the organization
3. **Superadmin Role**: Can see/edit ALL tools across ALL organizations

```sql
-- Example query for admin viewing all organization tools
SELECT p.*
FROM projects p
LEFT JOIN client_team_members ctm ON ctm.user_id = p.user_id
WHERE (
    p.user_id = $1  -- Own tools
    OR (
        ctm.client_id IN (
            SELECT client_id FROM client_team_members WHERE user_id = $1
        )
        AND $2 = 'admin'  -- User is admin
    )
    OR $2 = 'superadmin'  -- Superadmin sees all
)
ORDER BY p.created_at DESC;
```

---

## 4. Backend Middleware Requirements

### 4.1 Endpoint Security Matrix

Each Prompt Engineer endpoint requires specific middleware in this order:

```javascript
// Standard middleware chain
[authenticate, checkPermission(resource, action), checkOwnership (if applicable)]
```

### 4.2 Detailed Middleware Requirements by Endpoint

#### **POST /api/prompt-engineer/v2/analyze**
```javascript
router.post('/analyze',
    authenticate,
    checkPermission('tools', 'analyze', { audit: true }),
    rateLimit({ max: 10, window: '15min' }),  // Prevent AI abuse
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `analyze:tools`
- **Ownership**: N/A (analysis doesn't require existing tool)
- **Audit**: Yes (AI usage)
- **Rate Limit**: 10 requests/15min

---

#### **POST /api/prompt-engineer/v2/generate**
```javascript
router.post('/generate',
    authenticate,
    checkPermission('tools', 'create', { audit: true }),
    checkSubscriptionLimits('tools_quota'),  // Check if user can create more tools
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `create:tools`
- **Ownership**: N/A (creating new tool)
- **Audit**: Yes (tool creation)
- **Additional**: Check subscription quota

---

#### **GET /api/prompt-engineer/v2/templates**
```javascript
router.get('/templates',
    authenticate,
    checkPermission('templates', 'view'),
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `view:templates`
- **Ownership**: N/A (public resource)
- **Audit**: No

---

#### **GET /api/prompt-engineer/v2/projects/:id**
```javascript
router.get('/projects/:id',
    optionalAuth,  // Public tools don't require auth
    validateUUID('id'),
    checkToolAccess,  // Custom middleware (see below)
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Optional (public tools)
- **Permission**: `view:tools` (if authenticated)
- **Ownership**: Check if private tool
- **Audit**: No

**Custom Middleware:**
```javascript
async function checkToolAccess(req, res, next) {
    const toolId = req.params.id;

    // Get tool details
    const toolResult = await query(
        'SELECT user_id, is_public, client_id FROM projects WHERE id = $1',
        [toolId]
    );

    if (toolResult.rows.length === 0) {
        return res.status(404).json({ error: 'Tool not found' });
    }

    const tool = toolResult.rows[0];

    // Public tools are accessible to everyone
    if (tool.is_public) {
        return next();
    }

    // Private tools require authentication
    if (!req.user) {
        return res.status(401).json({ error: 'Authentication required' });
    }

    // Superadmin bypass
    if (req.user.role === 'superadmin') {
        return next();
    }

    // Check ownership
    if (tool.user_id === req.user.id) {
        return next();
    }

    // Check admin access to organization tools
    if (req.user.role === 'admin') {
        const hasOrgAccess = await query(
            `SELECT 1 FROM client_team_members
             WHERE client_id = $1 AND user_id = $2`,
            [tool.client_id, req.user.id]
        );

        if (hasOrgAccess.rows.length > 0) {
            return next();
        }
    }

    return res.status(403).json({ error: 'Access denied' });
}
```

---

#### **PUT /api/prompt-engineer/v2/projects/:id/optimize**
```javascript
router.put('/projects/:id/optimize',
    authenticate,
    validateUUID('id'),
    checkPermission('tools', 'optimize', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' }),
    rateLimit({ max: 5, window: '15min' }),  // AI optimization is expensive
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `optimize:tools`
- **Ownership**: Yes (with admin override via `edit:tools`)
- **Audit**: Yes (AI usage)
- **Rate Limit**: 5 requests/15min

---

#### **PUT /api/prompt-engineer/v2/projects/:id** (Edit Tool)
```javascript
router.put('/projects/:id',
    authenticate,
    validateUUID('id'),
    checkPermission('tools', 'edit', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' }),
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `edit:tools`
- **Ownership**: Yes (with admin override)
- **Audit**: Yes

---

#### **PUT /api/prompt-engineer/v2/projects/:id/enable** (Enable/Disable)
```javascript
router.put('/projects/:id/enable',
    authenticate,
    validateUUID('id'),
    checkPermission('tools', 'enable', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'enable' }),
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `enable:tools`
- **Ownership**: Yes (with admin override)
- **Audit**: Yes

---

#### **DELETE /api/prompt-engineer/v2/projects/:id**
```javascript
router.delete('/projects/:id',
    authenticate,
    validateUUID('id'),
    checkPermission('tools', 'delete', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'delete' }),
    require2FA,  // Require 2FA for destructive operations if enabled
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `delete:tools`
- **Ownership**: Yes (with admin override)
- **Audit**: Yes (critical operation)
- **Additional**: 2FA if enabled

---

#### **POST /api/prompt-engineer/v2/projects/:id/deploy**
```javascript
router.post('/projects/:id/deploy',
    authenticate,
    validateUUID('id'),
    checkPermission('tools', 'deploy', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'deploy' }),
    checkSubscriptionLimits('deployments_quota'),
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `deploy:tools`
- **Ownership**: Yes (with admin override)
- **Audit**: Yes
- **Additional**: Check deployment quota

---

#### **GET /api/prompt-engineer/v2/analytics/:projectId**
```javascript
router.get('/analytics/:projectId',
    authenticate,
    validateUUID('projectId'),
    checkPermission('analytics', 'view'),
    checkOwnershipWithPermission('project', { resource: 'analytics', action: 'view' }),
    async (req, res) => { /* ... */ }
);
```
- **Auth**: Required
- **Permission**: `view:analytics`
- **Ownership**: Yes (with admin override)
- **Audit**: No

---

### 4.3 Subscription Quota Middleware

```javascript
async function checkSubscriptionLimits(quotaType) {
    return async (req, res, next) => {
        if (req.user.role === 'superadmin') {
            return next();  // Superadmin has no limits
        }

        // Get user's package subscription
        const packageResult = await query(
            `SELECT pf.feature_value
             FROM client_package_subscriptions cps
             JOIN package_features pf ON pf.package_id = cps.package_id
             JOIN module_features mf ON mf.id = pf.feature_id
             WHERE cps.client_id = $1
               AND cps.status = 'active'
               AND mf.slug = $2
             LIMIT 1`,
            [req.user.default_client_id, quotaType]
        );

        if (packageResult.rows.length === 0) {
            return res.status(403).json({
                error: 'Feature not available',
                message: 'Upgrade your subscription to access this feature',
                upgrade_url: '/dashboard/billing'
            });
        }

        const quota = packageResult.rows[0].feature_value;

        // Check if quota is 'unlimited' or numeric
        if (quota === 'unlimited' || quota === true) {
            return next();
        }

        // Check current usage
        const usageResult = await query(
            `SELECT COUNT(*) as count FROM projects WHERE user_id = $1`,
            [req.user.id]
        );

        const currentUsage = parseInt(usageResult.rows[0].count);
        const maxAllowed = parseInt(quota);

        if (currentUsage >= maxAllowed) {
            return res.status(403).json({
                error: 'Quota exceeded',
                message: `You have reached your limit of ${maxAllowed} tools`,
                current_usage: currentUsage,
                max_allowed: maxAllowed,
                upgrade_url: '/dashboard/billing'
            });
        }

        next();
    };
}
```

---

## 5. Frontend Permission Gates

### 5.1 Permission Checking Service

```javascript
// frontend/services/permissionService.js

class PermissionService {
    constructor() {
        this.permissions = null;
        this.user = null;
    }

    /**
     * Initialize permissions on login
     */
    async loadPermissions() {
        try {
            const response = await fetch('/api/auth/me', {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            const data = await response.json();
            this.user = data.user;
            this.permissions = data.permissions || [];

            return this.permissions;
        } catch (error) {
            console.error('Failed to load permissions:', error);
            return [];
        }
    }

    /**
     * Check if user has specific permission
     */
    hasPermission(resource, action) {
        // Superadmin always has all permissions
        if (this.user?.role === 'superadmin') {
            return true;
        }

        if (!this.permissions) {
            return false;
        }

        return this.permissions.some(p =>
            p.resource === resource &&
            (p.action === action || p.action === '*')
        );
    }

    /**
     * Check if user can perform operation on specific tool
     */
    async canAccessTool(toolId, operation) {
        // Get tool details
        const response = await fetch(`/api/prompt-engineer/v2/projects/${toolId}`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
        });

        if (!response.ok) {
            return false;
        }

        const { data: tool } = await response.json();

        // Superadmin bypass
        if (this.user?.role === 'superadmin') {
            return true;
        }

        // Check ownership
        const isOwner = tool.user_id === this.user?.id;

        // Map operation to permission
        const permissionMap = {
            'view': 'view:tools',
            'edit': 'edit:tools',
            'delete': 'delete:tools',
            'deploy': 'deploy:tools',
            'optimize': 'optimize:tools'
        };

        const requiredPermission = permissionMap[operation];
        if (!requiredPermission) {
            return false;
        }

        const [resource, action] = requiredPermission.split(':');

        // Owner with permission OR admin with permission
        return (isOwner && this.hasPermission(resource, action)) ||
               (this.user?.role === 'admin' && this.hasPermission(resource, action));
    }

    /**
     * Get user role
     */
    getRole() {
        return this.user?.role || 'user';
    }

    /**
     * Check if user is admin or superadmin
     */
    isAdmin() {
        return ['admin', 'superadmin'].includes(this.user?.role);
    }

    /**
     * Check if user is superadmin
     */
    isSuperadmin() {
        return this.user?.role === 'superadmin';
    }
}

// Export singleton
export const permissionService = new PermissionService();
```

### 5.2 UI Component Permission Gates

```javascript
// Example: Tool card component with permission-based buttons

async function renderToolCard(tool) {
    const canEdit = await permissionService.canAccessTool(tool.id, 'edit');
    const canDelete = await permissionService.canAccessTool(tool.id, 'delete');
    const canDeploy = await permissionService.canAccessTool(tool.id, 'deploy');
    const canOptimize = permissionService.hasPermission('tools', 'optimize');

    return `
        <div class="tool-card" data-tool-id="${tool.id}">
            <h3>${tool.name}</h3>
            <p>${tool.description}</p>

            <div class="tool-actions">
                <button onclick="viewTool('${tool.id}')">View</button>

                ${canEdit ? `
                    <button onclick="editTool('${tool.id}')">Edit</button>
                ` : ''}

                ${canOptimize && canEdit ? `
                    <button onclick="optimizeTool('${tool.id}')">
                        <i class="icon-ai"></i> Optimize
                    </button>
                ` : ''}

                ${canDeploy ? `
                    <button onclick="deployTool('${tool.id}')" class="btn-primary">
                        Deploy
                    </button>
                ` : ''}

                ${canDelete ? `
                    <button onclick="deleteTool('${tool.id}')" class="btn-danger">
                        Delete
                    </button>
                ` : ''}
            </div>
        </div>
    `;
}
```

### 5.3 Navigation Menu Filtering

```javascript
// Dynamic navigation based on permissions

async function renderDashboardNavigation() {
    const permissions = await permissionService.loadPermissions();

    const navItems = [
        {
            label: 'My Tools',
            icon: 'tools',
            url: '/dashboard/tools',
            permission: { resource: 'tools', action: 'view' }
        },
        {
            label: 'Create Tool',
            icon: 'plus',
            url: '/dashboard/tools/create',
            permission: { resource: 'tools', action: 'create' }
        },
        {
            label: 'Templates',
            icon: 'template',
            url: '/dashboard/templates',
            permission: { resource: 'templates', action: 'view' }
        },
        {
            label: 'Analytics',
            icon: 'chart',
            url: '/dashboard/analytics',
            permission: { resource: 'analytics', action: 'view' }
        },
        {
            label: 'Deployments',
            icon: 'rocket',
            url: '/dashboard/deployments',
            permission: { resource: 'tools', action: 'deploy' }
        }
    ];

    // Filter navigation items based on permissions
    const accessibleItems = navItems.filter(item => {
        if (!item.permission) return true;  // Always show items without permission requirements

        return permissionService.hasPermission(
            item.permission.resource,
            item.permission.action
        );
    });

    // Render navigation
    const navHTML = accessibleItems.map(item => `
        <a href="${item.url}" class="nav-item">
            <i class="icon-${item.icon}"></i>
            <span>${item.label}</span>
        </a>
    `).join('');

    document.getElementById('dashboard-nav').innerHTML = navHTML;
}
```

### 5.4 Feature Upgrade Prompts

```javascript
// Show upgrade prompt when user lacks permission

function showUpgradePrompt(featureName, requiredPermission) {
    const modal = `
        <div class="upgrade-modal">
            <div class="modal-content">
                <h2>Unlock ${featureName}</h2>
                <p>This feature requires the <strong>${requiredPermission}</strong> permission.</p>
                <p>Upgrade your subscription to get access to:</p>
                <ul>
                    <li>AI-powered tool optimization</li>
                    <li>Unlimited tool deployments</li>
                    <li>Premium field types</li>
                    <li>Advanced analytics</li>
                </ul>
                <div class="modal-actions">
                    <button onclick="closeModal()" class="btn-secondary">Not Now</button>
                    <a href="/dashboard/billing" class="btn-primary">View Plans</a>
                </div>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modal);
}
```

---

## 6. Audit Logging Requirements

### 6.1 Events to Audit

All tool management operations must be logged to `permission_audit_log` table:

| **Event** | **Severity** | **Always Log?** | **Additional Metadata** |
|----------|-------------|----------------|------------------------|
| Tool created | INFO | Yes | tool_id, tool_name, template_used |
| Tool edited | INFO | Yes | tool_id, fields_changed[], prompts_modified |
| Tool deleted | CRITICAL | Yes | tool_id, tool_name, deployment_status |
| Tool deployed | WARNING | Yes | tool_id, deployment_url, ssl_enabled |
| Tool accessed (failed) | WARNING | Yes | tool_id, reason, user_id |
| Permission denied | WARNING | Yes | requested_permission, user_role |
| AI analysis used | INFO | Yes | tokens_used, cost_estimate |
| AI optimization used | INFO | Yes | tokens_used, cost_estimate |
| Export performed | INFO | Yes | tool_id, export_format |
| Superadmin override | WARNING | Yes | original_owner, action_taken |

### 6.2 Audit Log Implementation

**Already implemented in permissions middleware** (`/opt/prompt-machine/api/src/middleware/permissions.js`):

```javascript
// Permission check automatically logs to permission_audit_log
await this.logPermissionCheck(
    userId,
    resource,
    action,
    granted,
    checkType,
    req
);
```

**Additional audit logging for sensitive operations:**

```javascript
// Example: Audit tool deletion
async function deleteTool(req, res) {
    const toolId = req.params.id;
    const userId = req.user.id;

    // Get tool details before deletion
    const toolResult = await query(
        'SELECT name, user_id, client_id FROM projects WHERE id = $1',
        [toolId]
    );

    const tool = toolResult.rows[0];

    // Perform deletion
    await query('DELETE FROM projects WHERE id = $1', [toolId]);

    // Audit log
    await query(
        `INSERT INTO audit_logs (
            user_id, action, resource_type, resource_id,
            severity, metadata, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [
            userId,
            'tool_deleted',
            'project',
            toolId,
            'critical',
            JSON.stringify({
                tool_name: tool.name,
                original_owner: tool.user_id,
                deleted_by: userId,
                is_superadmin_override: tool.user_id !== userId,
                client_id: tool.client_id,
                timestamp: new Date().toISOString()
            })
        ]
    );

    res.json({ success: true, message: 'Tool deleted successfully' });
}
```

### 6.3 Audit Log Queries

**View recent permission denials:**
```sql
SELECT
    pal.*,
    u.email as user_email,
    u.role as user_role
FROM permission_audit_log pal
JOIN users u ON u.id = pal.user_id
WHERE pal.granted = false
ORDER BY pal.created_at DESC
LIMIT 50;
```

**View superadmin overrides:**
```sql
SELECT
    al.*,
    u.email as admin_email,
    (al.metadata->>'original_owner')::uuid as original_owner_id
FROM audit_logs al
JOIN users u ON u.id = al.user_id
WHERE al.metadata->>'is_superadmin_override' = 'true'
ORDER BY al.created_at DESC;
```

---

## 7. Multi-Tenancy Considerations

### 7.1 Client Scoping

When a user belongs to a client organization (B2B customer):

1. **Tool Visibility**:
   - Users see ONLY their own tools
   - Admins see ALL tools created by team members in their organization
   - Superadmins see ALL tools across ALL organizations

2. **Permission Inheritance**:
   - Client-level permissions override global role permissions
   - Configured via `role_permissions.client_id` column
   - Example: Client A's admins have `delete:tools`, but Client B's admins don't

3. **Resource Isolation**:
   - All queries MUST filter by `client_id` when applicable
   - Prevent cross-client data leakage

```javascript
// Example: Get tools for current user (client-aware)
async function getUserTools(userId, userRole, clientId) {
    let query = `
        SELECT p.*
        FROM projects p
        WHERE 1=1
    `;

    const params = [userId];

    if (userRole === 'superadmin') {
        // Superadmin sees everything
        query += ` ORDER BY p.created_at DESC`;
    } else if (userRole === 'admin' && clientId) {
        // Admin sees all tools in their organization
        query += ` AND (
            p.user_id = $1
            OR p.client_id = $2
            OR p.user_id IN (
                SELECT user_id FROM client_team_members WHERE client_id = $2
            )
        )`;
        params.push(clientId);
    } else {
        // Regular user sees only their own tools
        query += ` AND p.user_id = $1`;
    }

    query += ` ORDER BY p.created_at DESC`;

    return db.query(query, params);
}
```

### 7.2 Shared Tools Within Organization

**Future Feature**: Allow teams to share tools within their organization.

```sql
-- Add sharing support to projects table
ALTER TABLE projects ADD COLUMN shared_with_team BOOLEAN DEFAULT false;

-- Permission check with team sharing
SELECT p.*
FROM projects p
WHERE (
    p.user_id = $1  -- Owned by user
    OR (
        p.shared_with_team = true
        AND p.client_id IN (
            SELECT client_id FROM client_team_members WHERE user_id = $1
        )
    )
    OR $2 = 'admin'  -- Admin override
    OR $2 = 'superadmin'  -- Superadmin override
);
```

---

## 8. Security Best Practices

### 8.1 Defense in Depth

1. **Frontend Permission Gates**: Hide UI elements users can't access (UX)
2. **Backend Permission Checks**: Always validate on server (SECURITY)
3. **Database Constraints**: Enforce ownership via foreign keys
4. **Audit Logging**: Track all access attempts

**NEVER rely on frontend alone** - always validate permissions server-side.

### 8.2 Fail Secure

```javascript
// CORRECT: Deny by default
async function checkPermission(userId, resource, action) {
    try {
        const hasAccess = await hasPermission(userId, resource, action);
        return hasAccess === true;  // Explicit true check
    } catch (error) {
        logger.error('Permission check failed:', error);
        return false;  // Fail secure: deny access on error
    }
}

// WRONG: Fail open (security vulnerability)
async function checkPermissionWrong(userId, resource, action) {
    try {
        return await hasPermission(userId, resource, action);
    } catch (error) {
        return true;  // DANGEROUS: grants access on error
    }
}
```

### 8.3 Principle of Least Privilege

- Grant minimum permissions necessary
- Use permission overrides sparingly
- Regularly audit permission assignments
- Remove unused permissions

### 8.4 Session Security

**Invalidate sessions on permission changes:**

```javascript
// When user's role or permissions change
async function updateUserRole(userId, newRole) {
    await transaction(async (client) => {
        // Update role
        await client.query(
            'UPDATE users SET role = $1 WHERE id = $2',
            [newRole, userId]
        );

        // Clear permission cache
        await permissionMiddleware.clearUserPermissionCache(userId);

        // Optionally: Invalidate all user sessions
        await client.query(
            'DELETE FROM sessions WHERE user_id = $1',
            [userId]
        );
    });
}
```

### 8.5 Input Validation

Always validate:
- UUID format for IDs
- Permission names match defined permissions
- Resource types are valid
- Actions are allowed for resource

```javascript
// Example validation
const VALID_RESOURCES = ['tools', 'templates', 'analytics', 'users'];
const VALID_ACTIONS = ['view', 'create', 'edit', 'delete', 'deploy'];

function validatePermission(resource, action) {
    if (!VALID_RESOURCES.includes(resource)) {
        throw new Error(`Invalid resource: ${resource}`);
    }
    if (!VALID_ACTIONS.includes(action)) {
        throw new Error(`Invalid action: ${action}`);
    }
}
```

### 8.6 Rate Limiting for AI Operations

AI-powered operations (analyze, optimize) consume resources and cost money:

```javascript
const aiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,  // 15 minutes
    max: 10,  // 10 requests per window
    keyGenerator: (req) => req.user.id,
    handler: (req, res) => {
        res.status(429).json({
            error: 'Rate limit exceeded',
            message: 'You can only perform 10 AI operations per 15 minutes',
            retry_after: '15 minutes'
        });
    }
});

router.post('/analyze', authenticate, aiRateLimiter, async (req, res) => {
    // ... AI analysis logic
});
```

---

## 9. Implementation Checklist

### 9.1 Backend Tasks

- [ ] Add new permissions to database (`analyze:tools`, `optimize:tools`, etc.)
- [ ] Assign default permissions to roles (user, admin, superadmin)
- [ ] Update all Prompt Engineer route handlers with permission middleware
- [ ] Implement `checkSubscriptionLimits` middleware
- [ ] Implement `checkToolAccess` middleware for public/private tools
- [ ] Add audit logging to all destructive operations (delete, deploy)
- [ ] Implement rate limiting for AI endpoints
- [ ] Add 2FA requirement for delete operations
- [ ] Update `GET /api/auth/me` to return user permissions array
- [ ] Test ownership checks for cross-client access attempts

### 9.2 Frontend Tasks

- [ ] Create `PermissionService` class
- [ ] Update login flow to fetch and cache user permissions
- [ ] Implement permission gates on all tool management buttons
- [ ] Filter navigation menu based on user permissions
- [ ] Add upgrade prompts for locked features
- [ ] Implement client-side tool access checks before API calls
- [ ] Add loading states for permission-dependent UI
- [ ] Show "Access Denied" messages with upgrade links
- [ ] Test UI with different role/permission combinations
- [ ] Add permission indicators to tool cards (badges, icons)

### 9.3 Database Tasks

- [ ] Run permission migration SQL to add new permissions
- [ ] Verify `permission_audit_log` table exists and has indexes
- [ ] Create `audit_logs` table if not exists for sensitive operations
- [ ] Add indexes for common permission queries
- [ ] Test `user_has_permission()` database function
- [ ] Test `get_user_permissions()` database function
- [ ] Verify client scoping works correctly in queries

### 9.4 Testing Tasks

- [ ] Test superadmin can access all tools
- [ ] Test admin can access organization tools only
- [ ] Test user can access only their own tools
- [ ] Test permission denial generates audit log entry
- [ ] Test public tools are accessible without authentication
- [ ] Test private tools require ownership or admin access
- [ ] Test AI operations respect rate limits
- [ ] Test subscription quota limits prevent over-usage
- [ ] Test 2FA requirement for destructive operations
- [ ] Test cross-client access is blocked correctly
- [ ] Load test with 1000+ tools to verify query performance
- [ ] Test permission cache invalidation on role changes

---

## 10. API Endpoint Security Matrix

### 10.1 Complete Endpoint Overview

| **Endpoint** | **Method** | **Auth** | **Permission(s)** | **Ownership** | **Rate Limit** | **Audit** |
|-------------|-----------|---------|------------------|--------------|---------------|----------|
| `/analyze` | POST | ✅ | `analyze:tools` | N/A | 10/15min | ✅ |
| `/generate` | POST | ✅ | `create:tools` | N/A | Default | ✅ |
| `/templates` | GET | ✅ | `view:templates` | N/A | Default | ❌ |
| `/calculate` | POST | ⚠️ Optional | `use:calculations` | N/A | Default | ❌ |
| `/field-permissions` | GET | ⚠️ Optional | None | N/A | Default | ❌ |
| `/field-permissions/check` | POST | ✅ | `view:tools` | N/A | Default | ❌ |
| `/projects/:id` | GET | ⚠️ Optional | `view:tools` | ✅ (if private) | Default | ❌ |
| `/projects/:id` | PUT | ✅ | `edit:tools` | ✅ | Default | ✅ |
| `/projects/:id` | DELETE | ✅ | `delete:tools` | ✅ | Default | ✅ |
| `/projects/:id/optimize` | PUT | ✅ | `optimize:tools` | ✅ | 5/15min | ✅ |
| `/projects/:id/deploy` | POST | ✅ | `deploy:tools` | ✅ | Default | ✅ |
| `/projects/:id/enable` | PUT | ✅ | `enable:tools` | ✅ | Default | ✅ |
| `/analytics` | GET | ✅ | `view:analytics` | N/A | Default | ❌ |
| `/analytics/:projectId` | GET | ✅ | `view:analytics` | ✅ | Default | ❌ |

**Legend:**
- ✅ = Required
- ⚠️ = Optional (depends on resource visibility)
- ❌ = Not required/applicable

---

## 11. Migration Path from Current Implementation

### 11.1 Current State Analysis

**Current middleware in `/api/src/routes/prompt-engineer-v2.js`:**
- Uses basic `authenticate` middleware
- No permission checks (relies on role-based authorization)
- No ownership verification
- No rate limiting on AI endpoints

**Required Changes:**

1. **Add Permission Middleware** to all endpoints
2. **Add Ownership Checks** where applicable
3. **Add Rate Limiting** to AI operations
4. **Add Audit Logging** to sensitive operations

### 11.2 Step-by-Step Migration

**Step 1: Add New Permissions**
```bash
psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f /opt/prompt-machine/database/migrations/add_pe_permissions.sql
```

**Step 2: Update Route Handlers** (one endpoint at a time)
```javascript
// BEFORE
router.post('/analyze', authenticate, async (req, res) => { ... });

// AFTER
router.post('/analyze',
    authenticate,
    checkPermission('tools', 'analyze', { audit: true }),
    rateLimit({ max: 10, window: '15min' }),
    async (req, res) => { ... }
);
```

**Step 3: Update Frontend** (add permission service)
```javascript
// Load permissions on login
await permissionService.loadPermissions();

// Check before showing UI
if (permissionService.hasPermission('tools', 'optimize')) {
    showOptimizeButton();
}
```

**Step 4: Test Thoroughly**
- Unit tests for permission checks
- Integration tests for ownership validation
- E2E tests for complete workflows

---

## 12. Conclusion

This RBAC security specification provides a comprehensive, granular permission model for the Prompt Engineer v3.5.0 Enhanced Demo system. By implementing these controls, the system will:

1. **Enforce least privilege** - Users only get permissions they need
2. **Support multi-tenancy** - Organizations have isolated tool spaces
3. **Enable audit compliance** - All access attempts are logged
4. **Prevent unauthorized access** - Ownership and permission checks at every level
5. **Scale securely** - Permission caching and efficient queries
6. **Maintain flexibility** - Superadmin can access everything, admins manage organizations

**Key Integration Points:**

- **With Prompt Engineer Architect**: Use this permission model in your route and UI designs
- **With GUI Developer**: Implement frontend permission gates based on this spec
- **With Database Architect**: Ensure queries respect client scoping and ownership rules

**Next Steps:**

1. Review and approve this specification
2. Implement database migrations for new permissions
3. Update backend routes with permission middleware
4. Develop frontend permission service
5. Test thoroughly across all roles and scenarios

---

**Document Status:** Draft for Review
**Authors:** Security RBAC Architect
**Reviewers:** Prompt Engineer Architect, GUI Developer, System Architect
**Approval Required:** System Owner, Security Lead

---

*End of RBAC Security Specification*
