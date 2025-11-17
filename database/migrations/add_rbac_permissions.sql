-- ========================================
-- RBAC Permission System Migration
-- Version: 1.0.0
-- Purpose: Add granular permission system to replace hardcoded paths
-- ========================================

-- 1. Create permissions table for defining all possible permissions
CREATE TABLE IF NOT EXISTS permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    resource VARCHAR(100) NOT NULL, -- e.g., 'tools', 'billing', 'users'
    action VARCHAR(50) NOT NULL, -- e.g., 'view', 'create', 'edit', 'delete'
    description TEXT,
    is_system BOOLEAN DEFAULT FALSE, -- System permissions cannot be deleted
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create role_permissions table for assigning permissions to roles
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role VARCHAR(50) NOT NULL, -- References users.role enum
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(role, permission_id)
);

-- 3. Create user_permissions for user-specific permission overrides
CREATE TABLE IF NOT EXISTS user_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    granted BOOLEAN DEFAULT TRUE, -- Can be used to explicitly deny
    granted_by UUID REFERENCES users(id),
    expires_at TIMESTAMP, -- Temporary permissions
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, permission_id)
);

-- 4. Create client_permissions for client-scoped permissions
CREATE TABLE IF NOT EXISTS client_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    applies_to_role VARCHAR(50), -- Optional: limit to specific roles within client
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(client_id, permission_id, applies_to_role)
);

-- 5. Create navigation_items table for dynamic menu generation
CREATE TABLE IF NOT EXISTS navigation_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    parent_id UUID REFERENCES navigation_items(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    icon VARCHAR(50),
    route VARCHAR(255) NOT NULL, -- Dynamic route, e.g., '/dashboard/tools'
    component VARCHAR(100), -- Frontend component to load
    permission_id UUID REFERENCES permissions(id), -- Required permission
    sort_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Create audit_permission_checks for security auditing
CREATE TABLE IF NOT EXISTS audit_permission_checks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id),
    resource VARCHAR(100),
    action VARCHAR(50),
    permission_id UUID REFERENCES permissions(id),
    granted BOOLEAN,
    check_type VARCHAR(50), -- 'role', 'user_override', 'client', 'superadmin'
    ip_address INET,
    user_agent TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX idx_permissions_resource_action ON permissions(resource, action);
CREATE INDEX idx_role_permissions_role ON role_permissions(role);
CREATE INDEX idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX idx_user_permissions_expires ON user_permissions(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_client_permissions_client_id ON client_permissions(client_id);
CREATE INDEX idx_navigation_items_permission ON navigation_items(permission_id);
CREATE INDEX idx_navigation_items_parent ON navigation_items(parent_id);
CREATE INDEX idx_audit_permission_checks_user ON audit_permission_checks(user_id, created_at DESC);

-- Insert core system permissions
INSERT INTO permissions (name, resource, action, description, is_system) VALUES
-- Tool permissions
('tools.view', 'tools', 'view', 'View own tools', true),
('tools.create', 'tools', 'create', 'Create new tools', true),
('tools.edit', 'tools', 'edit', 'Edit own tools', true),
('tools.delete', 'tools', 'delete', 'Delete own tools', true),
('tools.deploy', 'tools', 'deploy', 'Deploy tools to subdomains', true),
('tools.view_all', 'tools', 'view_all', 'View all tools (admin)', true),
('tools.manage_all', 'tools', 'manage_all', 'Manage all tools (admin)', true),

-- Billing permissions
('billing.view', 'billing', 'view', 'View own billing information', true),
('billing.manage', 'billing', 'manage', 'Manage payment methods', true),
('billing.view_all', 'billing', 'view_all', 'View all billing (admin)', true),

-- User management permissions
('users.view_profile', 'users', 'view_profile', 'View own profile', true),
('users.edit_profile', 'users', 'edit_profile', 'Edit own profile', true),
('users.view_all', 'users', 'view_all', 'View all users (admin)', true),
('users.manage_all', 'users', 'manage_all', 'Manage all users (admin)', true),

-- Client management permissions
('clients.view', 'clients', 'view', 'View client information', true),
('clients.manage', 'clients', 'manage', 'Manage client settings', true),
('clients.manage_team', 'clients', 'manage_team', 'Manage client team members', true),

-- Module permissions
('modules.prompt_engineer', 'modules', 'prompt_engineer', 'Access Prompt Engineer module', true),
('modules.marketplace', 'modules', 'marketplace', 'Access Marketplace module', true),
('modules.analytics', 'modules', 'analytics', 'Access Analytics module', true),
('modules.admin', 'modules', 'admin', 'Access Admin module', true),

-- System permissions
('system.settings', 'system', 'settings', 'Manage system settings', true),
('system.packages', 'system', 'packages', 'Manage monetization packages', true),
('system.deployments', 'system', 'deployments', 'Manage all deployments', true);

-- Assign default permissions to roles
-- User role permissions
INSERT INTO role_permissions (role, permission_id)
SELECT 'user', id FROM permissions WHERE name IN (
    'tools.view', 'tools.create', 'tools.edit', 'tools.delete',
    'billing.view', 'billing.manage',
    'users.view_profile', 'users.edit_profile',
    'modules.prompt_engineer', 'modules.marketplace'
);

-- Admin role permissions (includes all user permissions plus admin ones)
INSERT INTO role_permissions (role, permission_id)
SELECT 'admin', id FROM permissions WHERE name IN (
    'tools.view', 'tools.create', 'tools.edit', 'tools.delete', 'tools.view_all', 'tools.manage_all',
    'billing.view', 'billing.manage', 'billing.view_all',
    'users.view_profile', 'users.edit_profile', 'users.view_all', 'users.manage_all',
    'clients.view', 'clients.manage', 'clients.manage_team',
    'modules.prompt_engineer', 'modules.marketplace', 'modules.analytics', 'modules.admin',
    'system.deployments'
);

-- Note: Superadmin bypasses all permission checks in middleware

-- Insert navigation items for dynamic menu
INSERT INTO navigation_items (name, icon, route, component, permission_id, sort_order) VALUES
-- Main navigation
('Dashboard', 'home', '/dashboard', 'Dashboard', NULL, 1),
('My Tools', 'tool', '/dashboard/tools', 'ToolsList', (SELECT id FROM permissions WHERE name = 'tools.view'), 2),
('Create Tool', 'plus-circle', '/dashboard/tools/create', 'CreateTool', (SELECT id FROM permissions WHERE name = 'tools.create'), 3),
('Billing', 'credit-card', '/dashboard/billing', 'Billing', (SELECT id FROM permissions WHERE name = 'billing.view'), 4),
('Profile', 'user', '/dashboard/profile', 'Profile', (SELECT id FROM permissions WHERE name = 'users.view_profile'), 5),

-- Admin navigation
('Admin Panel', 'settings', '/dashboard/admin', 'AdminPanel', (SELECT id FROM permissions WHERE name = 'modules.admin'), 10),
('Manage Users', 'users', '/dashboard/admin/users', 'AdminUsers', (SELECT id FROM permissions WHERE name = 'users.view_all'), 11),
('Manage Tools', 'tool', '/dashboard/admin/tools', 'AdminTools', (SELECT id FROM permissions WHERE name = 'tools.view_all'), 12),
('System Settings', 'sliders', '/dashboard/admin/settings', 'AdminSettings', (SELECT id FROM permissions WHERE name = 'system.settings'), 13);

-- Create function to resolve user permissions
CREATE OR REPLACE FUNCTION get_user_permissions(p_user_id UUID)
RETURNS TABLE(permission_name VARCHAR, resource VARCHAR, action VARCHAR, source VARCHAR) AS $$
BEGIN
    RETURN QUERY
    -- Get permissions from user's role
    SELECT DISTINCT
        p.name,
        p.resource,
        p.action,
        'role'::VARCHAR as source
    FROM users u
    JOIN role_permissions rp ON rp.role = u.role
    JOIN permissions p ON p.id = rp.permission_id
    WHERE u.id = p_user_id

    UNION

    -- Get user-specific permissions
    SELECT DISTINCT
        p.name,
        p.resource,
        p.action,
        'user_override'::VARCHAR as source
    FROM user_permissions up
    JOIN permissions p ON p.id = up.permission_id
    WHERE up.user_id = p_user_id
        AND up.granted = true
        AND (up.expires_at IS NULL OR up.expires_at > NOW())

    UNION

    -- Get client-based permissions
    SELECT DISTINCT
        p.name,
        p.resource,
        p.action,
        'client'::VARCHAR as source
    FROM client_team_members ctm
    JOIN client_permissions cp ON cp.client_id = ctm.client_id
    JOIN permissions p ON p.id = cp.permission_id
    WHERE ctm.user_id = p_user_id
        AND (cp.applies_to_role IS NULL OR cp.applies_to_role = ctm.role);
END;
$$ LANGUAGE plpgsql;

-- Create function to check specific permission
CREATE OR REPLACE FUNCTION check_user_permission(
    p_user_id UUID,
    p_resource VARCHAR,
    p_action VARCHAR
) RETURNS BOOLEAN AS $$
DECLARE
    v_has_permission BOOLEAN := FALSE;
    v_user_role VARCHAR;
BEGIN
    -- Check if user is superadmin (bypass all checks)
    SELECT role INTO v_user_role FROM users WHERE id = p_user_id;
    IF v_user_role = 'superadmin' THEN
        RETURN TRUE;
    END IF;

    -- Check if user has the permission
    SELECT EXISTS(
        SELECT 1
        FROM get_user_permissions(p_user_id)
        WHERE resource = p_resource AND action = p_action
    ) INTO v_has_permission;

    RETURN v_has_permission;
END;
$$ LANGUAGE plpgsql;

-- Add triggers for audit trail
CREATE OR REPLACE FUNCTION log_permission_check() RETURNS TRIGGER AS $$
BEGIN
    -- This would be called from application layer, not database trigger
    -- Included here for reference
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Update triggers
CREATE TRIGGER update_permissions_updated_at BEFORE UPDATE ON permissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_user_permissions_updated_at BEFORE UPDATE ON user_permissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_navigation_items_updated_at BEFORE UPDATE ON navigation_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();