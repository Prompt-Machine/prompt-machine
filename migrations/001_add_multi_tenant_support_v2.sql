-- Migration: Add Multi-Tenant SAAS Support (v2 - handles existing data)
-- Date: 2025-11-13
-- Description: Adds client_type enum and multi-tenant hierarchy to clients table

-- ============================================================================
-- STEP 1: Create client_type enum
-- ============================================================================

DO $$ BEGIN
    CREATE TYPE client_type AS ENUM ('platform', 'saas_admin', 'standard');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ============================================================================
-- STEP 2: Add new columns to clients table
-- ============================================================================

-- Add client_type column (defaults to 'standard' for existing clients)
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS client_type client_type DEFAULT 'standard';

-- Add parent_client_id for hierarchy (standard clients point to their SAAS admin)
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS parent_client_id uuid REFERENCES clients(id) ON DELETE CASCADE;

-- Add subdomain for SAAS admin clients
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS subdomain varchar(100);

-- Add unique constraint for subdomain AFTER migration
CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_subdomain_unique ON clients(subdomain) WHERE subdomain IS NOT NULL;

-- Add branding configuration (logo, colors, css, etc.)
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS branding_config jsonb DEFAULT '{}'::jsonb;

-- Add monetization configuration (payment processor, pricing model, etc.)
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS monetization_config jsonb DEFAULT '{}'::jsonb;

-- Add registration settings (public registration, email domains, etc.)
ALTER TABLE clients
ADD COLUMN IF NOT EXISTS registration_settings jsonb DEFAULT '{}'::jsonb;

-- ============================================================================
-- STEP 3: Migrate existing data
-- ============================================================================

-- Update System Client to be platform type (no parent needed)
UPDATE clients
SET client_type = 'platform'
WHERE name = 'System Client'
   OR id = '00000000-0000-0000-0000-000000000002';

-- For any other existing standard clients without parents, make them platform clients
UPDATE clients
SET client_type = 'platform'
WHERE client_type = 'standard'
  AND parent_client_id IS NULL;

-- ============================================================================
-- STEP 4: Create indexes for performance
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_clients_type ON clients(client_type);
CREATE INDEX IF NOT EXISTS idx_clients_parent ON clients(parent_client_id);
CREATE INDEX IF NOT EXISTS idx_clients_subdomain ON clients(subdomain);

-- ============================================================================
-- STEP 5: Add constraints for data integrity (now that data is clean)
-- ============================================================================

-- Constraint: standard clients MUST have a parent
DO $$ BEGIN
    ALTER TABLE clients
    ADD CONSTRAINT chk_standard_has_parent
    CHECK (
        (client_type != 'standard') OR
        (client_type = 'standard' AND parent_client_id IS NOT NULL)
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Constraint: platform and saas_admin clients CANNOT have a parent
DO $$ BEGIN
    ALTER TABLE clients
    ADD CONSTRAINT chk_platform_no_parent
    CHECK (
        (client_type = 'standard') OR
        (client_type IN ('platform', 'saas_admin') AND parent_client_id IS NULL)
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Constraint: only saas_admin clients can have subdomains
DO $$ BEGIN
    ALTER TABLE clients
    ADD CONSTRAINT chk_subdomain_only_saas_admin
    CHECK (
        (subdomain IS NULL) OR
        (subdomain IS NOT NULL AND client_type = 'saas_admin')
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ============================================================================
-- STEP 6: Add comments for documentation
-- ============================================================================

COMMENT ON COLUMN clients.client_type IS 'Type of client: platform (super admin), saas_admin (reseller), standard (end user)';
COMMENT ON COLUMN clients.parent_client_id IS 'For standard clients: references their SAAS admin parent. NULL for platform and saas_admin.';
COMMENT ON COLUMN clients.subdomain IS 'Unique subdomain for saas_admin clients (e.g., "acmecorp" for acmecorp.prompt-machine.com)';
COMMENT ON COLUMN clients.branding_config IS 'Custom branding for saas_admin: logo, colors, css, favicon, etc.';
COMMENT ON COLUMN clients.monetization_config IS 'Monetization settings for saas_admin: payment processor, pricing model, etc.';
COMMENT ON COLUMN clients.registration_settings IS 'Registration settings for saas_admin: public registration, email whitelist, default package, etc.';

-- ============================================================================
-- STEP 7: Verify migration
-- ============================================================================

DO $$
DECLARE
    platform_count integer;
    standard_count integer;
    total_count integer;
BEGIN
    SELECT COUNT(*) INTO platform_count FROM clients WHERE client_type = 'platform';
    SELECT COUNT(*) INTO standard_count FROM clients WHERE client_type = 'standard';
    SELECT COUNT(*) INTO total_count FROM clients;

    RAISE NOTICE '=================================================';
    RAISE NOTICE 'Migration 001 Complete!';
    RAISE NOTICE '=================================================';
    RAISE NOTICE 'Platform clients: %', platform_count;
    RAISE NOTICE 'Standard clients: %', standard_count;
    RAISE NOTICE 'Total clients: %', total_count;
    RAISE NOTICE '=================================================';
END $$;

-- ============================================================================
-- Migration complete
-- ============================================================================
