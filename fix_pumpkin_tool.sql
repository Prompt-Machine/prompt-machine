-- =============================================================================
-- IMMEDIATE FIX: Basic Pumpkin Carving Template Creator
-- Issue: Tool generates meta-level responses about building tools instead of
--        executing the tool's actual functionality
-- Root Cause: Broken prompt_system (meta-level) and prompt_template (generic)
-- Date: October 31, 2025
-- =============================================================================

BEGIN;

-- Display current broken state
SELECT
    'BEFORE FIX' as status,
    id,
    name,
    prompt_system,
    prompt_template
FROM projects
WHERE id = '35de952a-5fd7-45ed-86fc-87cd37f4f785';

-- Apply fix: Update to execution-focused prompts
UPDATE projects
SET
    prompt_system = 'You are an AI assistant specialized in creating printable pumpkin carving templates. When a user provides pumpkin dimensions and design preferences, generate a detailed, ready-to-use carving template with clear instructions. The template should be optimized for printing on standard 8.5x11 inch paper and include measurements, cutting guidelines, and design placement instructions.',

    prompt_template = 'Create a complete, printable pumpkin carving template with these specifications:

Carving Area Dimensions: {{pumpkin_height}} inches height x {{pumpkin_width}} inches width
Design Type: {{design_type}}
Design Details: {{custom_design_description}}

Generate a detailed carving template that includes:
1. Scaled design that fits within the specified dimensions
2. Clear cutting lines and shading instructions
3. Placement guidelines for centering on the pumpkin
4. Difficulty rating and estimated carving time
5. Step-by-step carving instructions
6. Safety tips

Output the template in a format ready for printing on 8.5x11 inch paper with printer-friendly black and white design.',

    updated_at = NOW()
WHERE id = '35de952a-5fd7-45ed-86fc-87cd37f4f785';

-- Display updated state
SELECT
    'AFTER FIX' as status,
    id,
    name,
    prompt_system,
    prompt_template,
    updated_at
FROM projects
WHERE id = '35de952a-5fd7-45ed-86fc-87cd37f4f785';

-- Show the tool's fields for reference
SELECT
    'TOOL FIELDS' as info,
    field_name,
    field_label,
    field_type,
    field_required
FROM project_fields
WHERE project_id = '35de952a-5fd7-45ed-86fc-87cd37f4f785'
ORDER BY sort_order;

COMMIT;

-- =============================================================================
-- TESTING INSTRUCTIONS
-- =============================================================================
-- 1. Apply this fix:
--    source .env
--    export PGPASSWORD=$DB_PASSWORD
--    psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f fix_pumpkin_tool.sql
--
-- 2. Test via API:
--    curl -X POST https://api.prompt-machine.com/api/tools/execute \
--      -H "Content-Type: application/json" \
--      -d '{
--        "tool_id": "35de952a-5fd7-45ed-86fc-87cd37f4f785",
--        "inputs": {
--          "pumpkin_height": 10,
--          "pumpkin_width": 8,
--          "design_type": "classic",
--          "custom_design_description": "Traditional jack-o-lantern face"
--        }
--      }'
--
-- 3. Expected output: Actual carving template with instructions
--    NOT: Meta-level response about how to build a tool
-- =============================================================================
