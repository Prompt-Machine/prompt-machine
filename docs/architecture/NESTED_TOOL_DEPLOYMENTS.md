# Nested Tool Deployments (Sub-Tools) Architecture

## Technical Design Document

**Version:** 1.0.0
**Author:** Architecture Team
**Date:** 2026-01-05
**Status:** Draft

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [System Overview](#2-system-overview)
3. [Database Schema](#3-database-schema)
4. [Capability Definitions](#4-capability-definitions)
5. [API Endpoints](#5-api-endpoints)
6. [Routing Architecture](#6-routing-architecture)
7. [Security Model](#7-security-model)
8. [Implementation Guide](#8-implementation-guide)
9. [Use Cases](#9-use-cases)
10. [Migration Strategy](#10-migration-strategy)

---

## 1. Executive Summary

### 1.1 Concept

Nested Tool Deployments enable PE 2.5 first-tier tools to spawn user-created second-tier "sub-tools" that operate under the parent tool's domain path. This creates a two-tier deployment hierarchy:

- **First-Tier Tools (Parent)**: Standard PE 2.5 tools deployed at `{subdomain}.tool.prompt-machine.com`
- **Second-Tier Tools (Sub-Tools)**: User-created instances deployed at `{parent}.tool.prompt-machine.com/{sub-slug}`

### 1.2 Key Benefits

- Users can create personalized instances of generic tools
- Each sub-tool has isolated data storage
- Sub-tools are shareable and can be public or private
- Parent tools gain a new monetization avenue
- No additional SSL certificates required (path-based, not subdomain)

### 1.3 Example Flow

```
1. User visits: dashboard-builder.tool.prompt-machine.com (First-Tier)
2. User (authenticated PM user) creates their custom dashboard
3. System deploys: dashboard-builder.tool.prompt-machine.com/my-sales-dashboard (Second-Tier)
4. Sub-dashboard has its own database tables for user data
5. User can share the link or keep it private
```

---

## 2. System Overview

### 2.1 Architecture Diagram

```
                         ┌─────────────────────────────────────────────────┐
                         │              Nginx Reverse Proxy               │
                         │   *.tool.prompt-machine.com → Express API     │
                         └─────────────────────────────────────────────────┘
                                              │
                                              ▼
                         ┌─────────────────────────────────────────────────┐
                         │              Express Router                     │
                         │  /api/pe2-runtime/execute/:slug                │
                         │  /api/subtool/...                               │
                         └─────────────────────────────────────────────────┘
                                              │
                    ┌─────────────────────────┴─────────────────────────┐
                    │                                                   │
                    ▼                                                   ▼
    ┌───────────────────────────────┐         ┌───────────────────────────────┐
    │     First-Tier Tool Runtime   │         │    Second-Tier Tool Runtime   │
    │   - PE 2.5 Project Execution  │         │   - Sub-deployment Execution  │
    │   - Standard Capabilities     │         │   - Scoped Database Access    │
    │   - Sub-tool Creation API     │         │   - Inherited Capabilities    │
    └───────────────────────────────┘         └───────────────────────────────┘
                    │                                   │
                    └─────────────────────────┬─────────┘
                                              │
                                              ▼
                         ┌─────────────────────────────────────────────────┐
                         │            PostgreSQL Database                  │
                         │   - pe25_sub_deployments                       │
                         │   - sub_tool_data_tables                       │
                         │   - sub_tool_documents                         │
                         │   - sub_tool_settings                          │
                         └─────────────────────────────────────────────────┘
```

### 2.2 Core Components

| Component | Responsibility |
|-----------|---------------|
| SubToolService | Core business logic for sub-tool management |
| SubToolRuntimeHandler | Execution engine for sub-tools |
| SubToolDBHandler | Isolated database operations for sub-tools |
| SubToolRouter | Route resolution for sub-tool paths |
| SubToolCapabilityHandler | Manages sub-tool capabilities |

---

## 3. Database Schema

### 3.1 Migration File: `044_nested_tool_deployments.sql`

```sql
-- =====================================================
-- NESTED TOOL DEPLOYMENTS (SUB-TOOLS) SCHEMA
-- Migration: 044_nested_tool_deployments.sql
-- Description: Schema for second-tier tool deployments
-- =====================================================

-- ======================
-- PE25 SUB DEPLOYMENTS
-- Core table for sub-tool instances
-- ======================
CREATE TABLE IF NOT EXISTS pe25_sub_deployments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Parent relationship
    parent_project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE,
    parent_deployment_id INTEGER NOT NULL REFERENCES pe25_deployments(id) ON DELETE CASCADE,

    -- Creator (must be registered PM user)
    creator_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Sub-tool identification
    slug VARCHAR(100) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,

    -- Configuration
    config JSONB DEFAULT '{}',
    -- Structure: {
    --   theme: { primaryColor, backgroundColor, ... },
    --   branding: { logo, title, ... },
    --   customizations: { ... tool-specific settings ... }
    -- }

    -- Initial data (provided during creation)
    initial_data JSONB DEFAULT '{}',

    -- Visibility & Access
    visibility VARCHAR(20) DEFAULT 'private',  -- private, unlisted, public
    access_password_hash VARCHAR(255),         -- Optional password protection
    allowed_users JSONB DEFAULT '[]',          -- List of user IDs with access

    -- Sharing settings
    is_shareable BOOLEAN DEFAULT true,
    share_token VARCHAR(100),                  -- For unlisted sharing

    -- Feature flags (inherited or overridden from parent)
    features JSONB DEFAULT '{}',
    -- Structure: {
    --   enableDataStorage: true,
    --   enableFileUploads: false,
    --   enableExport: true,
    --   maxDataRows: 1000
    -- }

    -- Usage metrics
    view_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP,

    -- Quotas
    storage_used_bytes BIGINT DEFAULT 0,
    storage_limit_bytes BIGINT DEFAULT 104857600, -- 100MB default
    data_rows_count INTEGER DEFAULT 0,
    data_rows_limit INTEGER DEFAULT 10000,

    -- Status
    status VARCHAR(30) DEFAULT 'active', -- active, suspended, archived, deleted
    suspended_reason TEXT,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    -- Unique slug per parent tool
    CONSTRAINT unique_sub_deployment_slug UNIQUE(parent_deployment_id, slug)
);

-- ======================
-- SUB-TOOL DATA TABLES REGISTRY
-- Tracks custom tables created by sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_data_tables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    creator_user_id UUID REFERENCES users(id),

    -- Table definition
    table_name VARCHAR(150) NOT NULL,       -- Physical table name
    logical_name VARCHAR(100) NOT NULL,     -- Logical name for API
    description TEXT,

    -- Schema
    schema_definition JSONB NOT NULL,
    -- Structure: {
    --   properties: { fieldName: { type, required, default, ... } },
    --   required: ['field1'],
    --   indexes: [{ columns: [], unique: false }]
    -- }

    indexes JSONB DEFAULT '[]',

    -- Scope determines who can access data
    scope VARCHAR(30) DEFAULT 'sub_tool',   -- sub_tool, creator_only, per_visitor

    -- Stats
    row_count INTEGER DEFAULT 0,

    -- Retention policy
    retention_days INTEGER,                  -- NULL = keep forever

    -- Status
    status VARCHAR(30) DEFAULT 'active',

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT unique_sub_tool_table UNIQUE(sub_deployment_id, logical_name)
);

-- ======================
-- SUB-TOOL DOCUMENTS
-- Document/file storage for sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    creator_user_id UUID REFERENCES users(id),

    -- Collection for organization
    collection_name VARCHAR(100) NOT NULL,
    document_key VARCHAR(255),              -- Optional unique key within collection

    -- Document data
    data JSONB NOT NULL,

    -- File attachment (if any)
    file_path VARCHAR(500),
    file_size_bytes BIGINT,
    file_mime_type VARCHAR(100),

    -- Access control
    visibility VARCHAR(20) DEFAULT 'sub_tool', -- sub_tool, creator_only, public

    -- Metadata
    tags JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP,

    CONSTRAINT unique_sub_tool_doc_key UNIQUE(sub_deployment_id, collection_name, document_key)
);

-- ======================
-- SUB-TOOL VISITOR SESSIONS
-- Track visitors and their session data
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_visitor_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,

    -- Visitor identification
    visitor_token VARCHAR(100) NOT NULL,     -- Anonymous visitor token (cookie)
    user_id UUID REFERENCES users(id),       -- PM user if logged in

    -- Session data
    session_data JSONB DEFAULT '{}',

    -- Access info
    ip_address INET,
    user_agent TEXT,

    -- Timestamps
    first_visit_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_visit_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    expires_at TIMESTAMP WITH TIME ZONE,

    CONSTRAINT unique_visitor_session UNIQUE(sub_deployment_id, visitor_token)
);

-- ======================
-- SUB-TOOL ACCESS LOG
-- Audit trail for sub-tool access
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_access_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id),
    visitor_token VARCHAR(100),

    -- Action
    action VARCHAR(50) NOT NULL,             -- view, execute, data_read, data_write, export

    -- Details
    details JSONB DEFAULT '{}',

    -- Request info
    ip_address INET,
    user_agent TEXT,

    -- Timestamp
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ======================
-- SUB-TOOL CAPABILITIES
-- Capabilities granted to specific sub-tools
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_capabilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    capability_key VARCHAR(100) NOT NULL,

    -- Inherited from parent or specifically granted
    inheritance_type VARCHAR(20) DEFAULT 'inherited', -- inherited, granted, denied

    -- Custom configuration for this sub-tool
    custom_config JSONB DEFAULT '{}',

    -- Rate limits specific to this sub-tool
    rate_limit_override VARCHAR(50),

    -- Usage tracking
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP,

    -- Status
    status VARCHAR(30) DEFAULT 'active',

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

    CONSTRAINT unique_sub_tool_capability UNIQUE(sub_deployment_id, capability_key)
);

-- ======================
-- SUB-TOOL USAGE TRACKING
-- Track capability usage per sub-tool
-- ======================
CREATE TABLE IF NOT EXISTS sub_tool_usage (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- References
    sub_deployment_id UUID NOT NULL REFERENCES pe25_sub_deployments(id) ON DELETE CASCADE,
    capability_key VARCHAR(100),

    -- Usage period
    period_start TIMESTAMP NOT NULL,
    period_type VARCHAR(20) NOT NULL,        -- hourly, daily, monthly

    -- Counts
    request_count INTEGER DEFAULT 0,
    data_reads INTEGER DEFAULT 0,
    data_writes INTEGER DEFAULT 0,
    storage_delta_bytes BIGINT DEFAULT 0,

    -- Metadata
    last_request_at TIMESTAMP,

    CONSTRAINT unique_sub_tool_usage UNIQUE(sub_deployment_id, capability_key, period_start, period_type)
);

-- ======================
-- PARENT TOOL SUB-DEPLOYMENT SETTINGS
-- Configuration for parent tools enabling sub-deployments
-- ======================
CREATE TABLE IF NOT EXISTS parent_tool_subtool_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Reference to parent project
    project_id INTEGER NOT NULL REFERENCES pe25_projects(id) ON DELETE CASCADE UNIQUE,

    -- Enable/disable sub-deployments
    subtool_enabled BOOLEAN DEFAULT false,

    -- Creation permissions
    creation_mode VARCHAR(30) DEFAULT 'registered', -- registered, invited, admin_only
    invited_users JSONB DEFAULT '[]',                -- List of user emails/IDs

    -- Default settings for new sub-tools
    default_visibility VARCHAR(20) DEFAULT 'private',
    default_features JSONB DEFAULT '{
        "enableDataStorage": true,
        "enableFileUploads": false,
        "enableExport": true,
        "maxDataRows": 1000
    }',

    -- Quotas per sub-tool
    max_sub_tools_per_user INTEGER DEFAULT 5,
    default_storage_limit_bytes BIGINT DEFAULT 104857600, -- 100MB
    default_data_rows_limit INTEGER DEFAULT 10000,

    -- Total limits for this parent tool
    max_total_sub_tools INTEGER DEFAULT 1000,
    total_storage_limit_bytes BIGINT DEFAULT 10737418240, -- 10GB

    -- Customization schema (what users can customize)
    customization_schema JSONB DEFAULT '{}',
    -- Structure: {
    --   allowedFields: ['theme.primaryColor', 'branding.title'],
    --   requiredFields: ['name'],
    --   customFields: [{ name, type, label, options, default }]
    -- }

    -- Sub-tool template/schema
    sub_tool_schema JSONB DEFAULT '{}',
    -- Structure: {
    --   tables: [{ name, schema, autoCreate: true }],
    --   documents: [{ collection, schema }],
    --   capabilities: ['db.query.read', 'db.query.write']
    -- }

    -- Monetization for sub-tools
    monetization_enabled BOOLEAN DEFAULT false,
    monetization_config JSONB DEFAULT '{}',
    -- Structure: {
    --   model: 'free' | 'freemium' | 'premium',
    --   free_limit: 3,
    --   price_per_subtool: 0,
    --   features_by_tier: { free: [...], premium: [...] }
    -- }

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ======================
-- INDEXES FOR PERFORMANCE
-- ======================

-- Sub-deployments
CREATE INDEX IF NOT EXISTS idx_sub_deployments_parent ON pe25_sub_deployments(parent_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_creator ON pe25_sub_deployments(creator_user_id);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_slug ON pe25_sub_deployments(parent_deployment_id, slug);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_status ON pe25_sub_deployments(status);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_visibility ON pe25_sub_deployments(visibility);
CREATE INDEX IF NOT EXISTS idx_sub_deployments_created ON pe25_sub_deployments(created_at DESC);

-- Sub-tool data tables
CREATE INDEX IF NOT EXISTS idx_sub_tool_tables_deployment ON sub_tool_data_tables(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_tables_name ON sub_tool_data_tables(table_name);

-- Sub-tool documents
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_deployment ON sub_tool_documents(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_collection ON sub_tool_documents(sub_deployment_id, collection_name);
CREATE INDEX IF NOT EXISTS idx_sub_tool_docs_key ON sub_tool_documents(sub_deployment_id, document_key);

-- Visitor sessions
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_deployment ON sub_tool_visitor_sessions(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_token ON sub_tool_visitor_sessions(visitor_token);
CREATE INDEX IF NOT EXISTS idx_visitor_sessions_user ON sub_tool_visitor_sessions(user_id);

-- Access log
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_deployment ON sub_tool_access_log(sub_deployment_id);
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_created ON sub_tool_access_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_tool_access_user ON sub_tool_access_log(user_id);

-- Capabilities
CREATE INDEX IF NOT EXISTS idx_sub_tool_caps_deployment ON sub_tool_capabilities(sub_deployment_id);

-- Usage
CREATE INDEX IF NOT EXISTS idx_sub_tool_usage_lookup ON sub_tool_usage(sub_deployment_id, period_start);

-- ======================
-- TRIGGERS
-- ======================

-- Update timestamp trigger
CREATE OR REPLACE FUNCTION update_sub_tool_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS sub_deployments_updated_at ON pe25_sub_deployments;
CREATE TRIGGER sub_deployments_updated_at
    BEFORE UPDATE ON pe25_sub_deployments
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

DROP TRIGGER IF EXISTS sub_tool_docs_updated_at ON sub_tool_documents;
CREATE TRIGGER sub_tool_docs_updated_at
    BEFORE UPDATE ON sub_tool_documents
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

DROP TRIGGER IF EXISTS parent_subtool_settings_updated_at ON parent_tool_subtool_settings;
CREATE TRIGGER parent_subtool_settings_updated_at
    BEFORE UPDATE ON parent_tool_subtool_settings
    FOR EACH ROW EXECUTE FUNCTION update_sub_tool_updated_at();

-- ======================
-- HELPER FUNCTIONS
-- ======================

-- Generate unique slug for sub-deployment
CREATE OR REPLACE FUNCTION generate_sub_tool_slug(
    p_parent_deployment_id INTEGER,
    p_base_name VARCHAR
) RETURNS VARCHAR AS $$
DECLARE
    v_slug VARCHAR(100);
    v_counter INTEGER := 0;
    v_base_slug VARCHAR(100);
BEGIN
    -- Create base slug from name
    v_base_slug := lower(regexp_replace(
        regexp_replace(p_base_name, '[^a-zA-Z0-9\s-]', '', 'g'),
        '\s+', '-', 'g'
    ));
    v_base_slug := substring(v_base_slug, 1, 80);

    v_slug := v_base_slug;

    -- Check for uniqueness and add counter if needed
    WHILE EXISTS (
        SELECT 1 FROM pe25_sub_deployments
        WHERE parent_deployment_id = p_parent_deployment_id AND slug = v_slug
    ) LOOP
        v_counter := v_counter + 1;
        v_slug := v_base_slug || '-' || v_counter;
    END LOOP;

    RETURN v_slug;
END;
$$ LANGUAGE plpgsql;

-- Get physical table name for sub-tool
CREATE OR REPLACE FUNCTION get_sub_tool_table_name(
    p_sub_deployment_id UUID,
    p_logical_name VARCHAR
) RETURNS VARCHAR AS $$
DECLARE
    v_table_name VARCHAR;
BEGIN
    SELECT table_name INTO v_table_name
    FROM sub_tool_data_tables
    WHERE sub_deployment_id = p_sub_deployment_id
      AND logical_name = p_logical_name
      AND status = 'active';

    RETURN v_table_name;
END;
$$ LANGUAGE plpgsql;

-- Check if user has access to sub-tool
CREATE OR REPLACE FUNCTION check_sub_tool_access(
    p_sub_deployment_id UUID,
    p_user_id UUID DEFAULT NULL,
    p_visitor_token VARCHAR DEFAULT NULL
) RETURNS BOOLEAN AS $$
DECLARE
    v_sub_tool RECORD;
BEGIN
    SELECT visibility, creator_user_id, allowed_users
    INTO v_sub_tool
    FROM pe25_sub_deployments
    WHERE id = p_sub_deployment_id AND status = 'active';

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    -- Public sub-tools are accessible to everyone
    IF v_sub_tool.visibility = 'public' THEN
        RETURN TRUE;
    END IF;

    -- Creator always has access
    IF p_user_id IS NOT NULL AND v_sub_tool.creator_user_id = p_user_id THEN
        RETURN TRUE;
    END IF;

    -- Check allowed users list
    IF p_user_id IS NOT NULL AND v_sub_tool.allowed_users ? p_user_id::TEXT THEN
        RETURN TRUE;
    END IF;

    -- Unlisted requires valid visitor token or user
    IF v_sub_tool.visibility = 'unlisted' THEN
        RETURN p_visitor_token IS NOT NULL OR p_user_id IS NOT NULL;
    END IF;

    -- Private requires explicit access
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql;

-- ======================
-- LOG MIGRATION
-- ======================
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_044_nested_tool_deployments', 'completed', 'string', 'Nested tool deployments schema created')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();

-- ======================
-- COMPLETION MESSAGE
-- ======================
DO $$
BEGIN
    RAISE NOTICE 'Nested Tool Deployments Schema Created Successfully!';
    RAISE NOTICE 'Tables: pe25_sub_deployments, sub_tool_data_tables, sub_tool_documents,';
    RAISE NOTICE '        sub_tool_visitor_sessions, sub_tool_access_log, sub_tool_capabilities,';
    RAISE NOTICE '        sub_tool_usage, parent_tool_subtool_settings';
END $$;
```

---

## 4. Capability Definitions

### 4.1 New Capabilities for Sub-Tool System

```sql
-- Insert into capability_categories (if not exists)
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('subtool', 'Sub-Tool Management', 'Create and manage nested tool deployments', 'layers', 18)
ON CONFLICT (key) DO NOTHING;

-- Insert capabilities for sub-tool system
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
-- Sub-tool creation & management
(
    'subtool.create',
    'subtool',
    'Create Sub-Deployment',
    'Create a new sub-tool deployment under this parent tool',
    'medium',
    true,
    '10/hour',
    'free',
    'internal',
    '{"requires_auth": true}'
),
(
    'subtool.configure',
    'subtool',
    'Configure Sub-Deployment',
    'Update settings and configuration of a sub-tool',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.delete',
    'subtool',
    'Delete Sub-Deployment',
    'Permanently delete a sub-tool and all its data',
    'medium',
    true,
    '5/hour',
    'free',
    'internal',
    '{"requires_confirm": true}'
),
(
    'subtool.list',
    'subtool',
    'List Sub-Deployments',
    'List all sub-tools created by a user',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),

-- Sub-tool database operations
(
    'subtool.db.create',
    'subtool',
    'Create Sub-Tool Table',
    'Create a database table for sub-tool data storage',
    'medium',
    true,
    '5/hour',
    'free',
    'internal',
    '{"max_tables": 5}'
),
(
    'subtool.db.read',
    'subtool',
    'Read Sub-Tool Data',
    'Query data from sub-tool tables',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.db.write',
    'subtool',
    'Write Sub-Tool Data',
    'Insert, update, or delete data in sub-tool tables',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.db.aggregate',
    'subtool',
    'Aggregate Sub-Tool Data',
    'Run aggregate queries on sub-tool data',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),

-- Sub-tool document/file storage
(
    'subtool.storage.write',
    'subtool',
    'Store Sub-Tool Document',
    'Store documents or files for a sub-tool',
    'low',
    true,
    '200/hour',
    'free',
    'internal',
    '{"max_size_mb": 10}'
),
(
    'subtool.storage.read',
    'subtool',
    'Read Sub-Tool Document',
    'Retrieve documents from sub-tool storage',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.storage.delete',
    'subtool',
    'Delete Sub-Tool Document',
    'Remove documents from sub-tool storage',
    'low',
    true,
    '100/hour',
    'free',
    'internal',
    '{}'
),

-- Sub-tool visitor/session management
(
    'subtool.session.create',
    'subtool',
    'Create Visitor Session',
    'Create a session for tracking sub-tool visitors',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.session.get',
    'subtool',
    'Get Visitor Session',
    'Retrieve session data for a visitor',
    'low',
    true,
    '5000/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.session.update',
    'subtool',
    'Update Visitor Session',
    'Update session data for a visitor',
    'low',
    true,
    '2000/hour',
    'free',
    'internal',
    '{}'
),

-- Sub-tool sharing
(
    'subtool.share.generate',
    'subtool',
    'Generate Share Link',
    'Generate a shareable link for a sub-tool',
    'low',
    true,
    '50/hour',
    'free',
    'internal',
    '{}'
),
(
    'subtool.share.revoke',
    'subtool',
    'Revoke Share Access',
    'Revoke sharing access for a sub-tool',
    'low',
    true,
    '50/hour',
    'free',
    'internal',
    '{}'
),

-- Sub-tool export
(
    'subtool.export.data',
    'subtool',
    'Export Sub-Tool Data',
    'Export all data from a sub-tool as JSON or CSV',
    'low',
    true,
    '10/hour',
    'free',
    'internal',
    '{}'
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;
```

### 4.2 Capability Handler: `/api/src/services/capabilities/handlers/subtool.js`

```javascript
/**
 * Sub-Tool Capability Handler
 * Handles all nested deployment operations
 */

const pool = require('../../../config/database');
const { logger } = require('../../../utils/logger');
const crypto = require('crypto');

class SubToolHandler {
  /**
   * Execute a sub-tool capability
   */
  async execute(capabilityKey, params, context) {
    const handlers = {
      // Creation & Management
      'subtool.create': () => this.createSubTool(params, context),
      'subtool.configure': () => this.configureSubTool(params, context),
      'subtool.delete': () => this.deleteSubTool(params, context),
      'subtool.list': () => this.listSubTools(params, context),

      // Database operations
      'subtool.db.create': () => this.createTable(params, context),
      'subtool.db.read': () => this.readData(params, context),
      'subtool.db.write': () => this.writeData(params, context),
      'subtool.db.aggregate': () => this.aggregateData(params, context),

      // Storage operations
      'subtool.storage.write': () => this.storeDocument(params, context),
      'subtool.storage.read': () => this.readDocument(params, context),
      'subtool.storage.delete': () => this.deleteDocument(params, context),

      // Session operations
      'subtool.session.create': () => this.createSession(params, context),
      'subtool.session.get': () => this.getSession(params, context),
      'subtool.session.update': () => this.updateSession(params, context),

      // Sharing operations
      'subtool.share.generate': () => this.generateShareLink(params, context),
      'subtool.share.revoke': () => this.revokeShare(params, context),

      // Export
      'subtool.export.data': () => this.exportData(params, context)
    };

    const handler = handlers[capabilityKey];
    if (!handler) {
      throw new Error(`Unknown sub-tool capability: ${capabilityKey}`);
    }

    return await handler();
  }

  /**
   * Create a new sub-tool deployment
   */
  async createSubTool(params, context) {
    const { name, description, initialData, config, visibility } = params;
    const { toolId, userId, deploymentId } = context;

    if (!userId) {
      throw new Error('Authentication required to create sub-tools');
    }

    if (!name || name.length < 2) {
      throw new Error('Sub-tool name must be at least 2 characters');
    }

    // Get parent deployment
    const parentResult = await pool.query(`
      SELECT pd.id, pd.subdomain, pd.project_id,
             pts.subtool_enabled, pts.max_sub_tools_per_user,
             pts.default_visibility, pts.default_features,
             pts.default_storage_limit_bytes, pts.default_data_rows_limit,
             pts.customization_schema, pts.sub_tool_schema
      FROM pe25_deployments pd
      LEFT JOIN parent_tool_subtool_settings pts ON pts.project_id = pd.project_id
      WHERE pd.id = $1 OR pd.project_id = $2
    `, [deploymentId, toolId]);

    if (parentResult.rows.length === 0) {
      throw new Error('Parent tool not found');
    }

    const parent = parentResult.rows[0];

    if (!parent.subtool_enabled) {
      throw new Error('Sub-tool creation is not enabled for this tool');
    }

    // Check user's sub-tool limit
    const countResult = await pool.query(`
      SELECT COUNT(*) as count FROM pe25_sub_deployments
      WHERE parent_deployment_id = $1 AND creator_user_id = $2 AND status != 'deleted'
    `, [parent.id, userId]);

    if (parseInt(countResult.rows[0].count) >= (parent.max_sub_tools_per_user || 5)) {
      throw new Error(`Maximum sub-tools limit reached (${parent.max_sub_tools_per_user || 5})`);
    }

    // Generate unique slug
    const slugResult = await pool.query(
      'SELECT generate_sub_tool_slug($1, $2) as slug',
      [parent.id, name]
    );
    const slug = slugResult.rows[0].slug;

    // Generate share token
    const shareToken = crypto.randomBytes(32).toString('hex');

    // Create sub-deployment
    const insertResult = await pool.query(`
      INSERT INTO pe25_sub_deployments (
        parent_project_id, parent_deployment_id, creator_user_id,
        slug, name, description, initial_data, config,
        visibility, share_token, features,
        storage_limit_bytes, data_rows_limit
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `, [
      parent.project_id,
      parent.id,
      userId,
      slug,
      name,
      description || '',
      JSON.stringify(initialData || {}),
      JSON.stringify(config || {}),
      visibility || parent.default_visibility || 'private',
      shareToken,
      JSON.stringify(parent.default_features || {}),
      parent.default_storage_limit_bytes || 104857600,
      parent.default_data_rows_limit || 10000
    ]);

    const subTool = insertResult.rows[0];

    // Auto-create tables from parent schema if defined
    if (parent.sub_tool_schema?.tables) {
      for (const tableDef of parent.sub_tool_schema.tables) {
        if (tableDef.autoCreate) {
          await this.createTable({
            tableName: tableDef.name,
            schema: tableDef.schema
          }, {
            ...context,
            subDeploymentId: subTool.id
          });
        }
      }
    }

    // Inherit capabilities from parent
    await pool.query(`
      INSERT INTO sub_tool_capabilities (sub_deployment_id, capability_key, inheritance_type)
      SELECT $1, capability_key, 'inherited'
      FROM tool_capabilities
      WHERE tool_id = $2 AND status = 'active'
    `, [subTool.id, toolId]);

    // Log creation
    await pool.query(`
      INSERT INTO sub_tool_access_log (sub_deployment_id, user_id, action, details)
      VALUES ($1, $2, 'create', $3)
    `, [subTool.id, userId, JSON.stringify({ name, slug })]);

    return {
      success: true,
      subTool: {
        id: subTool.id,
        slug: subTool.slug,
        name: subTool.name,
        url: `https://${parent.subdomain}.tool.prompt-machine.com/${slug}`,
        visibility: subTool.visibility,
        shareToken: visibility === 'unlisted' ? shareToken : null,
        createdAt: subTool.created_at
      }
    };
  }

  /**
   * Configure an existing sub-tool
   */
  async configureSubTool(params, context) {
    const { subToolId, slug, config, visibility, name, description } = params;
    const { userId } = context;

    // Find sub-tool and verify ownership
    const subTool = await this.getSubToolWithAuth(subToolId || slug, userId, context);

    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (config !== undefined) {
      updates.push(`config = $${paramIndex++}`);
      values.push(JSON.stringify(config));
    }
    if (visibility !== undefined) {
      updates.push(`visibility = $${paramIndex++}`);
      values.push(visibility);
    }
    if (name !== undefined) {
      updates.push(`name = $${paramIndex++}`);
      values.push(name);
    }
    if (description !== undefined) {
      updates.push(`description = $${paramIndex++}`);
      values.push(description);
    }

    if (updates.length === 0) {
      throw new Error('No updates provided');
    }

    values.push(subTool.id);

    await pool.query(`
      UPDATE pe25_sub_deployments
      SET ${updates.join(', ')}, updated_at = NOW()
      WHERE id = $${paramIndex}
    `, values);

    return { success: true, message: 'Sub-tool updated' };
  }

  /**
   * Delete a sub-tool
   */
  async deleteSubTool(params, context) {
    const { subToolId, slug, confirm } = params;
    const { userId } = context;

    if (!confirm) {
      throw new Error('Set confirm: true to delete sub-tool');
    }

    const subTool = await this.getSubToolWithAuth(subToolId || slug, userId, context);

    // Soft delete
    await pool.query(`
      UPDATE pe25_sub_deployments
      SET status = 'deleted', updated_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    // Clean up associated tables (mark as deleted)
    await pool.query(`
      UPDATE sub_tool_data_tables
      SET status = 'deleted'
      WHERE sub_deployment_id = $1
    `, [subTool.id]);

    return { success: true, deleted: subTool.slug };
  }

  /**
   * List user's sub-tools
   */
  async listSubTools(params, context) {
    const { parentSlug, limit = 50, offset = 0, status = 'active' } = params;
    const { userId, deploymentId } = context;

    let query = `
      SELECT sd.*, pd.subdomain as parent_subdomain
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE sd.creator_user_id = $1
        AND sd.status = $2
    `;
    const queryParams = [userId, status];
    let paramIndex = 3;

    if (deploymentId) {
      query += ` AND sd.parent_deployment_id = $${paramIndex++}`;
      queryParams.push(deploymentId);
    }

    query += ` ORDER BY sd.created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    queryParams.push(limit, offset);

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      subTools: result.rows.map(st => ({
        id: st.id,
        slug: st.slug,
        name: st.name,
        description: st.description,
        visibility: st.visibility,
        url: `https://${st.parent_subdomain}.tool.prompt-machine.com/${st.slug}`,
        viewCount: st.view_count,
        createdAt: st.created_at,
        updatedAt: st.updated_at
      })),
      count: result.rows.length,
      limit,
      offset
    };
  }

  /**
   * Create a database table for a sub-tool
   */
  async createTable(params, context) {
    const { tableName, schema, indexes = [] } = params;
    const { subDeploymentId, userId } = context;

    if (!tableName) throw new Error('tableName is required');
    if (!schema || !schema.properties) throw new Error('schema with properties is required');

    // Generate physical table name with UUID prefix for isolation
    const shortId = subDeploymentId.replace(/-/g, '').substring(0, 12);
    const physicalName = `subtool_${shortId}_${tableName}`;

    // Build columns from schema
    const columns = this.buildColumns(schema);

    // Create table with visitor tracking
    const createSQL = `
      CREATE TABLE IF NOT EXISTS ${physicalName} (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        sub_deployment_id UUID NOT NULL DEFAULT '${subDeploymentId}',
        visitor_token VARCHAR(100),
        user_id UUID REFERENCES users(id),
        ${columns},
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      )
    `;

    await pool.query(createSQL);

    // Create indexes
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_${physicalName}_sub_deployment
      ON ${physicalName}(sub_deployment_id)
    `);

    for (const idx of indexes) {
      const indexName = `idx_${physicalName}_${idx.columns.join('_')}`;
      const unique = idx.unique ? 'UNIQUE' : '';
      await pool.query(`
        CREATE ${unique} INDEX IF NOT EXISTS ${indexName}
        ON ${physicalName}(${idx.columns.join(', ')})
      `);
    }

    // Register in sub_tool_data_tables
    await pool.query(`
      INSERT INTO sub_tool_data_tables (
        sub_deployment_id, creator_user_id, table_name, logical_name,
        description, schema_definition, indexes, scope
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (sub_deployment_id, logical_name) DO UPDATE SET
        schema_definition = $6, indexes = $7
    `, [
      subDeploymentId,
      userId,
      physicalName,
      tableName,
      schema.description || `Sub-tool table: ${tableName}`,
      JSON.stringify(schema),
      JSON.stringify(indexes),
      schema.scope || 'sub_tool'
    ]);

    return {
      success: true,
      tableName,
      physicalTable: physicalName,
      columns: Object.keys(schema.properties)
    };
  }

  /**
   * Read data from sub-tool table
   */
  async readData(params, context) {
    const { tableName, where = {}, select = '*', orderBy, limit = 100, offset = 0 } = params;
    const { subDeploymentId, visitorToken, userId } = context;

    const physicalName = await this.getPhysicalTableName(subDeploymentId, tableName);

    // Build query with automatic sub-tool scoping
    let query = `SELECT ${Array.isArray(select) ? select.join(', ') : select} FROM ${physicalName}`;
    const queryParams = [subDeploymentId];
    let paramIndex = 2;
    const clauses = ['sub_deployment_id = $1'];

    // Add where conditions
    for (const [key, value] of Object.entries(where)) {
      clauses.push(`${key} = $${paramIndex++}`);
      queryParams.push(value);
    }

    query += ` WHERE ${clauses.join(' AND ')}`;

    if (orderBy) {
      const orderParts = Object.entries(orderBy).map(([col, dir]) =>
        `${col} ${dir === 'desc' ? 'DESC' : 'ASC'}`
      );
      query += ` ORDER BY ${orderParts.join(', ')}`;
    }

    query += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    queryParams.push(limit, offset);

    const result = await pool.query(query, queryParams);

    return {
      success: true,
      rows: result.rows,
      count: result.rows.length,
      limit,
      offset
    };
  }

  /**
   * Write data to sub-tool table
   */
  async writeData(params, context) {
    const { tableName, operation, data, where } = params;
    const { subDeploymentId, visitorToken, userId } = context;

    const physicalName = await this.getPhysicalTableName(subDeploymentId, tableName);

    switch (operation) {
      case 'insert':
        return this.insertData(physicalName, data, context);
      case 'update':
        return this.updateData(physicalName, data, where, context);
      case 'delete':
        return this.deleteData(physicalName, where, context);
      case 'upsert':
        return this.upsertData(physicalName, data, params.conflictKey, context);
      default:
        throw new Error(`Unknown operation: ${operation}`);
    }
  }

  // Helper methods

  async getPhysicalTableName(subDeploymentId, logicalName) {
    const result = await pool.query(`
      SELECT table_name FROM sub_tool_data_tables
      WHERE sub_deployment_id = $1 AND logical_name = $2 AND status = 'active'
    `, [subDeploymentId, logicalName]);

    if (result.rows.length === 0) {
      throw new Error(`Table '${logicalName}' not found for this sub-tool`);
    }

    return result.rows[0].table_name;
  }

  async getSubToolWithAuth(idOrSlug, userId, context) {
    const query = `
      SELECT sd.* FROM pe25_sub_deployments sd
      WHERE (sd.id = $1 OR sd.slug = $1)
        AND sd.status = 'active'
        AND (sd.creator_user_id = $2 OR sd.visibility = 'public')
    `;

    const result = await pool.query(query, [idOrSlug, userId]);

    if (result.rows.length === 0) {
      throw new Error('Sub-tool not found or access denied');
    }

    return result.rows[0];
  }

  buildColumns(schema) {
    const typeMap = {
      'string': 'TEXT',
      'number': 'NUMERIC',
      'integer': 'INTEGER',
      'boolean': 'BOOLEAN',
      'object': 'JSONB',
      'array': 'JSONB',
      'date': 'DATE',
      'datetime': 'TIMESTAMP',
      'uuid': 'UUID'
    };

    const columns = [];
    const required = schema.required || [];

    for (const [name, def] of Object.entries(schema.properties)) {
      const sqlType = typeMap[def.type] || 'TEXT';
      const notNull = required.includes(name) ? 'NOT NULL' : '';
      const defaultVal = def.default !== undefined
        ? `DEFAULT ${this.formatDefault(def.default, def.type)}`
        : '';

      columns.push(`${name} ${sqlType} ${notNull} ${defaultVal}`.trim());
    }

    return columns.join(',\n        ');
  }

  formatDefault(value, type) {
    if (value === null) return 'NULL';
    if (type === 'boolean') return value ? 'true' : 'false';
    if (type === 'number' || type === 'integer') return value;
    if (type === 'object' || type === 'array') return `'${JSON.stringify(value)}'::jsonb`;
    return `'${value}'`;
  }

  async insertData(tableName, data, context) {
    const { subDeploymentId, visitorToken, userId } = context;
    const records = Array.isArray(data) ? data : [data];
    const insertedIds = [];

    for (const record of records) {
      const columns = ['sub_deployment_id', ...Object.keys(record)];
      const values = [subDeploymentId, ...Object.values(record)];

      if (visitorToken) {
        columns.push('visitor_token');
        values.push(visitorToken);
      }
      if (userId) {
        columns.push('user_id');
        values.push(userId);
      }

      const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

      const result = await pool.query(`
        INSERT INTO ${tableName} (${columns.join(', ')})
        VALUES (${placeholders})
        RETURNING id
      `, values);

      insertedIds.push(result.rows[0].id);
    }

    // Update row count
    await this.updateRowCount(subDeploymentId, insertedIds.length);

    return { success: true, inserted: insertedIds.length, ids: insertedIds };
  }

  async updateRowCount(subDeploymentId, delta) {
    await pool.query(`
      UPDATE pe25_sub_deployments
      SET data_rows_count = data_rows_count + $2
      WHERE id = $1
    `, [subDeploymentId, delta]);
  }

  // Additional methods for documents, sessions, sharing, etc.
  // ... (implement similar patterns)

  async storeDocument(params, context) {
    const { collection, key, data, metadata } = params;
    const { subDeploymentId, userId } = context;

    await pool.query(`
      INSERT INTO sub_tool_documents (
        sub_deployment_id, creator_user_id, collection_name, document_key, data, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (sub_deployment_id, collection_name, document_key)
      DO UPDATE SET data = $5, metadata = $6, updated_at = NOW()
      RETURNING id
    `, [subDeploymentId, userId, collection, key, JSON.stringify(data), JSON.stringify(metadata || {})]);

    return { success: true, collection, key };
  }

  async readDocument(params, context) {
    const { collection, key } = params;
    const { subDeploymentId } = context;

    const result = await pool.query(`
      SELECT * FROM sub_tool_documents
      WHERE sub_deployment_id = $1 AND collection_name = $2 AND document_key = $3
    `, [subDeploymentId, collection, key]);

    if (result.rows.length === 0) {
      return { success: false, error: 'Document not found' };
    }

    return { success: true, document: result.rows[0] };
  }

  async createSession(params, context) {
    const { subDeploymentId } = context;
    const { visitorToken, sessionData } = params;

    const token = visitorToken || crypto.randomBytes(32).toString('hex');

    await pool.query(`
      INSERT INTO sub_tool_visitor_sessions (
        sub_deployment_id, visitor_token, session_data, ip_address, user_agent
      ) VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (sub_deployment_id, visitor_token)
      DO UPDATE SET session_data = $3, last_visit_at = NOW()
      RETURNING visitor_token
    `, [
      subDeploymentId,
      token,
      JSON.stringify(sessionData || {}),
      context.ipAddress || null,
      context.userAgent || null
    ]);

    return { success: true, visitorToken: token };
  }

  async getSession(params, context) {
    const { visitorToken } = params;
    const { subDeploymentId } = context;

    const result = await pool.query(`
      SELECT * FROM sub_tool_visitor_sessions
      WHERE sub_deployment_id = $1 AND visitor_token = $2
    `, [subDeploymentId, visitorToken]);

    if (result.rows.length === 0) {
      return { success: false, error: 'Session not found' };
    }

    return { success: true, session: result.rows[0] };
  }

  async generateShareLink(params, context) {
    const { subToolId } = params;
    const { userId } = context;

    const subTool = await this.getSubToolWithAuth(subToolId, userId, context);

    // Generate new share token if needed
    const shareToken = crypto.randomBytes(32).toString('hex');

    await pool.query(`
      UPDATE pe25_sub_deployments
      SET share_token = $1, visibility = 'unlisted'
      WHERE id = $2
    `, [shareToken, subTool.id]);

    return {
      success: true,
      shareUrl: `https://${subTool.parent_subdomain}.tool.prompt-machine.com/${subTool.slug}?share=${shareToken}`
    };
  }
}

module.exports = new SubToolHandler();
```

---

## 5. API Endpoints

### 5.1 Sub-Tool Routes: `/api/src/routes/subtool.js`

```javascript
/**
 * Sub-Tool Routes
 * Handles nested tool deployment operations
 */

const express = require('express');
const { query } = require('../config/database');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { logger } = require('../utils/logger');
const subtoolHandler = require('../services/capabilities/handlers/subtool');
const capabilityService = require('../services/capabilities');

const router = express.Router();

// ==========================================
// SUB-TOOL MANAGEMENT ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/create
 * Create a new sub-tool deployment
 * Requires authentication
 */
router.post('/create', authenticate, async (req, res) => {
  try {
    const { parentToolId, name, description, initialData, config, visibility } = req.body;

    if (!parentToolId) {
      return res.status(400).json({
        success: false,
        error: 'parentToolId is required'
      });
    }

    // Verify parent tool exists and has sub-tools enabled
    const parentResult = await query(`
      SELECT p.id, p.user_id, d.id as deployment_id, d.subdomain,
             pts.subtool_enabled
      FROM pe25_projects p
      LEFT JOIN pe25_deployments d ON d.project_id = p.id AND d.is_active = true
      LEFT JOIN parent_tool_subtool_settings pts ON pts.project_id = p.id
      WHERE p.id = $1
    `, [parentToolId]);

    if (parentResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Parent tool not found'
      });
    }

    const parent = parentResult.rows[0];

    if (!parent.subtool_enabled) {
      return res.status(403).json({
        success: false,
        error: 'Sub-tool creation is not enabled for this tool'
      });
    }

    if (!parent.deployment_id) {
      return res.status(400).json({
        success: false,
        error: 'Parent tool must be deployed before creating sub-tools'
      });
    }

    const result = await subtoolHandler.execute('subtool.create', {
      name,
      description,
      initialData,
      config,
      visibility
    }, {
      toolId: parentToolId,
      userId: req.user.id,
      deploymentId: parent.deployment_id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool creation error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/list
 * List user's sub-tools
 */
router.get('/list', authenticate, async (req, res) => {
  try {
    const { parentToolId, limit = 50, offset = 0, status = 'active' } = req.query;

    let deploymentId = null;
    if (parentToolId) {
      const deploymentResult = await query(`
        SELECT d.id FROM pe25_deployments d
        WHERE d.project_id = $1 AND d.is_active = true
      `, [parentToolId]);

      if (deploymentResult.rows.length > 0) {
        deploymentId = deploymentResult.rows[0].id;
      }
    }

    const result = await subtoolHandler.execute('subtool.list', {
      limit: parseInt(limit),
      offset: parseInt(offset),
      status
    }, {
      userId: req.user.id,
      deploymentId
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool list error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id
 * Get a specific sub-tool
 */
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const { id } = req.params;
    const { shareToken } = req.query;

    const result = await query(`
      SELECT sd.*, pd.subdomain as parent_subdomain, p.name as parent_name
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      WHERE (sd.id = $1 OR sd.slug = $1)
        AND sd.status = 'active'
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Sub-tool not found'
      });
    }

    const subTool = result.rows[0];

    // Check access
    const hasAccess =
      subTool.visibility === 'public' ||
      (req.user && subTool.creator_user_id === req.user.id) ||
      (shareToken && subTool.share_token === shareToken) ||
      (subTool.visibility === 'unlisted');

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Increment view count
    await query(`
      UPDATE pe25_sub_deployments
      SET view_count = view_count + 1, last_accessed_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    res.json({
      success: true,
      subTool: {
        id: subTool.id,
        slug: subTool.slug,
        name: subTool.name,
        description: subTool.description,
        config: subTool.config,
        initialData: subTool.initial_data,
        visibility: subTool.visibility,
        features: subTool.features,
        parentTool: {
          id: subTool.parent_project_id,
          name: subTool.parent_name,
          subdomain: subTool.parent_subdomain
        },
        url: `https://${subTool.parent_subdomain}.tool.prompt-machine.com/${subTool.slug}`,
        isOwner: req.user && subTool.creator_user_id === req.user.id,
        createdAt: subTool.created_at,
        viewCount: subTool.view_count
      }
    });

  } catch (error) {
    logger.error('Sub-tool get error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/subtool/:id
 * Update a sub-tool
 */
router.put('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, config, visibility } = req.body;

    const result = await subtoolHandler.execute('subtool.configure', {
      subToolId: id,
      name,
      description,
      config,
      visibility
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool update error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * DELETE /api/subtool/:id
 * Delete a sub-tool
 */
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { id } = req.params;
    const { confirm } = req.body;

    if (!confirm) {
      return res.status(400).json({
        success: false,
        error: 'Set confirm: true to delete sub-tool'
      });
    }

    const result = await subtoolHandler.execute('subtool.delete', {
      subToolId: id,
      confirm: true
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool delete error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL DATA ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/data/:table
 * Write data to a sub-tool table
 */
router.post('/:id/data/:table', optionalAuth, async (req, res) => {
  try {
    const { id, table } = req.params;
    const { operation = 'insert', data, where, conflictKey } = req.body;

    // Verify access
    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.db.write', {
      tableName: table,
      operation,
      data,
      where,
      conflictKey
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id,
      visitorToken: req.cookies?.visitor_token
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool data write error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id/data/:table
 * Read data from a sub-tool table
 */
router.get('/:id/data/:table', optionalAuth, async (req, res) => {
  try {
    const { id, table } = req.params;
    const { where, select, orderBy, limit = 100, offset = 0 } = req.query;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.db.read', {
      tableName: table,
      where: where ? JSON.parse(where) : {},
      select: select ? select.split(',') : '*',
      orderBy: orderBy ? JSON.parse(orderBy) : undefined,
      limit: parseInt(limit),
      offset: parseInt(offset)
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id,
      visitorToken: req.cookies?.visitor_token
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool data read error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL DOCUMENT ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/documents/:collection
 * Store a document
 */
router.post('/:id/documents/:collection', optionalAuth, async (req, res) => {
  try {
    const { id, collection } = req.params;
    const { key, data, metadata } = req.body;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.storage.write', {
      collection,
      key,
      data,
      metadata
    }, {
      subDeploymentId: subTool.id,
      userId: req.user?.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool document store error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/subtool/:id/documents/:collection/:key
 * Get a document
 */
router.get('/:id/documents/:collection/:key', optionalAuth, async (req, res) => {
  try {
    const { id, collection, key } = req.params;

    const subTool = await verifySubToolAccess(id, req);

    const result = await subtoolHandler.execute('subtool.storage.read', {
      collection,
      key
    }, {
      subDeploymentId: subTool.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool document read error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// SUB-TOOL SHARING ENDPOINTS
// ==========================================

/**
 * POST /api/subtool/:id/share
 * Generate share link
 */
router.post('/:id/share', authenticate, async (req, res) => {
  try {
    const { id } = req.params;

    const result = await subtoolHandler.execute('subtool.share.generate', {
      subToolId: id
    }, {
      userId: req.user.id
    });

    res.json(result);

  } catch (error) {
    logger.error('Sub-tool share error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// PARENT TOOL SETTINGS ENDPOINTS
// ==========================================

/**
 * GET /api/subtool/parent/:projectId/settings
 * Get parent tool's sub-tool settings
 */
router.get('/parent/:projectId/settings', authenticate, async (req, res) => {
  try {
    const { projectId } = req.params;

    // Verify ownership
    const projectResult = await query(`
      SELECT p.id FROM pe25_projects p
      WHERE p.id = $1 AND p.user_id = $2
    `, [projectId, req.user.id]);

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Project not found or access denied'
      });
    }

    const settingsResult = await query(`
      SELECT * FROM parent_tool_subtool_settings
      WHERE project_id = $1
    `, [projectId]);

    res.json({
      success: true,
      settings: settingsResult.rows[0] || {
        subtool_enabled: false,
        creation_mode: 'registered',
        default_visibility: 'private',
        max_sub_tools_per_user: 5
      }
    });

  } catch (error) {
    logger.error('Get parent settings error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * PUT /api/subtool/parent/:projectId/settings
 * Update parent tool's sub-tool settings
 */
router.put('/parent/:projectId/settings', authenticate, async (req, res) => {
  try {
    const { projectId } = req.params;
    const settings = req.body;

    // Verify ownership
    const projectResult = await query(`
      SELECT p.id FROM pe25_projects p
      WHERE p.id = $1 AND p.user_id = $2
    `, [projectId, req.user.id]);

    if (projectResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Project not found or access denied'
      });
    }

    await query(`
      INSERT INTO parent_tool_subtool_settings (
        project_id, subtool_enabled, creation_mode, default_visibility,
        default_features, max_sub_tools_per_user, default_storage_limit_bytes,
        default_data_rows_limit, customization_schema, sub_tool_schema
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT (project_id) DO UPDATE SET
        subtool_enabled = $2,
        creation_mode = $3,
        default_visibility = $4,
        default_features = $5,
        max_sub_tools_per_user = $6,
        default_storage_limit_bytes = $7,
        default_data_rows_limit = $8,
        customization_schema = $9,
        sub_tool_schema = $10,
        updated_at = NOW()
    `, [
      projectId,
      settings.subtool_enabled || false,
      settings.creation_mode || 'registered',
      settings.default_visibility || 'private',
      JSON.stringify(settings.default_features || {}),
      settings.max_sub_tools_per_user || 5,
      settings.default_storage_limit_bytes || 104857600,
      settings.default_data_rows_limit || 10000,
      JSON.stringify(settings.customization_schema || {}),
      JSON.stringify(settings.sub_tool_schema || {})
    ]);

    res.json({
      success: true,
      message: 'Settings updated'
    });

  } catch (error) {
    logger.error('Update parent settings error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ==========================================
// HELPER FUNCTIONS
// ==========================================

async function verifySubToolAccess(idOrSlug, req) {
  const result = await query(`
    SELECT sd.*, pd.subdomain
    FROM pe25_sub_deployments sd
    JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
    WHERE (sd.id = $1 OR sd.slug = $1)
      AND sd.status = 'active'
  `, [idOrSlug]);

  if (result.rows.length === 0) {
    throw new Error('Sub-tool not found');
  }

  const subTool = result.rows[0];

  // Check access
  const shareToken = req.query.shareToken || req.body?.shareToken;
  const hasAccess =
    subTool.visibility === 'public' ||
    (req.user && subTool.creator_user_id === req.user.id) ||
    (shareToken && subTool.share_token === shareToken) ||
    subTool.visibility === 'unlisted';

  if (!hasAccess) {
    throw new Error('Access denied');
  }

  return subTool;
}

module.exports = router;
```

---

## 6. Routing Architecture

### 6.1 Application-Level Route Resolution

The routing for sub-tools is handled at the application level within the existing nginx setup. When a request comes in for `{parent}.tool.prompt-machine.com/{sub-slug}`, nginx routes it to the Express API, which then determines if it's a sub-tool request.

#### Modified `pe2-runtime.js` Routing Logic

```javascript
/**
 * GET /api/pe2-runtime/resolve
 * Resolve tool and sub-tool from URL path
 */
router.get('/resolve', async (req, res) => {
  try {
    const { subdomain, path } = req.query;

    // First check if there's a sub-tool at this path
    if (path && path.length > 1) {
      const subSlug = path.replace(/^\//, '').split('/')[0];

      // Find parent deployment
      const parentResult = await query(`
        SELECT d.id, d.project_id, p.name
        FROM pe25_deployments d
        JOIN pe25_projects p ON p.id = d.project_id
        WHERE d.subdomain = $1 AND d.is_active = true
      `, [subdomain]);

      if (parentResult.rows.length > 0) {
        // Check for sub-tool
        const subToolResult = await query(`
          SELECT sd.*, pd.subdomain as parent_subdomain
          FROM pe25_sub_deployments sd
          JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
          WHERE pd.subdomain = $1 AND sd.slug = $2 AND sd.status = 'active'
        `, [subdomain, subSlug]);

        if (subToolResult.rows.length > 0) {
          return res.json({
            success: true,
            type: 'sub-tool',
            subTool: subToolResult.rows[0],
            parentTool: parentResult.rows[0]
          });
        }
      }
    }

    // Not a sub-tool, resolve as parent tool
    const toolResult = await query(`
      SELECT d.id, d.project_id, d.subdomain, p.*
      FROM pe25_deployments d
      JOIN pe25_projects p ON p.id = d.project_id
      WHERE d.subdomain = $1 AND d.is_active = true
    `, [subdomain]);

    if (toolResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Tool not found'
      });
    }

    res.json({
      success: true,
      type: 'parent-tool',
      tool: toolResult.rows[0]
    });

  } catch (error) {
    logger.error('Tool resolution error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});
```

### 6.2 Nginx Configuration Update

The existing nginx configuration already handles `*.tool.prompt-machine.com`. We need to ensure path-based routing works correctly:

```nginx
# Tool deployments (*.tool.prompt-machine.com)
server {
    listen 443 ssl http2;
    server_name *.tool.prompt-machine.com;

    ssl_certificate /etc/letsencrypt/live/tool.prompt-machine.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tool.prompt-machine.com/privkey.pem;

    # Extract subdomain
    set $subdomain "";
    if ($host ~* ^(.+)\.tool\.prompt-machine\.com$) {
        set $subdomain $1;
    }

    root /opt/prompt-machine/deployed-tools/$subdomain;

    # API calls pass to Express
    location /api/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Subdomain $subdomain;
        proxy_set_header X-Original-URI $request_uri;
    }

    # Sub-tool paths - check if it's a sub-tool request
    location ~ ^/([a-z0-9-]+)(/.*)?$ {
        # First try static files for parent tool
        try_files $uri $uri/ @subtool;
    }

    # Sub-tool resolution
    location @subtool {
        # Rewrite to API for sub-tool resolution
        rewrite ^/([a-z0-9-]+)(/.*)?$ /api/subtool-runtime/execute/$subdomain/$1$2 break;
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Subdomain $subdomain;
        proxy_set_header X-Sub-Tool-Slug $1;
    }

    # Default - serve parent tool
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### 6.3 Sub-Tool Runtime Handler

```javascript
/**
 * Sub-Tool Runtime Routes
 * Handles execution of sub-tool requests
 * /api/subtool-runtime/execute/:parentSubdomain/:subSlug
 */

const express = require('express');
const router = express.Router();
const { query } = require('../config/database');
const { logger } = require('../utils/logger');
const subtoolHandler = require('../services/capabilities/handlers/subtool');

/**
 * Handle sub-tool page request
 * GET /api/subtool-runtime/execute/:parentSubdomain/:subSlug
 */
router.get('/execute/:parentSubdomain/:subSlug*?', async (req, res) => {
  try {
    const { parentSubdomain, subSlug } = req.params;
    const additionalPath = req.params[0] || '';

    // Resolve sub-tool
    const subToolResult = await query(`
      SELECT sd.*, pd.subdomain as parent_subdomain, p.*, d.id as deployment_id
      FROM pe25_sub_deployments sd
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      JOIN pe25_deployments d ON d.project_id = p.id AND d.is_active = true
      WHERE pd.subdomain = $1 AND sd.slug = $2 AND sd.status = 'active'
    `, [parentSubdomain, subSlug]);

    if (subToolResult.rows.length === 0) {
      return res.status(404).send(generate404Page(parentSubdomain, subSlug));
    }

    const subTool = subToolResult.rows[0];

    // Check access
    const shareToken = req.query.share;
    const visitorToken = req.cookies?.visitor_token;

    const accessResult = await query(
      'SELECT check_sub_tool_access($1, $2, $3) as has_access',
      [subTool.id, req.user?.id || null, visitorToken]
    );

    if (!accessResult.rows[0].has_access && subTool.share_token !== shareToken) {
      return res.status(403).send(generateAccessDeniedPage(subTool));
    }

    // Log access
    await query(`
      INSERT INTO sub_tool_access_log (sub_deployment_id, user_id, visitor_token, action, ip_address, user_agent)
      VALUES ($1, $2, $3, 'view', $4, $5)
    `, [subTool.id, req.user?.id, visitorToken, req.ip, req.headers['user-agent']]);

    // Update view count
    await query(`
      UPDATE pe25_sub_deployments
      SET view_count = view_count + 1, last_accessed_at = NOW()
      WHERE id = $1
    `, [subTool.id]);

    // Generate and serve sub-tool HTML
    const html = generateSubToolHTML(subTool);
    res.send(html);

  } catch (error) {
    logger.error('Sub-tool runtime error:', error);
    res.status(500).send(generateErrorPage(error.message));
  }
});

/**
 * POST /api/subtool-runtime/execute/:parentSubdomain/:subSlug
 * Handle sub-tool form submission / API execution
 */
router.post('/execute/:parentSubdomain/:subSlug', async (req, res) => {
  try {
    const { parentSubdomain, subSlug } = req.params;
    const { action, data } = req.body;

    // Resolve sub-tool
    const subToolResult = await query(`
      SELECT sd.*, p.system_prompt, p.execution_prompt, p.ai_model, p.max_tokens
      FROM pe25_sub_deployments sd
      JOIN pe25_projects p ON p.id = sd.parent_project_id
      JOIN pe25_deployments pd ON pd.id = sd.parent_deployment_id
      WHERE pd.subdomain = $1 AND sd.slug = $2 AND sd.status = 'active'
    `, [parentSubdomain, subSlug]);

    if (subToolResult.rows.length === 0) {
      return res.status(404).json({ error: 'Sub-tool not found' });
    }

    const subTool = subToolResult.rows[0];

    // Handle different actions
    switch (action) {
      case 'execute':
        // Execute parent tool's AI with sub-tool context
        const aiResult = await executeSubToolAI(subTool, data, req);
        return res.json(aiResult);

      case 'save':
        // Save data to sub-tool storage
        const saveResult = await subtoolHandler.execute('subtool.db.write', {
          tableName: data.table,
          operation: 'insert',
          data: data.record
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          visitorToken: req.cookies?.visitor_token
        });
        return res.json(saveResult);

      case 'load':
        // Load data from sub-tool storage
        const loadResult = await subtoolHandler.execute('subtool.db.read', {
          tableName: data.table,
          where: data.where || {},
          limit: data.limit || 100
        }, {
          subDeploymentId: subTool.id,
          userId: req.user?.id,
          visitorToken: req.cookies?.visitor_token
        });
        return res.json(loadResult);

      default:
        return res.status(400).json({ error: `Unknown action: ${action}` });
    }

  } catch (error) {
    logger.error('Sub-tool execution error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Helper functions

function generateSubToolHTML(subTool) {
  // Generate HTML that loads sub-tool with its configuration and initial data
  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${subTool.name} | ${subTool.parent_name || 'Prompt Machine'}</title>
    <meta name="description" content="${subTool.description || ''}">
    <link rel="stylesheet" href="/tool.css">
</head>
<body>
    <div id="sub-tool-root"
         data-sub-tool-id="${subTool.id}"
         data-sub-tool-slug="${subTool.slug}"
         data-parent-subdomain="${subTool.parent_subdomain}"
         data-config='${JSON.stringify(subTool.config || {})}'
         data-initial-data='${JSON.stringify(subTool.initial_data || {})}'>
    </div>

    <script>
        // Sub-tool configuration
        window.SUB_TOOL = {
            id: '${subTool.id}',
            slug: '${subTool.slug}',
            name: '${subTool.name}',
            parentSubdomain: '${subTool.parent_subdomain}',
            config: ${JSON.stringify(subTool.config || {})},
            initialData: ${JSON.stringify(subTool.initial_data || {})},
            features: ${JSON.stringify(subTool.features || {})}
        };

        // Sub-tool API helper
        window.SubToolAPI = {
            async execute(data) {
                const response = await fetch(window.location.href, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'execute', data })
                });
                return response.json();
            },

            async save(table, record) {
                const response = await fetch(window.location.href, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'save', data: { table, record } })
                });
                return response.json();
            },

            async load(table, where = {}, limit = 100) {
                const response = await fetch(window.location.href, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'load', data: { table, where, limit } })
                });
                return response.json();
            }
        };
    </script>

    <!-- Load parent tool's JavaScript which will initialize with sub-tool config -->
    <script src="/tool.js"></script>
</body>
</html>`;
}

function generate404Page(subdomain, slug) {
  return `<!DOCTYPE html>
<html>
<head><title>Sub-Tool Not Found</title></head>
<body style="font-family: system-ui; text-align: center; padding: 50px;">
    <h1>Sub-Tool Not Found</h1>
    <p>The sub-tool "${slug}" was not found under ${subdomain}.tool.prompt-machine.com</p>
    <a href="/">Return to main tool</a>
</body>
</html>`;
}

function generateAccessDeniedPage(subTool) {
  return `<!DOCTYPE html>
<html>
<head><title>Access Denied</title></head>
<body style="font-family: system-ui; text-align: center; padding: 50px;">
    <h1>Access Denied</h1>
    <p>This sub-tool is private. You need permission to access it.</p>
    <a href="/">Return to main tool</a>
</body>
</html>`;
}

module.exports = router;
```

---

## 7. Security Model

### 7.1 Data Isolation Strategy

**Physical Table Naming Convention:**
```
subtool_{short_uuid}_{logical_name}
Example: subtool_a1b2c3d4e5f6_tasks
```

**Benefits:**
- Complete isolation at database level
- No risk of cross-sub-tool data access
- Easy cleanup when sub-tool is deleted
- Clear audit trail

### 7.2 Access Control Matrix

| Visibility | Creator | Allowed Users | Share Token | Public |
|------------|---------|---------------|-------------|--------|
| private    | Full    | Read/Write    | None        | None   |
| unlisted   | Full    | Read/Write    | Read        | None   |
| public     | Full    | Read/Write    | N/A         | Read   |

### 7.3 Rate Limiting

```javascript
// Sub-tool specific rate limits
const SUB_TOOL_RATE_LIMITS = {
  'subtool.create': { window: '1h', max: 10 },
  'subtool.db.read': { window: '1h', max: 1000 },
  'subtool.db.write': { window: '1h', max: 500 },
  'subtool.storage.write': { window: '1h', max: 200 }
};
```

### 7.4 Storage Quotas

```javascript
const DEFAULT_QUOTAS = {
  storage_limit_bytes: 104857600,     // 100MB per sub-tool
  data_rows_limit: 10000,             // 10K rows per sub-tool
  max_sub_tools_per_user: 5,          // Per parent tool
  max_tables_per_sub_tool: 5
};
```

### 7.5 Input Validation

All sub-tool inputs are validated:
- Slug: alphanumeric with hyphens, 2-100 characters
- Name: 2-255 characters
- Table names: alphanumeric with underscores, 1-100 characters
- Data: JSON schema validation per table definition

---

## 8. Implementation Guide

### 8.1 Phase 1: Database & Core Services

**Tasks:**
1. Run migration `044_nested_tool_deployments.sql`
2. Create `subtool.js` capability handler
3. Add subtool capabilities to catalog
4. Update capability service index

**Files to Create/Modify:**
- `database/migrations/044_nested_tool_deployments.sql`
- `api/src/services/capabilities/handlers/subtool.js`
- `api/src/services/capabilities/index.js`

### 8.2 Phase 2: API Routes

**Tasks:**
1. Create subtool routes
2. Create subtool runtime routes
3. Register routes in Express app

**Files to Create/Modify:**
- `api/src/routes/subtool.js`
- `api/src/routes/subtool-runtime.js`
- `api/src/index.js`

### 8.3 Phase 3: Frontend Integration

**Tasks:**
1. Add sub-tool creation UI to PE 2.5 builder
2. Create sub-tool management page
3. Update deployed tool template for sub-tool support

**Files to Create/Modify:**
- `frontend/pe25/subtool-manager.html`
- `frontend/pe25/js/subtool.js`
- `api/src/routes/pe25.js` (generatePE25ToolHTML function)

### 8.4 Phase 4: Testing & Documentation

**Tasks:**
1. Unit tests for subtool handler
2. Integration tests for API endpoints
3. End-to-end testing with real deployments
4. Documentation updates

---

## 9. Use Cases

### 9.1 Dashboard Builder

**Parent Tool:** `dashboard-builder.tool.prompt-machine.com`

**Sub-Tool Schema:**
```json
{
  "tables": [
    {
      "name": "widgets",
      "autoCreate": true,
      "schema": {
        "properties": {
          "type": { "type": "string" },
          "title": { "type": "string" },
          "config": { "type": "object" },
          "position": { "type": "object" }
        }
      }
    },
    {
      "name": "data_sources",
      "autoCreate": true,
      "schema": {
        "properties": {
          "name": { "type": "string" },
          "type": { "type": "string" },
          "config": { "type": "object" }
        }
      }
    }
  ]
}
```

**User Flow:**
1. User visits dashboard builder
2. User designs their dashboard layout
3. User clicks "Deploy My Dashboard"
4. System creates: `dashboard-builder.tool.prompt-machine.com/my-sales-dashboard`
5. User can share link or keep private

### 9.2 Form Builder

**Parent Tool:** `form-builder.tool.prompt-machine.com`

**Sub-Tool Schema:**
```json
{
  "tables": [
    {
      "name": "form_responses",
      "autoCreate": true,
      "schema": {
        "properties": {
          "submitted_by": { "type": "string" },
          "responses": { "type": "object" },
          "submitted_at": { "type": "datetime" }
        }
      }
    }
  ],
  "capabilities": ["subtool.db.read", "subtool.db.write"]
}
```

### 9.3 Quiz Creator

**Parent Tool:** `quiz-creator.tool.prompt-machine.com`

**Sub-Tool Schema:**
```json
{
  "tables": [
    {
      "name": "quiz_attempts",
      "autoCreate": true,
      "schema": {
        "properties": {
          "participant_name": { "type": "string" },
          "answers": { "type": "object" },
          "score": { "type": "number" },
          "completed_at": { "type": "datetime" }
        }
      }
    }
  ]
}
```

### 9.4 Invoice Generator

**Parent Tool:** `invoice-generator.tool.prompt-machine.com`

**Features:**
- Users create invoice templates
- Sub-tools store client data, line items, payment status
- Each sub-tool is a "client workspace"

### 9.5 Portfolio Generator

**Parent Tool:** `portfolio-builder.tool.prompt-machine.com`

**Features:**
- Users design their portfolio layout
- Sub-tool stores projects, bio, contact info
- Public visibility for showcasing work

---

## 10. Migration Strategy

### 10.1 Rollout Plan

**Week 1: Infrastructure**
- Deploy database migration
- Deploy capability handler
- Deploy API routes

**Week 2: Beta Testing**
- Enable for select parent tools
- Monitor performance and errors
- Gather feedback

**Week 3: General Availability**
- Enable for all PE 2.5 tools
- Launch documentation
- Announce feature

### 10.2 Backward Compatibility

- Existing tools continue to work unchanged
- Sub-tools are opt-in at the parent tool level
- No breaking changes to existing APIs

### 10.3 Monitoring

Track these metrics:
- Sub-tool creation rate
- Storage usage per sub-tool
- API error rates
- Database query performance

---

## Appendix A: TypeScript Interfaces

```typescript
interface SubTool {
  id: string;
  parentProjectId: number;
  parentDeploymentId: number;
  creatorUserId: string;
  slug: string;
  name: string;
  description?: string;
  config: SubToolConfig;
  initialData: Record<string, any>;
  visibility: 'private' | 'unlisted' | 'public';
  shareToken?: string;
  features: SubToolFeatures;
  storageUsedBytes: number;
  storageLimitBytes: number;
  dataRowsCount: number;
  dataRowsLimit: number;
  status: 'active' | 'suspended' | 'archived' | 'deleted';
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface SubToolConfig {
  theme?: {
    primaryColor?: string;
    backgroundColor?: string;
  };
  branding?: {
    logo?: string;
    title?: string;
  };
  customizations?: Record<string, any>;
}

interface SubToolFeatures {
  enableDataStorage: boolean;
  enableFileUploads: boolean;
  enableExport: boolean;
  maxDataRows: number;
}

interface ParentToolSubToolSettings {
  projectId: number;
  subtoolEnabled: boolean;
  creationMode: 'registered' | 'invited' | 'admin_only';
  defaultVisibility: 'private' | 'unlisted' | 'public';
  defaultFeatures: SubToolFeatures;
  maxSubToolsPerUser: number;
  defaultStorageLimitBytes: number;
  defaultDataRowsLimit: number;
  customizationSchema: Record<string, any>;
  subToolSchema: SubToolSchema;
}

interface SubToolSchema {
  tables: TableDefinition[];
  documents: DocumentDefinition[];
  capabilities: string[];
}
```

---

## Appendix B: Error Codes

| Code | Message | Resolution |
|------|---------|------------|
| SUBTOOL_001 | Sub-tool creation not enabled | Enable sub-tools in parent tool settings |
| SUBTOOL_002 | Maximum sub-tools limit reached | Upgrade plan or delete unused sub-tools |
| SUBTOOL_003 | Sub-tool not found | Verify slug and parent subdomain |
| SUBTOOL_004 | Access denied | Check visibility settings or share token |
| SUBTOOL_005 | Storage limit exceeded | Upgrade plan or delete data |
| SUBTOOL_006 | Table not found | Create table first |
| SUBTOOL_007 | Invalid table schema | Verify schema matches requirements |

---

*Document Version: 1.0.0*
*Last Updated: 2026-01-05*
