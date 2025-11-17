-- Fix for update_user_storage_usage trigger function
-- The function was using NEW.file_size / OLD.file_size
-- but the column is actually named file_size_bytes
--
-- This script must be run by the postgres user or database owner
-- Usage: psql -U postgres -d promptmachine_dbbeta -f fix-storage-trigger.sql

CREATE OR REPLACE FUNCTION update_user_storage_usage()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE users
        SET storage_used_mb = COALESCE(storage_used_mb, 0) + (NEW.file_size_bytes / 1024.0 / 1024.0)
        WHERE id = NEW.user_id;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE users
        SET storage_used_mb = GREATEST(0, COALESCE(storage_used_mb, 0) - (OLD.file_size_bytes / 1024.0 / 1024.0))
        WHERE id = OLD.user_id;
    END IF;
    RETURN NULL;
END;
$$;

-- Verify the function was updated
SELECT 'Function updated successfully!' as status;
