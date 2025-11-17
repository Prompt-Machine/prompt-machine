-- ========================================
-- Fix AI Settings Audit Trigger
-- ========================================

-- Drop existing trigger function and recreate with better error handling
DROP FUNCTION IF EXISTS ai_settings_audit_trigger() CASCADE;

-- Recreate trigger function with proper error handling
CREATE OR REPLACE FUNCTION ai_settings_audit_trigger()
RETURNS TRIGGER AS $$
DECLARE
    current_user_id UUID;
BEGIN
    -- Try to get current user ID safely
    BEGIN
        current_user_id := current_setting('app.current_user_id', true)::UUID;
    EXCEPTION WHEN OTHERS THEN
        current_user_id := NULL;
    END;

    INSERT INTO ai_settings_audit (
        table_name,
        record_id,
        action,
        user_id,
        old_values,
        new_values,
        changed_fields,
        created_at
    ) VALUES (
        TG_TABLE_NAME,
        COALESCE(NEW.id, OLD.id),
        TG_OP,
        COALESCE(NEW.updated_by, current_user_id),
        CASE WHEN TG_OP = 'DELETE' OR TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END,
        CASE WHEN TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN to_jsonb(NEW) ELSE NULL END,
        CASE
            WHEN TG_OP = 'UPDATE' THEN
                ARRAY(
                    SELECT jsonb_object_keys(to_jsonb(NEW))
                    WHERE to_jsonb(NEW) != to_jsonb(OLD)
                )
            ELSE NULL
        END,
        NOW()
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Reapply audit triggers to all AI settings tables
CREATE TRIGGER ai_providers_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_providers
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();

CREATE TRIGGER ai_global_settings_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_global_settings
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();

CREATE TRIGGER ai_module_settings_audit
    AFTER INSERT OR UPDATE OR DELETE ON ai_module_settings
    FOR EACH ROW EXECUTE FUNCTION ai_settings_audit_trigger();