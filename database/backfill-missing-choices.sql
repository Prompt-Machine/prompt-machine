-- ========================================
-- Backfill Missing Project Choices
-- Fixes the bug where select/checkbox/radio fields were created without choices
-- ========================================

-- This script extracts choices from project metadata and populates project_choices table

DO $$
DECLARE
    proj RECORD;
    field RECORD;
    field_design JSONB;
    choice_item TEXT;
    choice_index INT;
BEGIN
    -- Loop through all projects with enhanced_demo metadata
    FOR proj IN
        SELECT id, metadata
        FROM projects
        WHERE metadata::text LIKE '%enhanced_demo%'
           OR metadata::text LIKE '%architecture%'
    LOOP
        -- Check if architecture.fieldDesign exists
        IF proj.metadata ? 'architecture' AND
           proj.metadata->'architecture' ? 'fieldDesign' THEN

            -- Loop through each field design in architecture
            FOR field_design IN
                SELECT * FROM jsonb_array_elements(proj.metadata->'architecture'->'fieldDesign')
            LOOP
                -- Check if this is a choice field (select, checkbox, radio)
                IF field_design->>'type' IN ('select', 'checkbox', 'radio') THEN

                    -- Find the corresponding project_field
                    FOR field IN
                        SELECT id, field_name, field_type
                        FROM project_fields
                        WHERE project_id = proj.id
                          AND field_name = field_design->>'name'
                          AND field_type IN ('select', 'checkbox', 'radio')
                    LOOP
                        -- Check if choices already exist
                        IF NOT EXISTS (
                            SELECT 1 FROM project_choices WHERE field_id = field.id
                        ) THEN

                            -- Extract choices from either "choices" or "options" array
                            choice_index := 0;

                            -- Try "choices" first, then "options"
                            IF field_design ? 'choices' THEN
                                FOR choice_item IN
                                    SELECT * FROM jsonb_array_elements_text(field_design->'choices')
                                LOOP
                                    INSERT INTO project_choices (
                                        id, field_id, choice_value, choice_label,
                                        choice_weight, sort_order, created_at
                                    ) VALUES (
                                        uuid_generate_v4(),
                                        field.id,
                                        lower(regexp_replace(choice_item, '[^a-zA-Z0-9]', '_', 'g')),
                                        choice_item,
                                        1.0,
                                        choice_index,
                                        NOW()
                                    );
                                    choice_index := choice_index + 1;
                                END LOOP;
                            ELSIF field_design ? 'options' THEN
                                FOR choice_item IN
                                    SELECT * FROM jsonb_array_elements_text(field_design->'options')
                                LOOP
                                    INSERT INTO project_choices (
                                        id, field_id, choice_value, choice_label,
                                        choice_weight, sort_order, created_at
                                    ) VALUES (
                                        uuid_generate_v4(),
                                        field.id,
                                        lower(regexp_replace(choice_item, '[^a-zA-Z0-9]', '_', 'g')),
                                        choice_item,
                                        1.0,
                                        choice_index,
                                        NOW()
                                    );
                                    choice_index := choice_index + 1;
                                END LOOP;
                            END IF;

                            RAISE NOTICE 'Backfilled % choices for field % (ID: %)',
                                choice_index, field.field_name, field.id;
                        END IF;
                    END LOOP;
                END IF;
            END LOOP;
        END IF;
    END LOOP;

    RAISE NOTICE 'Backfill complete!';
END $$;

-- Verify the results
SELECT
    p.name as project_name,
    pf.field_name,
    pf.field_type,
    COUNT(pc.id) as choice_count
FROM projects p
JOIN project_fields pf ON pf.project_id = p.id
LEFT JOIN project_choices pc ON pc.field_id = pf.id
WHERE pf.field_type IN ('select', 'checkbox', 'radio')
  AND (p.metadata::text LIKE '%enhanced_demo%' OR p.metadata::text LIKE '%architecture%')
GROUP BY p.name, pf.field_name, pf.field_type
ORDER BY p.name, pf.field_name;
