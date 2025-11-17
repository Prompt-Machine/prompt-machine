-- ============================================================================
-- Prompt Machine v1.5.0-beta Migration
-- THIS FILE MUST BE RUN BY DATABASE ADMINISTRATOR with SUPERUSER privileges
-- ============================================================================

-- Grant schema privileges to application user
GRANT CREATE ON SCHEMA public TO promptmachine_user061619;
GRANT USAGE ON SCHEMA public TO promptmachine_user061619;

-- Now run the migration
\i /opt/prompt-machine/database/migration-v1.5.0-beta-simple.sql

-- Grant table privileges
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO promptmachine_user061619;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO promptmachine_user061619;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO promptmachine_user061619;

-- Set default privileges for future objects
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO promptmachine_user061619;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO promptmachine_user061619;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO promptmachine_user061619;

SELECT 'Migration v1.5.0-beta completed! Please verify tables were created.' as status;
