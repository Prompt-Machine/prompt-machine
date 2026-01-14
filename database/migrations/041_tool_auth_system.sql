-- ============================================
-- Tool-Specific Authentication System
-- Migration: 041_tool_auth_system.sql
-- Date: 2025-12-28
-- Description: Adds tables for tool-specific user authentication,
--              roles, permissions, and data scoping
-- ============================================

-- ============================================
-- 1. TOOL AUTH SETTINGS
-- Per-tool authentication configuration
-- ============================================

CREATE TABLE IF NOT EXISTS tool_auth_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Authentication Mode
    auth_enabled BOOLEAN DEFAULT false,
    auth_mode VARCHAR(30) DEFAULT 'invite_only',  -- 'public', 'invite_only', 'approval_required'

    -- Registration Settings
    allow_self_registration BOOLEAN DEFAULT false,
    registration_requires_approval BOOLEAN DEFAULT false,
    email_verification_required BOOLEAN DEFAULT true,

    -- Session Settings
    session_duration INTEGER DEFAULT 900,  -- 15 minutes for access token
    refresh_token_duration INTEGER DEFAULT 604800,  -- 7 days
    max_sessions_per_user INTEGER DEFAULT 5,

    -- Password Policy
    min_password_length INTEGER DEFAULT 8,
    require_uppercase BOOLEAN DEFAULT true,
    require_numbers BOOLEAN DEFAULT true,
    require_special_chars BOOLEAN DEFAULT false,

    -- Branding
    login_page_title VARCHAR(255),
    login_page_logo_url TEXT,
    custom_css TEXT,
    welcome_message TEXT,

    -- Data Scoping
    data_scope_mode VARCHAR(30) DEFAULT 'shared',  -- 'user', 'shared', 'role_based'

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id)
);

CREATE INDEX idx_tool_auth_settings_tool_id ON tool_auth_settings(tool_id);

-- ============================================
-- 2. TOOL USERS
-- Tool-specific user accounts
-- ============================================

CREATE TABLE IF NOT EXISTS tool_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- User Identity
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(255),
    avatar_url TEXT,

    -- Status
    status VARCHAR(30) DEFAULT 'pending',  -- 'pending', 'active', 'suspended', 'deleted'
    email_verified BOOLEAN DEFAULT false,
    email_verification_token VARCHAR(255),
    email_verification_expires TIMESTAMP,

    -- Password Reset
    password_reset_token VARCHAR(255),
    password_reset_expires TIMESTAMP,

    -- Invitation
    invited_by UUID,  -- References tool_users(id) - added after table creation
    invitation_token VARCHAR(255),
    invitation_expires TIMESTAMP,
    invitation_accepted_at TIMESTAMP,

    -- Session Management
    last_login TIMESTAMP,
    login_count INTEGER DEFAULT 0,
    failed_login_attempts INTEGER DEFAULT 0,
    locked_until TIMESTAMP,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, email)
);

-- Add self-reference for invited_by after table creation
ALTER TABLE tool_users ADD CONSTRAINT fk_tool_users_invited_by
    FOREIGN KEY (invited_by) REFERENCES tool_users(id) ON DELETE SET NULL;

CREATE INDEX idx_tool_users_tool_id ON tool_users(tool_id);
CREATE INDEX idx_tool_users_email ON tool_users(email);
CREATE INDEX idx_tool_users_status ON tool_users(status);
CREATE INDEX idx_tool_users_invitation_token ON tool_users(invitation_token) WHERE invitation_token IS NOT NULL;
CREATE INDEX idx_tool_users_email_verification_token ON tool_users(email_verification_token) WHERE email_verification_token IS NOT NULL;
CREATE INDEX idx_tool_users_password_reset_token ON tool_users(password_reset_token) WHERE password_reset_token IS NOT NULL;

-- ============================================
-- 3. TOOL ROLES
-- Custom roles defined per tool
-- ============================================

CREATE TABLE IF NOT EXISTS tool_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Role Definition
    name VARCHAR(100) NOT NULL,
    display_name VARCHAR(255),
    description TEXT,
    color VARCHAR(7),  -- Hex color for UI
    icon VARCHAR(50),

    -- Hierarchy
    priority INTEGER DEFAULT 0,  -- Higher = more authority
    is_default BOOLEAN DEFAULT false,  -- Assigned to new users
    is_admin BOOLEAN DEFAULT false,  -- Has full tool access

    -- Built-in Roles
    is_system_role BOOLEAN DEFAULT false,  -- Cannot be deleted

    -- Metadata
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, name)
);

CREATE INDEX idx_tool_roles_tool_id ON tool_roles(tool_id);
CREATE INDEX idx_tool_roles_is_default ON tool_roles(tool_id, is_default) WHERE is_default = true;

-- ============================================
-- 4. TOOL PERMISSIONS
-- Granular permissions available per tool
-- ============================================

CREATE TABLE IF NOT EXISTS tool_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Permission Definition
    key VARCHAR(100) NOT NULL,  -- e.g., 'data.read', 'data.write', 'users.manage'
    name VARCHAR(255),
    description TEXT,
    category VARCHAR(50),  -- 'data', 'users', 'settings', 'content', 'tool'

    -- System Permissions (cannot be deleted)
    is_system_permission BOOLEAN DEFAULT false,

    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, key)
);

CREATE INDEX idx_tool_permissions_tool_id ON tool_permissions(tool_id);
CREATE INDEX idx_tool_permissions_category ON tool_permissions(tool_id, category);

-- ============================================
-- 5. TOOL ROLE PERMISSIONS
-- Maps roles to their granted permissions
-- ============================================

CREATE TABLE IF NOT EXISTS tool_role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_id UUID NOT NULL REFERENCES tool_roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES tool_permissions(id) ON DELETE CASCADE,

    -- Scope limitations (for future fine-grained access)
    scope_config JSONB DEFAULT '{}',

    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(role_id, permission_id)
);

CREATE INDEX idx_tool_role_permissions_role_id ON tool_role_permissions(role_id);
CREATE INDEX idx_tool_role_permissions_permission_id ON tool_role_permissions(permission_id);

-- ============================================
-- 6. TOOL USER ROLES
-- Maps users to their assigned roles
-- ============================================

CREATE TABLE IF NOT EXISTS tool_user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_user_id UUID NOT NULL REFERENCES tool_users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES tool_roles(id) ON DELETE CASCADE,

    -- Assignment Info
    assigned_by UUID REFERENCES tool_users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,  -- Optional: temporary role assignment

    UNIQUE(tool_user_id, role_id)
);

CREATE INDEX idx_tool_user_roles_user_id ON tool_user_roles(tool_user_id);
CREATE INDEX idx_tool_user_roles_role_id ON tool_user_roles(role_id);

-- ============================================
-- 7. TOOL SESSIONS
-- Active sessions for tool users
-- ============================================

CREATE TABLE IF NOT EXISTS tool_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_user_id UUID NOT NULL REFERENCES tool_users(id) ON DELETE CASCADE,
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Token Storage (hash of refresh token)
    refresh_token_hash VARCHAR(255) NOT NULL,

    -- Session Info
    user_agent TEXT,
    ip_address INET,
    device_fingerprint VARCHAR(255),

    -- Status
    is_active BOOLEAN DEFAULT true,
    last_activity TIMESTAMP DEFAULT NOW(),

    -- Expiry
    expires_at TIMESTAMP NOT NULL,

    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_tool_sessions_user_id ON tool_sessions(tool_user_id);
CREATE INDEX idx_tool_sessions_tool_id ON tool_sessions(tool_id);
CREATE INDEX idx_tool_sessions_refresh_token ON tool_sessions(refresh_token_hash);
CREATE INDEX idx_tool_sessions_active ON tool_sessions(tool_user_id, is_active) WHERE is_active = true;
CREATE INDEX idx_tool_sessions_expires ON tool_sessions(expires_at) WHERE is_active = true;

-- ============================================
-- 8. TOOL ADMIN LINKS
-- Links PM accounts to tool admin access
-- ============================================

CREATE TABLE IF NOT EXISTS tool_admin_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    pm_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Link Type
    link_type VARCHAR(30) DEFAULT 'owner',  -- 'owner', 'co_admin'

    -- Permissions
    can_manage_users BOOLEAN DEFAULT true,
    can_manage_roles BOOLEAN DEFAULT true,
    can_manage_settings BOOLEAN DEFAULT true,
    can_view_analytics BOOLEAN DEFAULT true,

    created_at TIMESTAMP DEFAULT NOW(),

    UNIQUE(tool_id, pm_user_id)
);

CREATE INDEX idx_tool_admin_links_tool_id ON tool_admin_links(tool_id);
CREATE INDEX idx_tool_admin_links_pm_user_id ON tool_admin_links(pm_user_id);

-- ============================================
-- 9. TOOL REPLICATION REGISTRY
-- Tracks forked/replicated tools
-- ============================================

CREATE TABLE IF NOT EXISTS tool_replication_registry (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Source Tool
    source_tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE SET NULL,

    -- Replicated Tool
    replicated_tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,

    -- Replication Info
    replicated_by UUID NOT NULL REFERENCES users(id),
    replication_type VARCHAR(30) DEFAULT 'fork',  -- 'fork', 'template'

    -- Settings
    inherit_updates BOOLEAN DEFAULT false,

    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_tool_replication_source ON tool_replication_registry(source_tool_id);
CREATE INDEX idx_tool_replication_replicated ON tool_replication_registry(replicated_tool_id);
CREATE INDEX idx_tool_replication_user ON tool_replication_registry(replicated_by);

-- ============================================
-- 10. TOOL AUTH AUDIT LOG
-- Tracks authentication events
-- ============================================

CREATE TABLE IF NOT EXISTS tool_auth_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tool_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    tool_user_id UUID REFERENCES tool_users(id) ON DELETE SET NULL,

    -- Event Details
    event_type VARCHAR(50) NOT NULL,  -- 'login', 'logout', 'register', 'password_reset', 'role_change', etc.
    event_details JSONB DEFAULT '{}',

    -- Request Info
    ip_address INET,
    user_agent TEXT,

    -- Result
    success BOOLEAN DEFAULT true,
    error_message TEXT,

    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_tool_auth_audit_tool_id ON tool_auth_audit_log(tool_id);
CREATE INDEX idx_tool_auth_audit_user_id ON tool_auth_audit_log(tool_user_id);
CREATE INDEX idx_tool_auth_audit_event ON tool_auth_audit_log(event_type);
CREATE INDEX idx_tool_auth_audit_created ON tool_auth_audit_log(created_at);

-- ============================================
-- 11. ADD COLUMNS TO PE25_PROJECTS
-- For replication and public access settings
-- ============================================

ALTER TABLE pe25_projects
    ADD COLUMN IF NOT EXISTS is_public BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_replicable BOOLEAN DEFAULT false,
    ADD COLUMN IF NOT EXISTS public_description TEXT,
    ADD COLUMN IF NOT EXISTS public_features JSONB DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS replication_count INTEGER DEFAULT 0;

-- ============================================
-- 12. HELPER FUNCTIONS
-- ============================================

-- Function to initialize default permissions for a tool
CREATE OR REPLACE FUNCTION init_tool_permissions(p_tool_id INTEGER)
RETURNS void AS $$
BEGIN
    INSERT INTO tool_permissions (tool_id, key, name, description, category, is_system_permission)
    VALUES
        -- Data Permissions
        (p_tool_id, 'data.read', 'Read Data', 'Read tool data', 'data', true),
        (p_tool_id, 'data.write', 'Write Data', 'Create and update data', 'data', true),
        (p_tool_id, 'data.delete', 'Delete Data', 'Delete data records', 'data', true),
        (p_tool_id, 'data.read_all', 'Read All Data', 'Read all users data', 'data', true),

        -- User Permissions
        (p_tool_id, 'users.view', 'View Users', 'View user list', 'users', true),
        (p_tool_id, 'users.invite', 'Invite Users', 'Invite new users', 'users', true),
        (p_tool_id, 'users.manage', 'Manage Users', 'Edit and manage users', 'users', true),
        (p_tool_id, 'users.delete', 'Delete Users', 'Remove users', 'users', true),

        -- Role Permissions
        (p_tool_id, 'roles.view', 'View Roles', 'View role definitions', 'roles', true),
        (p_tool_id, 'roles.manage', 'Manage Roles', 'Create and edit roles', 'roles', true),

        -- Settings Permissions
        (p_tool_id, 'settings.view', 'View Settings', 'View tool settings', 'settings', true),
        (p_tool_id, 'settings.manage', 'Manage Settings', 'Modify tool settings', 'settings', true),

        -- Tool Execution
        (p_tool_id, 'tool.execute', 'Execute Tool', 'Run the tool', 'tool', true),
        (p_tool_id, 'tool.export', 'Export Results', 'Export tool results', 'tool', true)
    ON CONFLICT (tool_id, key) DO NOTHING;
END;
$$ LANGUAGE plpgsql;

-- Function to initialize default roles for a tool
CREATE OR REPLACE FUNCTION init_tool_roles(p_tool_id INTEGER)
RETURNS void AS $$
DECLARE
    v_admin_role_id UUID;
    v_user_role_id UUID;
BEGIN
    -- Create Admin role
    INSERT INTO tool_roles (tool_id, name, display_name, description, priority, is_admin, is_system_role, color)
    VALUES (p_tool_id, 'admin', 'Administrator', 'Full access to all tool features', 100, true, true, '#ef4444')
    ON CONFLICT (tool_id, name) DO NOTHING
    RETURNING id INTO v_admin_role_id;

    -- Create User role
    INSERT INTO tool_roles (tool_id, name, display_name, description, priority, is_default, is_system_role, color)
    VALUES (p_tool_id, 'user', 'User', 'Standard user with basic access', 10, true, true, '#3b82f6')
    ON CONFLICT (tool_id, name) DO NOTHING
    RETURNING id INTO v_user_role_id;

    -- Assign all permissions to admin role
    IF v_admin_role_id IS NOT NULL THEN
        INSERT INTO tool_role_permissions (role_id, permission_id)
        SELECT v_admin_role_id, id FROM tool_permissions WHERE tool_id = p_tool_id
        ON CONFLICT (role_id, permission_id) DO NOTHING;
    END IF;

    -- Assign basic permissions to user role
    IF v_user_role_id IS NOT NULL THEN
        INSERT INTO tool_role_permissions (role_id, permission_id)
        SELECT v_user_role_id, id FROM tool_permissions
        WHERE tool_id = p_tool_id AND key IN ('data.read', 'data.write', 'tool.execute', 'tool.export')
        ON CONFLICT (role_id, permission_id) DO NOTHING;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to enable auth for a tool (initializes everything)
CREATE OR REPLACE FUNCTION enable_tool_auth(p_tool_id INTEGER, p_pm_user_id UUID)
RETURNS UUID AS $$
DECLARE
    v_settings_id UUID;
BEGIN
    -- Create auth settings
    INSERT INTO tool_auth_settings (tool_id, auth_enabled)
    VALUES (p_tool_id, true)
    ON CONFLICT (tool_id) DO UPDATE SET auth_enabled = true, updated_at = NOW()
    RETURNING id INTO v_settings_id;

    -- Initialize permissions
    PERFORM init_tool_permissions(p_tool_id);

    -- Initialize roles
    PERFORM init_tool_roles(p_tool_id);

    -- Link PM user as owner
    INSERT INTO tool_admin_links (tool_id, pm_user_id, link_type)
    VALUES (p_tool_id, p_pm_user_id, 'owner')
    ON CONFLICT (tool_id, pm_user_id) DO NOTHING;

    RETURN v_settings_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get user's effective permissions
CREATE OR REPLACE FUNCTION get_tool_user_permissions(p_tool_user_id UUID)
RETURNS TABLE(permission_key VARCHAR) AS $$
BEGIN
    RETURN QUERY
    SELECT DISTINCT p.key
    FROM tool_permissions p
    JOIN tool_role_permissions rp ON rp.permission_id = p.id
    JOIN tool_user_roles ur ON ur.role_id = rp.role_id
    WHERE ur.tool_user_id = p_tool_user_id
      AND (ur.expires_at IS NULL OR ur.expires_at > NOW());
END;
$$ LANGUAGE plpgsql;

-- Function to check if user has specific permission
CREATE OR REPLACE FUNCTION tool_user_has_permission(p_tool_user_id UUID, p_permission_key VARCHAR)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1
        FROM tool_permissions p
        JOIN tool_role_permissions rp ON rp.permission_id = p.id
        JOIN tool_user_roles ur ON ur.role_id = rp.role_id
        JOIN tool_roles r ON r.id = ur.role_id
        WHERE ur.tool_user_id = p_tool_user_id
          AND (p.key = p_permission_key OR r.is_admin = true)
          AND (ur.expires_at IS NULL OR ur.expires_at > NOW())
    );
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 13. TRIGGERS
-- ============================================

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_tool_auth_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_tool_auth_settings_updated
    BEFORE UPDATE ON tool_auth_settings
    FOR EACH ROW EXECUTE FUNCTION update_tool_auth_timestamp();

CREATE TRIGGER trigger_tool_users_updated
    BEFORE UPDATE ON tool_users
    FOR EACH ROW EXECUTE FUNCTION update_tool_auth_timestamp();

CREATE TRIGGER trigger_tool_roles_updated
    BEFORE UPDATE ON tool_roles
    FOR EACH ROW EXECUTE FUNCTION update_tool_auth_timestamp();

-- ============================================
-- 14. CLEANUP FUNCTION FOR EXPIRED SESSIONS
-- ============================================

CREATE OR REPLACE FUNCTION cleanup_expired_tool_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM tool_sessions
    WHERE expires_at < NOW() OR is_active = false;

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- MIGRATION COMPLETE
-- ============================================

-- Log the migration
DO $$
BEGIN
    RAISE NOTICE 'Migration 041_tool_auth_system.sql completed successfully';
    RAISE NOTICE 'Tables created: tool_auth_settings, tool_users, tool_roles, tool_permissions, tool_role_permissions, tool_user_roles, tool_sessions, tool_admin_links, tool_replication_registry, tool_auth_audit_log';
    RAISE NOTICE 'Functions created: init_tool_permissions, init_tool_roles, enable_tool_auth, get_tool_user_permissions, tool_user_has_permission, cleanup_expired_tool_sessions';
END $$;
