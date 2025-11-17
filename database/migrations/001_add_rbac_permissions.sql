-- Prompt Machine v4.0.0rc - RBAC Permission System Migration
-- Created: 2025-10-18
-- Description: Adds comprehensive role-based access control with granular permissions

-- ============================================================================
-- PERMISSIONS TABLE
-- ============================================================================
-- Stores all available permissions in the system
CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    resource VARCHAR(50) NOT NULL,
    action VARCHAR(50) NOT NULL,
    description TEXT,
    category VARCHAR(50) DEFAULT 'general',
    is_system BOOLEAN DEFAULT false,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add index for faster lookups
CREATE INDEX idx_permissions_resource_action ON permissions(resource, action);
CREATE INDEX idx_permissions_category ON permissions(category);

-- ============================================================================
-- ROLE PERMISSIONS TABLE
-- ============================================================================
-- Maps permissions to roles (user, admin, superadmin)
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role VARCHAR(50) NOT NULL,
    permission_id UUID REFERENCES permissions(id) ON DELETE CASCADE,
    client_id UUID REFERENCES clients(id) ON DELETE CASCADE,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by UUID REFERENCES users(id),
    UNIQUE(role, permission_id, client_id)
);

CREATE INDEX idx_role_permissions_role ON role_permissions(role);
CREATE INDEX idx_role_permissions_client ON role_permissions(client_id);

-- ============================================================================
-- USER PERMISSIONS TABLE
-- ============================================================================
-- User-specific permission overrides (grant or revoke)
CREATE TABLE IF NOT EXISTS user_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    permission_id UUID REFERENCES permissions(id) ON DELETE CASCADE,
    granted BOOLEAN DEFAULT true,
    client_id UUID REFERENCES clients(id) ON DELETE CASCADE,
    granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    granted_by UUID REFERENCES users(id),
    expires_at TIMESTAMP,
    UNIQUE(user_id, permission_id, client_id)
);

CREATE INDEX idx_user_permissions_user ON user_permissions(user_id);
CREATE INDEX idx_user_permissions_client ON user_permissions(client_id);
CREATE INDEX idx_user_permissions_expires ON user_permissions(expires_at);

-- ============================================================================
-- PERMISSION AUDIT LOG TABLE
-- ============================================================================
-- Tracks all permission checks and access attempts
CREATE TABLE IF NOT EXISTS permission_audit_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    permission_name VARCHAR(100),
    resource VARCHAR(50),
    action VARCHAR(50),
    granted BOOLEAN NOT NULL,
    ip_address INET,
    user_agent TEXT,
    request_path TEXT,
    client_id UUID REFERENCES clients(id) ON DELETE SET NULL,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_user ON permission_audit_log(user_id);
CREATE INDEX idx_audit_created ON permission_audit_log(created_at);
CREATE INDEX idx_audit_granted ON permission_audit_log(granted);
CREATE INDEX idx_audit_resource_action ON permission_audit_log(resource, action);

-- ============================================================================
-- INSERT CORE PERMISSIONS
-- ============================================================================
-- System-level permissions (23 core permissions)

INSERT INTO permissions (name, resource, action, description, category, is_system) VALUES
-- Tool Management
('view:tools', 'tools', 'view', 'View AI tools and projects', 'tools', true),
('create:tools', 'tools', 'create', 'Create new AI tools', 'tools', true),
('edit:tools', 'tools', 'edit', 'Edit existing AI tools', 'tools', true),
('delete:tools', 'tools', 'delete', 'Delete AI tools', 'tools', true),
('deploy:tools', 'tools', 'deploy', 'Deploy tools to production', 'tools', true),

-- User Management
('view:users', 'users', 'view', 'View user accounts', 'users', true),
('create:users', 'users', 'create', 'Create new user accounts', 'users', true),
('edit:users', 'users', 'edit', 'Edit user accounts', 'users', true),
('delete:users', 'users', 'delete', 'Delete user accounts', 'users', true),
('manage:permissions', 'users', 'manage_permissions', 'Manage user permissions', 'users', true),

-- Analytics & Reporting
('view:analytics', 'analytics', 'view', 'View analytics and reports', 'analytics', true),
('export:analytics', 'analytics', 'export', 'Export analytics data', 'analytics', true),

-- System Settings
('view:settings', 'settings', 'view', 'View system settings', 'settings', true),
('edit:settings', 'settings', 'edit', 'Edit system settings', 'settings', true),

-- Billing & Subscriptions
('view:billing', 'billing', 'view', 'View billing information', 'billing', true),
('manage:billing', 'billing', 'manage', 'Manage billing and payments', 'billing', true),
('view:subscriptions', 'subscriptions', 'view', 'View subscription plans', 'billing', true),
('manage:subscriptions', 'subscriptions', 'manage', 'Manage subscription plans', 'billing', true),

-- Marketplace
('view:marketplace', 'marketplace', 'view', 'View tool marketplace', 'marketplace', true),
('publish:marketplace', 'marketplace', 'publish', 'Publish tools to marketplace', 'marketplace', true),

-- Support
('view:support', 'support', 'view', 'View support tickets', 'support', true),
('create:support', 'support', 'create', 'Create support tickets', 'support', true),
('manage:support', 'support', 'manage', 'Manage all support tickets', 'support', true)
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- ASSIGN DEFAULT PERMISSIONS TO ROLES
-- ============================================================================

-- Superadmin: ALL permissions (no client restriction)
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'superadmin', id, NULL
FROM permissions
ON CONFLICT DO NOTHING;

-- Admin: Most permissions (client-scoped)
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'admin', id, NULL
FROM permissions
WHERE name IN (
    'view:tools', 'create:tools', 'edit:tools', 'delete:tools', 'deploy:tools',
    'view:users', 'create:users', 'edit:users',
    'view:analytics', 'export:analytics',
    'view:settings',
    'view:billing', 'manage:billing', 'view:subscriptions',
    'view:marketplace', 'publish:marketplace',
    'view:support', 'create:support', 'manage:support'
)
ON CONFLICT DO NOTHING;

-- User: Basic permissions
INSERT INTO role_permissions (role, permission_id, client_id)
SELECT 'user', id, NULL
FROM permissions
WHERE name IN (
    'view:tools', 'create:tools', 'edit:tools',
    'view:analytics',
    'view:billing',
    'view:marketplace',
    'view:support', 'create:support'
)
ON CONFLICT DO NOTHING;

-- ============================================================================
-- CREATE HELPER FUNCTIONS
-- ============================================================================

-- Function to check if user has permission
CREATE OR REPLACE FUNCTION user_has_permission(
    p_user_id UUID,
    p_permission_name VARCHAR(100),
    p_client_id UUID DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    v_user_role VARCHAR(50);
    v_has_permission BOOLEAN;
BEGIN
    -- Get user role
    SELECT role INTO v_user_role FROM users WHERE id = p_user_id;

    -- Superadmin always has all permissions
    IF v_user_role = 'superadmin' THEN
        RETURN true;
    END IF;

    -- Check user-specific override first
    SELECT granted INTO v_has_permission
    FROM user_permissions up
    JOIN permissions p ON up.permission_id = p.id
    WHERE up.user_id = p_user_id
      AND p.name = p_permission_name
      AND (up.client_id = p_client_id OR up.client_id IS NULL)
      AND (up.expires_at IS NULL OR up.expires_at > NOW())
    ORDER BY up.client_id NULLS LAST
    LIMIT 1;

    IF v_has_permission IS NOT NULL THEN
        RETURN v_has_permission;
    END IF;

    -- Check role-based permission
    SELECT true INTO v_has_permission
    FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE rp.role = v_user_role
      AND p.name = p_permission_name
      AND (rp.client_id = p_client_id OR rp.client_id IS NULL)
    LIMIT 1;

    RETURN COALESCE(v_has_permission, false);
END;
$$ LANGUAGE plpgsql;

-- Function to get all permissions for a user
CREATE OR REPLACE FUNCTION get_user_permissions(
    p_user_id UUID,
    p_client_id UUID DEFAULT NULL
) RETURNS TABLE(permission_name VARCHAR(100), resource VARCHAR(50), action VARCHAR(50)) AS $$
DECLARE
    v_user_role VARCHAR(50);
BEGIN
    -- Get user role
    SELECT role INTO v_user_role FROM users WHERE id = p_user_id;

    -- If superadmin, return all permissions
    IF v_user_role = 'superadmin' THEN
        RETURN QUERY
        SELECT p.name, p.resource, p.action
        FROM permissions p
        WHERE p.is_system = true;
    ELSE
        -- Return role permissions plus user overrides
        RETURN QUERY
        WITH role_perms AS (
            SELECT p.name, p.resource, p.action
            FROM role_permissions rp
            JOIN permissions p ON rp.permission_id = p.id
            WHERE rp.role = v_user_role
              AND (rp.client_id = p_client_id OR rp.client_id IS NULL)
        ),
        user_perms AS (
            SELECT p.name, p.resource, p.action, up.granted
            FROM user_permissions up
            JOIN permissions p ON up.permission_id = p.id
            WHERE up.user_id = p_user_id
              AND (up.client_id = p_client_id OR up.client_id IS NULL)
              AND (up.expires_at IS NULL OR up.expires_at > NOW())
        )
        SELECT DISTINCT rp.name, rp.resource, rp.action
        FROM role_perms rp
        WHERE NOT EXISTS (
            SELECT 1 FROM user_perms up
            WHERE up.name = rp.name AND up.granted = false
        )
        UNION
        SELECT up.name, up.resource, up.action
        FROM user_perms up
        WHERE up.granted = true;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- UPDATE TRIGGER FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION update_permissions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER permissions_updated_at
    BEFORE UPDATE ON permissions
    FOR EACH ROW
    EXECUTE FUNCTION update_permissions_updated_at();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE permissions IS 'Stores all available permissions in the system';
COMMENT ON TABLE role_permissions IS 'Maps permissions to roles with optional client scoping';
COMMENT ON TABLE user_permissions IS 'User-specific permission overrides and grants';
COMMENT ON TABLE permission_audit_log IS 'Audit trail of all permission checks and access attempts';

COMMENT ON FUNCTION user_has_permission IS 'Checks if a user has a specific permission, considering role and user-level grants';
COMMENT ON FUNCTION get_user_permissions IS 'Returns all effective permissions for a user';

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================

-- Log migration completion
DO $$
BEGIN
    RAISE NOTICE 'Prompt Machine v4.0.0rc RBAC migration completed successfully';
    RAISE NOTICE 'Created 4 new tables: permissions, role_permissions, user_permissions, permission_audit_log';
    RAISE NOTICE 'Inserted 23 core permissions';
    RAISE NOTICE 'Assigned default permissions to roles: superadmin, admin, user';
END $$;
