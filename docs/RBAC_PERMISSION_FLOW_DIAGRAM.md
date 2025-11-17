# RBAC Permission Flow Diagrams
## Visual Guide to Permission Checking

**Version:** 1.0.0
**Date:** 2025-10-18

---

## 1. Request Flow Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT REQUEST                           │
│  (Frontend with Authorization: Bearer <token>)                   │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION LAYER                          │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ authenticate() middleware                                 │  │
│  │ - Verify JWT token                                        │  │
│  │ - Get user from database                                  │  │
│  │ - Check user status (active/suspended)                    │  │
│  │ - Attach req.user with role, id, email                    │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                 AUTHORIZATION LAYER (RBAC)                       │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ checkPermission(resource, action, options)                │  │
│  │                                                            │  │
│  │ 1. Check if user.role === 'superadmin' → BYPASS          │  │
│  │                                                            │  │
│  │ 2. Resolve user permissions:                              │  │
│  │    - Check cache (Redis/memory)                           │  │
│  │    - If not cached:                                       │  │
│  │      a. Get role permissions                              │  │
│  │      b. Get user-specific overrides                       │  │
│  │      c. Get package-based permissions                     │  │
│  │      d. Combine and cache                                 │  │
│  │                                                            │  │
│  │ 3. Check if permission exists in user's list              │  │
│  │                                                            │  │
│  │ 4. Log to permission_audit_log                            │  │
│  │                                                            │  │
│  │ 5. Grant/Deny access                                      │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                   ┌─────────┴─────────┐
                   │                   │
              GRANTED               DENIED
                   │                   │
                   ▼                   ▼
        ┌──────────────────┐   ┌──────────────────┐
        │ OWNERSHIP CHECK  │   │ Return 403       │
        │ (if applicable)  │   │ {error: ...}     │
        └────────┬─────────┘   └──────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────────────┐
│              OWNERSHIP VERIFICATION LAYER                        │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ checkOwnershipWithPermission(resourceType, fallback)      │  │
│  │                                                            │  │
│  │ 1. Get resource from database (e.g., project)            │  │
│  │                                                            │  │
│  │ 2. Check if resource.user_id === req.user.id             │  │
│  │    → YES: Grant access (owner)                            │  │
│  │                                                            │  │
│  │ 3. If NOT owner:                                          │  │
│  │    - Check if admin in same organization                  │  │
│  │    - Check if has fallback permission                     │  │
│  │                                                            │  │
│  │ 4. Grant/Deny based on checks                             │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                   ┌─────────┴─────────┐
                   │                   │
              GRANTED               DENIED
                   │                   │
                   ▼                   ▼
        ┌──────────────────┐   ┌──────────────────┐
        │ ROUTE HANDLER    │   │ Return 403       │
        │ Execute logic    │   │ Access denied    │
        │ Return response  │   └──────────────────┘
        └──────────────────┘
```

---

## 2. Permission Resolution Flow

```
┌──────────────────────────────────────────────────────────┐
│ resolveUserPermissions(userId)                           │
└────────────────────────┬─────────────────────────────────┘
                         │
                         ▼
              ┌──────────────────┐
              │ Check Cache?     │
              │ Key: permissions:│
              │      {userId}    │
              └────────┬─────────┘
                       │
             ┌─────────┴─────────┐
             │                   │
           FOUND              NOT FOUND
             │                   │
             ▼                   ▼
    ┌────────────────┐    ┌──────────────────────┐
    │ Return cached  │    │ Query Database       │
    │ permissions    │    │                      │
    └────────────────┘    └──────┬───────────────┘
                                 │
                                 ▼
                  ┌──────────────────────────────┐
                  │ Is user.role = 'superadmin'? │
                  └───────┬──────────────────────┘
                          │
                ┌─────────┴─────────┐
                │                   │
              YES                  NO
                │                   │
                ▼                   ▼
    ┌────────────────────┐   ┌─────────────────────────┐
    │ Return ALL         │   │ Build permission list:  │
    │ permissions        │   │                         │
    │ from database      │   │ 1. Role permissions     │
    │                    │   │    (role_permissions)   │
    │ (Superadmin bypass)│   │                         │
    └────────┬───────────┘   │ 2. User overrides       │
             │               │    (user_permissions)   │
             │               │                         │
             │               │ 3. Package features     │
             │               │    (package_features)   │
             │               │                         │
             │               │ 4. Combine & dedupe     │
             │               └────────┬────────────────┘
             │                        │
             └────────────┬───────────┘
                          │
                          ▼
                ┌──────────────────┐
                │ Cache result for │
                │ 5 minutes        │
                └────────┬─────────┘
                         │
                         ▼
                ┌──────────────────┐
                │ Return permissions│
                │ array            │
                └──────────────────┘
```

---

## 3. Tool Access Decision Tree

```
                    ┌─────────────────────┐
                    │ User requests access│
                    │ to tool (project)   │
                    └──────────┬──────────┘
                               │
                               ▼
                    ┌──────────────────────┐
                    │ Is user authenticated?│
                    └──────────┬─────────────┘
                               │
                     ┌─────────┴─────────┐
                     │                   │
                    NO                  YES
                     │                   │
                     ▼                   ▼
          ┌──────────────────┐    ┌──────────────────┐
          │ Is tool public?  │    │ Is user role =   │
          │                  │    │ 'superadmin'?    │
          └────┬─────────────┘    └────┬─────────────┘
               │                       │
         ┌─────┴─────┐           ┌─────┴─────┐
        YES          NO          YES          NO
         │            │           │            │
         ▼            ▼           ▼            ▼
    ┌────────┐  ┌────────┐  ┌────────┐  ┌──────────────┐
    │ GRANT  │  │ DENY   │  │ GRANT  │  │ Is user owner│
    │ (view  │  │ 401    │  │ (all)  │  │ of tool?     │
    │ only)  │  │        │  │        │  └───────┬──────┘
    └────────┘  └────────┘  └────────┘          │
                                           ┌─────┴─────┐
                                          YES          NO
                                           │            │
                                           ▼            ▼
                                    ┌──────────┐  ┌─────────────────┐
                                    │ Has      │  │ Is user admin in│
                                    │ required │  │ same org?       │
                                    │ permission?│ └────────┬────────┘
                                    └────┬─────┘          │
                                         │          ┌─────┴─────┐
                                   ┌─────┴─────┐  YES          NO
                                  YES          NO   │            │
                                   │            │   ▼            ▼
                                   ▼            ▼  ┌─────┐  ┌────────┐
                              ┌────────┐  ┌────────┐│Has  │  │ DENY  │
                              │ GRANT  │  │ DENY   ││perm?│  │ 403   │
                              │        │  │ 403    │└──┬──┘  └────────┘
                              └────────┘  └────────┘   │
                                                  ┌─────┴─────┐
                                                 YES          NO
                                                  │            │
                                                  ▼            ▼
                                             ┌────────┐  ┌────────┐
                                             │ GRANT  │  │ DENY   │
                                             │        │  │ 403    │
                                             └────────┘  └────────┘
```

---

## 4. Role Permission Assignment Flow

```
┌──────────────────────────────────────────────────────────────┐
│                  PERMISSION SYSTEM                            │
└──────────────────────────────────────────────────────────────┘

┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   PERMISSIONS    │     │ ROLE_PERMISSIONS │     │ USER_PERMISSIONS │
│   (Master List)  │     │   (Role Mapping) │     │   (Overrides)    │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│ id: UUID         │◄────┤ role: VARCHAR    │     │ user_id: UUID    │
│ name: VARCHAR    │     │ permission_id    │────►│ permission_id    │
│ resource: VARCHAR│     │ client_id (opt)  │     │ granted: BOOL    │
│ action: VARCHAR  │     └──────────────────┘     │ client_id (opt)  │
│ description: TEXT│                               │ expires_at: TS   │
│ category: VARCHAR│                               └──────────────────┘
│ is_system: BOOL  │
└──────────────────┘
         │
         │ Defines all available permissions
         │
         ▼
┌──────────────────────────────────────────────────────────────┐
│              PERMISSION TYPES (Examples)                      │
├──────────────────────────────────────────────────────────────┤
│ view:tools        - View AI tools                            │
│ create:tools      - Create new tools                         │
│ edit:tools        - Edit existing tools                      │
│ delete:tools      - Delete tools                             │
│ deploy:tools      - Deploy to production                     │
│ analyze:tools     - AI analysis                              │
│ optimize:tools    - AI optimization                          │
│ enable:tools      - Enable/disable tools                     │
│ view:templates    - View template library                    │
│ create:templates  - Create templates                         │
└──────────────────────────────────────────────────────────────┘

         │
         │ Assigned to roles
         ▼

┌──────────────────────────────────────────────────────────────┐
│                    ROLE ASSIGNMENTS                           │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ SUPERADMIN (Platform Owner)                         │    │
│  ├─────────────────────────────────────────────────────┤    │
│  │ ALL PERMISSIONS (bypasses checks)                   │    │
│  │ - Full platform access                              │    │
│  │ - Can access any tool, any client                   │    │
│  │ - All operations logged                             │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ ADMIN (Organization Administrator)                  │    │
│  ├─────────────────────────────────────────────────────┤    │
│  │ ✓ view:tools (all in org)                          │    │
│  │ ✓ create:tools                                      │    │
│  │ ✓ edit:tools (all in org)                          │    │
│  │ ✓ delete:tools (all in org)                        │    │
│  │ ✓ deploy:tools                                      │    │
│  │ ✓ analyze:tools                                     │    │
│  │ ✓ optimize:tools                                    │    │
│  │ ✓ enable:tools                                      │    │
│  │ ✓ view:templates, create:templates                 │    │
│  │ ✓ view:analytics, export:analytics                 │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ USER (Regular User - Pro Plan)                      │    │
│  ├─────────────────────────────────────────────────────┤    │
│  │ ✓ view:tools (own only)                            │    │
│  │ ✓ create:tools (quota limited)                     │    │
│  │ ✓ edit:tools (own only)                            │    │
│  │ ✓ delete:tools (own only, if Pro)                 │    │
│  │ ✓ deploy:tools (quota limited)                     │    │
│  │ ✓ analyze:tools (if Pro)                           │    │
│  │ ✓ optimize:tools (if Pro)                          │    │
│  │ ✓ enable:tools (own only)                          │    │
│  │ ✓ clone:tools                                       │    │
│  │ ✓ view:templates                                    │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ USER (Regular User - Free Plan)                     │    │
│  ├─────────────────────────────────────────────────────┤    │
│  │ ✓ view:tools (own only)                            │    │
│  │ ✓ create:tools (limited quota)                     │    │
│  │ ✓ edit:tools (own only)                            │    │
│  │ ✓ enable:tools (own only)                          │    │
│  │ ✓ clone:tools                                       │    │
│  │ ✓ view:templates                                    │    │
│  │ ✗ delete:tools                                      │    │
│  │ ✗ deploy:tools                                      │    │
│  │ ✗ analyze:tools                                     │    │
│  │ ✗ optimize:tools                                    │    │
│  └─────────────────────────────────────────────────────┘    │
│                                                               │
└──────────────────────────────────────────────────────────────┘
```

---

## 5. Multi-Tenancy Data Flow

```
┌───────────────────────────────────────────────────────────────┐
│                    MULTI-CLIENT ARCHITECTURE                   │
└───────────────────────────────────────────────────────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  CLIENT A    │     │  CLIENT B    │     │  CLIENT C    │
│  (Org 1)     │     │  (Org 2)     │     │  (Org 3)     │
└──────┬───────┘     └──────┬───────┘     └──────┬───────┘
       │                    │                    │
       ▼                    ▼                    ▼
┌────────────┐       ┌────────────┐       ┌────────────┐
│ Admin A    │       │ Admin B    │       │ Admin C    │
│ Users A1-5 │       │ Users B1-3 │       │ Users C1-8 │
└────┬───────┘       └────┬───────┘       └────┬───────┘
     │                    │                    │
     │  Creates tools     │                    │
     ▼                    ▼                    ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
│ PROJECTS         │ │ PROJECTS         │ │ PROJECTS         │
│ ├─ Tool A1       │ │ ├─ Tool B1       │ │ ├─ Tool C1       │
│ ├─ Tool A2       │ │ ├─ Tool B2       │ │ ├─ Tool C2       │
│ └─ Tool A3       │ │ └─ Tool B3       │ │ ├─ Tool C3       │
│                  │ │                  │ │ └─ Tool C4       │
│ client_id = A    │ │ client_id = B    │ │ client_id = C    │
└──────────────────┘ └──────────────────┘ └──────────────────┘

         │                    │                    │
         │                    │                    │
         └────────────────────┴────────────────────┘
                              │
                              ▼
                ┌─────────────────────────────┐
                │     ACCESS CONTROL          │
                ├─────────────────────────────┤
                │                             │
                │ User A1 can access:         │
                │  ✓ Own tools (user_id)      │
                │  ✗ Tools from Client B/C    │
                │                             │
                │ Admin A can access:         │
                │  ✓ All Client A tools       │
                │  ✗ Tools from Client B/C    │
                │                             │
                │ Superadmin can access:      │
                │  ✓ ALL tools (A, B, C)      │
                │                             │
                └─────────────────────────────┘

SQL Query Pattern for Client Scoping:

SELECT p.*
FROM projects p
WHERE (
    -- User's own tools
    p.user_id = $1
    OR
    -- Admin: all tools in their organization(s)
    (
        $2 = 'admin'
        AND p.client_id IN (
            SELECT client_id
            FROM client_team_members
            WHERE user_id = $1
        )
    )
    OR
    -- Superadmin: all tools
    $2 = 'superadmin'
)
ORDER BY p.created_at DESC;
```

---

## 6. Frontend Permission Check Flow

```
┌──────────────────────────────────────────────────────────────┐
│                   USER INTERFACE LAYER                        │
└──────────────────────────────────────────────────────────────┘

                    ┌──────────────┐
                    │ User logs in │
                    └──────┬───────┘
                           │
                           ▼
              ┌────────────────────────┐
              │ PermissionService      │
              │ .loadPermissions()     │
              └────────┬───────────────┘
                       │
                       ▼
         ┌─────────────────────────────┐
         │ GET /api/auth/me            │
         │                             │
         │ Returns:                    │
         │ {                           │
         │   user: {...},              │
         │   permissions: [            │
         │     {resource, action, name}│
         │   ]                         │
         │ }                           │
         └────────┬────────────────────┘
                  │
                  ▼
      ┌───────────────────────────┐
      │ Store in memory cache     │
      │ permissionService.        │
      │   permissions = [...]     │
      └────────┬──────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────────┐
│                    UI RENDERING                               │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌────────────────────────────────────────────────────┐     │
│  │ Tool List Page                                     │     │
│  ├────────────────────────────────────────────────────┤     │
│  │                                                     │     │
│  │  if (hasPermission('tools', 'create')) {           │     │
│  │    showCreateButton();                             │     │
│  │  }                                                  │     │
│  │                                                     │     │
│  │  tools.forEach(tool => {                           │     │
│  │    showViewButton();  // Always visible            │     │
│  │                                                     │     │
│  │    if (canAccessTool(tool.id, 'edit')) {           │     │
│  │      showEditButton();                             │     │
│  │    }                                                │     │
│  │                                                     │     │
│  │    if (canAccessTool(tool.id, 'delete')) {         │     │
│  │      showDeleteButton();                           │     │
│  │    }                                                │     │
│  │                                                     │     │
│  │    if (hasPermission('tools', 'optimize')) {       │     │
│  │      showOptimizeButton();                         │     │
│  │    } else {                                         │     │
│  │      showUpgradePrompt('AI Optimization');         │     │
│  │    }                                                │     │
│  │  });                                                │     │
│  └────────────────────────────────────────────────────┘     │
│                                                               │
│  ┌────────────────────────────────────────────────────┐     │
│  │ Navigation Menu                                    │     │
│  ├────────────────────────────────────────────────────┤     │
│  │                                                     │     │
│  │  navItems                                          │     │
│  │    .filter(item =>                                 │     │
│  │      !item.permission ||                           │     │
│  │      hasPermission(item.permission.resource,       │     │
│  │                    item.permission.action)         │     │
│  │    )                                                │     │
│  │    .map(item => renderNavItem(item))               │     │
│  │                                                     │     │
│  └────────────────────────────────────────────────────┘     │
│                                                               │
└──────────────────────────────────────────────────────────────┘

         │
         │ User clicks action button
         ▼

┌──────────────────────────────────────────────────────────────┐
│                  API REQUEST WITH TOKEN                       │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  fetch('/api/prompt-engineer/v2/projects/:id', {             │
│    method: 'PUT',                                             │
│    headers: {                                                 │
│      'Authorization': 'Bearer ' + token,                      │
│      'Content-Type': 'application/json'                       │
│    },                                                         │
│    body: JSON.stringify(updates)                             │
│  })                                                           │
│                                                               │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
        ┌──────────────────────────────────┐
        │ Backend validates permission     │
        │ (checkPermission middleware)     │
        └──────────────────────────────────┘
```

---

## 7. Audit Trail Flow

```
┌──────────────────────────────────────────────────────────────┐
│                    AUDIT LOGGING SYSTEM                       │
└──────────────────────────────────────────────────────────────┘

Every permission check generates an audit entry:

    ┌─────────────────────────────────────────────┐
    │  Permission Check Triggered                 │
    └─────────────────┬───────────────────────────┘
                      │
                      ▼
    ┌─────────────────────────────────────────────┐
    │  Log to permission_audit_log                │
    ├─────────────────────────────────────────────┤
    │  - user_id                                  │
    │  - permission_name (e.g., 'edit:tools')     │
    │  - resource ('tools')                       │
    │  - action ('edit')                          │
    │  - granted (true/false)                     │
    │  - ip_address                               │
    │  - user_agent                               │
    │  - request_path                             │
    │  - client_id                                │
    │  - metadata (JSONB)                         │
    │  - created_at                               │
    └─────────────────────────────────────────────┘
                      │
                      ▼
    ┌─────────────────────────────────────────────┐
    │  Indexed for fast queries:                  │
    │  - idx_audit_user (user_id)                 │
    │  - idx_audit_created (created_at)           │
    │  - idx_audit_granted (granted)              │
    │  - idx_audit_resource_action (resource,     │
    │                                action)       │
    └─────────────────────────────────────────────┘

Audit Queries:

-- View denied access attempts
SELECT * FROM permission_audit_log
WHERE granted = false
ORDER BY created_at DESC;

-- View specific user's activity
SELECT * FROM permission_audit_log
WHERE user_id = $1
ORDER BY created_at DESC;

-- View superadmin overrides
SELECT * FROM permission_audit_log
WHERE metadata->>'check_type' = 'superadmin'
ORDER BY created_at DESC;
```

---

## 8. Error Handling Flow

```
┌──────────────────────────────────────────────────────────────┐
│                   ERROR SCENARIOS                             │
└──────────────────────────────────────────────────────────────┘

Scenario 1: No Authentication
    Request → authenticate middleware
              ↓
              No token found
              ↓
              Return 401 {error: 'Authentication required'}

Scenario 2: Invalid Token
    Request → authenticate middleware
              ↓
              Token verification fails
              ↓
              Return 401 {error: 'Invalid token'}

Scenario 3: No Permission
    Request → authenticate → checkPermission
                              ↓
                              User has role 'user'
                              ↓
                              Resolve permissions → [view:tools, create:tools]
                              ↓
                              Required: delete:tools
                              ↓
                              NOT FOUND in user's permissions
                              ↓
                              Log to audit (granted=false)
                              ↓
                              Return 403 {
                                error: 'Insufficient permissions',
                                required: 'delete:tools',
                                upgrade_url: '/dashboard/billing'
                              }

Scenario 4: Permission but No Ownership
    Request → authenticate → checkPermission → checkOwnership
                              ↓                  ↓
                              Has permission     Tool.user_id ≠ req.user.id
                              ✓                  ↓
                                                 Is admin in same org?
                                                 ↓
                                                 NO
                                                 ↓
                                                 Return 403 {
                                                   error: 'Access denied',
                                                   message: 'Not authorized'
                                                 }

Scenario 5: Database Error
    Request → authenticate → checkPermission
                              ↓
                              Query database for permissions
                              ↓
                              Database connection fails
                              ↓
                              Catch error, log it
                              ↓
                              Return false (FAIL SECURE)
                              ↓
                              Return 500 {
                                error: 'Authorization error',
                                message: 'Could not verify permissions'
                              }
```

---

## Summary

These diagrams illustrate the complete RBAC permission flow for the Prompt Engineer v3.5.0 Enhanced Demo system, showing:

1. **Request Flow**: How requests pass through authentication and authorization layers
2. **Permission Resolution**: How user permissions are determined and cached
3. **Access Decisions**: Decision tree for tool access based on role and ownership
4. **Role Assignments**: How permissions map to different user roles
5. **Multi-Tenancy**: Client scoping and organization isolation
6. **Frontend Checks**: How UI adapts based on user permissions
7. **Audit Logging**: How all access attempts are tracked
8. **Error Handling**: How different error scenarios are handled

All flows prioritize security with fail-secure patterns and comprehensive audit logging.

---

**Version:** 1.0.0
**Created:** 2025-10-18
**For:** Prompt Machine v4.0.0 RBAC System
