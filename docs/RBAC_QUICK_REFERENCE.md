# RBAC Quick Reference Guide
## Prompt Engineer v3.5.0 Enhanced Demo

**For:** Developers implementing permission-based security
**Version:** 1.0.0
**Date:** 2025-10-18

---

## Quick Permission Check Cheat Sheet

### Backend Permission Checks

```javascript
// Import permission middleware
const { checkPermission, checkOwnershipWithPermission } = require('../middleware/permissions');

// Standard permission check
router.post('/endpoint',
    authenticate,
    checkPermission('resource', 'action', { audit: true }),
    async (req, res) => { /* ... */ }
);

// Permission + ownership check
router.put('/projects/:id',
    authenticate,
    checkPermission('tools', 'edit', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' }),
    async (req, res) => { /* ... */ }
);

// Multiple permissions (OR logic)
const { checkAnyPermission } = require('../middleware/permissions');

router.get('/dashboard',
    authenticate,
    checkAnyPermission([
        { resource: 'tools', action: 'view' },
        { resource: 'analytics', action: 'view' }
    ]),
    async (req, res) => { /* ... */ }
);
```

---

### Frontend Permission Checks

```javascript
// Import permission service
import { permissionService } from '/services/permissionService.js';

// Load permissions on login
await permissionService.loadPermissions();

// Check permission before showing UI
if (permissionService.hasPermission('tools', 'create')) {
    showCreateButton();
}

// Check tool-specific access
const canEdit = await permissionService.canAccessTool(toolId, 'edit');
if (canEdit) {
    enableEditMode();
}

// Check user role
if (permissionService.isAdmin()) {
    showAdminPanel();
}

// Show upgrade prompt
if (!permissionService.hasPermission('tools', 'optimize')) {
    showUpgradePrompt('AI Optimization', 'optimize:tools');
}
```

---

## Permission Naming Convention

### Format
```
<action>:<resource>
```

### Examples
- `view:tools` - View AI tools
- `create:tools` - Create new tools
- `edit:tools` - Edit existing tools
- `delete:tools` - Delete tools
- `analyze:tools` - AI analysis
- `optimize:tools` - AI optimization
- `deploy:tools` - Deploy to production

---

## Role Permission Matrix (Quick View)

| Permission | User (Free) | User (Pro) | Admin | Superadmin |
|-----------|------------|-----------|-------|-----------|
| view:tools | Own | Own | Org | All |
| create:tools | Limited | ✓ | ✓ | ✓ |
| edit:tools | Own | Own | Org | All |
| delete:tools | ✗ | Own | Org | All |
| deploy:tools | ✗ | Limited | ✓ | ✓ |
| analyze:tools | ✗ | ✓ | ✓ | ✓ |
| optimize:tools | ✗ | ✓ | ✓ | ✓ |

**Legend:**
- ✓ = Full access
- ✗ = No access
- Own = Own resources only
- Org = Organization resources
- All = Platform-wide
- Limited = Quota restrictions apply

---

## Common Middleware Patterns

### Pattern 1: Simple Permission Check
```javascript
router.get('/templates',
    authenticate,
    checkPermission('templates', 'view'),
    async (req, res) => { /* ... */ }
);
```

**Use when:**
- No resource ownership required
- Simple permission check
- Public resources with authentication

---

### Pattern 2: Permission + Ownership
```javascript
router.put('/projects/:id',
    authenticate,
    checkPermission('tools', 'edit', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' }),
    async (req, res) => { /* ... */ }
);
```

**Use when:**
- User must own the resource OR be admin
- Editing/deleting resources
- Sensitive operations

---

### Pattern 3: Optional Auth (Public Resources)
```javascript
router.get('/projects/:id',
    optionalAuth,  // User can be null
    async (req, res) => {
        const tool = await getTool(req.params.id);

        // Public tools accessible to all
        if (tool.is_public) {
            return res.json(tool);
        }

        // Private tools require ownership
        if (!req.user || tool.user_id !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        res.json(tool);
    }
);
```

**Use when:**
- Resource can be public or private
- Anonymous access allowed for some resources
- Conditional permission checks

---

### Pattern 4: AI Operations (Rate Limited)
```javascript
const aiRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: (req) => req.user.id
});

router.post('/analyze',
    authenticate,
    checkPermission('tools', 'analyze', { audit: true }),
    aiRateLimiter,
    async (req, res) => { /* ... AI logic */ }
);
```

**Use when:**
- AI/ML operations (expensive)
- Resource-intensive operations
- Preventing abuse

---

### Pattern 5: Destructive Operations (With 2FA)
```javascript
router.delete('/projects/:id',
    authenticate,
    checkPermission('tools', 'delete', { audit: true }),
    checkOwnershipWithPermission('project', { resource: 'tools', action: 'delete' }),
    require2FA,  // Require 2FA if enabled
    async (req, res) => { /* ... delete logic */ }
);
```

**Use when:**
- Permanent deletions
- Sensitive configuration changes
- Financial operations

---

## Database Helper Functions

### Check Permission
```sql
SELECT user_has_permission(
    '00000000-0000-0000-0000-000000000001'::uuid,  -- user_id
    'edit:tools',  -- permission_name
    NULL  -- client_id (optional)
);
-- Returns: true/false
```

### Get All User Permissions
```sql
SELECT * FROM get_user_permissions(
    '00000000-0000-0000-0000-000000000001'::uuid,  -- user_id
    NULL  -- client_id (optional)
);
-- Returns: Table of permission_name, resource, action
```

### Check Tool Access
```sql
SELECT user_can_access_tool(
    '00000000-0000-0000-0000-000000000001'::uuid,  -- user_id
    '00000000-0000-0000-0000-000000000002'::uuid,  -- tool_id
    'edit'  -- action (view/edit/delete/deploy)
);
-- Returns: true/false
```

### Get User's Tools
```sql
SELECT * FROM get_user_tools(
    '00000000-0000-0000-0000-000000000001'::uuid,  -- user_id
    true  -- include_public (optional, default false)
);
-- Returns: Table of accessible tools with access_level
```

---

## Frontend UI Patterns

### Conditional Button Rendering
```javascript
async function renderToolActions(tool) {
    const canEdit = await permissionService.canAccessTool(tool.id, 'edit');
    const canDelete = await permissionService.canAccessTool(tool.id, 'delete');
    const canDeploy = await permissionService.canAccessTool(tool.id, 'deploy');

    return `
        <button onclick="viewTool('${tool.id}')">View</button>

        ${canEdit ? `
            <button onclick="editTool('${tool.id}')">Edit</button>
        ` : ''}

        ${canDeploy ? `
            <button onclick="deployTool('${tool.id}')">Deploy</button>
        ` : ''}

        ${canDelete ? `
            <button onclick="deleteTool('${tool.id}')" class="danger">
                Delete
            </button>
        ` : ''}
    `;
}
```

---

### Feature Lock with Upgrade Prompt
```javascript
async function handleOptimizeClick(toolId) {
    if (!permissionService.hasPermission('tools', 'optimize')) {
        showUpgradeModal({
            feature: 'AI Optimization',
            description: 'Use Claude AI to automatically optimize your tool prompts',
            requiredPlan: 'Pro',
            upgradeUrl: '/dashboard/billing'
        });
        return;
    }

    // User has permission, proceed
    await optimizeTool(toolId);
}
```

---

### Dynamic Navigation
```javascript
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
        permission: { resource: 'tools', action: 'create' },
        badge: 'Pro'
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
        permission: { resource: 'analytics', action: 'view' },
        badge: 'Pro'
    }
];

// Filter based on permissions
const accessibleNav = navItems.filter(item =>
    !item.permission ||
    permissionService.hasPermission(item.permission.resource, item.permission.action)
);
```

---

## Testing Permission Checks

### Backend Unit Test
```javascript
describe('Tool Permissions', () => {
    it('should allow owner to edit tool', async () => {
        const owner = await createUser({ role: 'user' });
        const tool = await createTool({ user_id: owner.id });

        const req = { user: owner, params: { id: tool.id } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
        const next = jest.fn();

        await checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' })(req, res, next);

        expect(next).toHaveBeenCalled();
    });

    it('should deny non-owner from editing tool', async () => {
        const owner = await createUser({ role: 'user' });
        const otherUser = await createUser({ role: 'user' });
        const tool = await createTool({ user_id: owner.id });

        const req = { user: otherUser, params: { id: tool.id } };
        const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
        const next = jest.fn();

        await checkOwnershipWithPermission('project', { resource: 'tools', action: 'edit' })(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });
});
```

---

### Frontend Permission Test
```javascript
describe('PermissionService', () => {
    beforeEach(async () => {
        await permissionService.loadPermissions();
    });

    it('should detect create permission for Pro users', () => {
        // Mock user with Pro subscription
        permissionService.user = { role: 'user', plan: 'pro' };
        permissionService.permissions = [
            { resource: 'tools', action: 'create' },
            { resource: 'tools', action: 'view' }
        ];

        expect(permissionService.hasPermission('tools', 'create')).toBe(true);
    });

    it('should deny optimize permission for free users', () => {
        permissionService.user = { role: 'user', plan: 'free' };
        permissionService.permissions = [
            { resource: 'tools', action: 'view' }
        ];

        expect(permissionService.hasPermission('tools', 'optimize')).toBe(false);
    });
});
```

---

## Common Pitfalls to Avoid

### ❌ Don't: Check role directly
```javascript
// WRONG: Hardcoded role check
if (req.user.role === 'admin') {
    allowAccess();
}
```

### ✅ Do: Check permission
```javascript
// CORRECT: Permission-based check
const hasAccess = await hasPermission(req.user.id, 'tools', 'edit');
if (hasAccess) {
    allowAccess();
}
```

---

### ❌ Don't: Trust frontend alone
```javascript
// WRONG: Only frontend check
<button v-if="canEdit" @click="editTool">Edit</button>
```

### ✅ Do: Validate on backend too
```javascript
// CORRECT: Frontend UX + Backend security
<button v-if="canEdit" @click="editTool">Edit</button>

// Backend endpoint
router.put('/tools/:id',
    authenticate,
    checkPermission('tools', 'edit'),
    checkOwnership('project'),
    editToolHandler
);
```

---

### ❌ Don't: Fail open on errors
```javascript
// WRONG: Grants access on error
async function checkAccess() {
    try {
        return await hasPermission();
    } catch (error) {
        return true;  // DANGEROUS
    }
}
```

### ✅ Do: Fail secure
```javascript
// CORRECT: Denies access on error
async function checkAccess() {
    try {
        return await hasPermission();
    } catch (error) {
        logger.error('Permission check failed:', error);
        return false;  // SAFE
    }
}
```

---

### ❌ Don't: Forget to clear cache
```javascript
// WRONG: Stale permissions
await updateUserRole(userId, 'admin');
// User still has old permissions cached
```

### ✅ Do: Invalidate cache
```javascript
// CORRECT: Clear cache on changes
await updateUserRole(userId, 'admin');
await permissionMiddleware.clearUserPermissionCache(userId);
```

---

## Debugging Permission Issues

### Check User Permissions
```javascript
// Backend
const permissions = await resolveUserPermissions(userId);
console.log('User permissions:', permissions);
```

### Check Specific Permission
```sql
-- Database
SELECT user_has_permission(
    '00000000-0000-0000-0000-000000000001'::uuid,
    'edit:tools',
    NULL
);
```

### View Audit Log
```sql
-- See recent permission checks
SELECT
    pal.*,
    u.email,
    u.role
FROM permission_audit_log pal
JOIN users u ON u.id = pal.user_id
WHERE pal.user_id = '00000000-0000-0000-0000-000000000001'::uuid
ORDER BY pal.created_at DESC
LIMIT 20;
```

### View Denied Requests
```sql
-- See denied access attempts
SELECT
    pal.*,
    u.email,
    u.role
FROM permission_audit_log pal
JOIN users u ON u.id = pal.user_id
WHERE pal.granted = false
ORDER BY pal.created_at DESC
LIMIT 50;
```

---

## Performance Optimization

### Permission Caching
Permissions are cached for 5 minutes in Redis/memory:
- Cache key: `permissions:{userId}`
- TTL: 300 seconds (5 minutes)
- Invalidated on role/permission changes

### Database Query Optimization
Indexes created for common queries:
- `idx_projects_user_id_created` - Tool ownership lookups
- `idx_projects_client_id` - Organization tool queries
- `idx_role_permissions_role_permission` - Permission resolution

### Frontend Optimization
- Load permissions once on login
- Cache in memory for session duration
- Batch permission checks when possible

---

## Support & Documentation

### Full Documentation
- **Security Specification**: `/opt/prompt-machine/docs/RBAC_PROMPT_ENGINEER_SECURITY.md`
- **Migration SQL**: `/opt/prompt-machine/database/migrations/002_add_prompt_engineer_permissions.sql`
- **Permission Middleware**: `/opt/prompt-machine/api/src/middleware/permissions.js`

### Contact
- **Security Issues**: Report to security team immediately
- **Permission Requests**: Submit via admin panel
- **Bug Reports**: Include user ID, permission name, and audit log excerpt

---

**Last Updated:** 2025-10-18
**Version:** 1.0.0
**Maintainer:** Security RBAC Architect
