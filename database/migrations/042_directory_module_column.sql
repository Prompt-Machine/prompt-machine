-- Migration: Add module column to public_directory table
-- Purpose: Track which module (PE2, PE2.5, InstaVibe, Monetizer) each directory entry belongs to
-- Date: 2026-01-03

-- Add module column to track source module
ALTER TABLE public_directory
ADD COLUMN IF NOT EXISTS module VARCHAR(20);

-- Create index for efficient filtering by module
CREATE INDEX IF NOT EXISTS idx_public_directory_module ON public_directory(module);

-- Add constraint for valid module values
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'check_valid_module'
    ) THEN
        ALTER TABLE public_directory
        ADD CONSTRAINT check_valid_module
        CHECK (module IN ('pe2', 'pe25', 'instavibe', 'monetizer') OR module IS NULL);
    END IF;
END $$;

-- Backfill existing records based on source relationships

-- PE2.5 tools: source_type = 'tool' and source_id exists in pe25_deployments
UPDATE public_directory pd
SET module = 'pe25'
WHERE pd.source_type = 'tool'
  AND pd.module IS NULL
  AND EXISTS (SELECT 1 FROM pe25_deployments d WHERE d.id::text = pd.source_id::text);

-- InstaVibe tools: source_type = 'tool' and source_id exists in deployments (linked to instavibe_projects)
UPDATE public_directory pd
SET module = 'instavibe'
WHERE pd.source_type = 'tool'
  AND pd.module IS NULL
  AND EXISTS (
    SELECT 1 FROM deployments d
    JOIN instavibe_projects ip ON ip.id = d.project_id
    WHERE d.id::text = pd.source_id::text
  );

-- Monetizer content: source_type = 'content'
UPDATE public_directory pd
SET module = 'monetizer'
WHERE pd.source_type = 'content'
  AND pd.module IS NULL;

-- PE2 tools: any remaining tools (legacy)
UPDATE public_directory pd
SET module = 'pe2'
WHERE pd.source_type = 'tool'
  AND pd.module IS NULL;

-- Log results
DO $$
DECLARE
    pe25_count INTEGER;
    instavibe_count INTEGER;
    monetizer_count INTEGER;
    pe2_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO pe25_count FROM public_directory WHERE module = 'pe25';
    SELECT COUNT(*) INTO instavibe_count FROM public_directory WHERE module = 'instavibe';
    SELECT COUNT(*) INTO monetizer_count FROM public_directory WHERE module = 'monetizer';
    SELECT COUNT(*) INTO pe2_count FROM public_directory WHERE module = 'pe2';

    RAISE NOTICE 'Migration complete - PE2.5: %, InstaVibe: %, Monetizer: %, PE2: %',
        pe25_count, instavibe_count, monetizer_count, pe2_count;
END $$;
