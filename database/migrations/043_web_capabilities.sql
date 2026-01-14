-- Migration 043: Add Web Capabilities
-- Adds web fetching and content extraction capabilities
-- Created: 2026-01-05

BEGIN;

-- Add web category if it doesn't exist
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES (
    'web',
    'Web & Content',
    'Web page fetching and content extraction capabilities',
    'fa-globe',
    18  -- After api category
)
ON CONFLICT (key) DO NOTHING;

-- Add web capabilities
INSERT INTO capabilities (
    capability_key,
    category_key,
    name,
    description,
    risk_level,
    min_tier,
    auto_approve,
    default_rate_limit,
    credits_per_call,
    requires_conditions,
    config_schema,
    handler_type,
    is_active,
    is_beta
) VALUES
-- Fetch full page content
(
    'web.fetch.page',
    'web',
    'Fetch Web Page',
    'Fetch a web page and extract its content, metadata, and optionally links and images',
    'medium',
    'basic',
    true,
    '100/hour',
    2,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"},"includeLinks":{"type":"boolean","default":false},"includeImages":{"type":"boolean","default":false}},"required":["url"]}',
    'internal',
    true,
    false
),
-- Fetch metadata only
(
    'web.fetch.metadata',
    'web',
    'Fetch Page Metadata',
    'Fetch only the metadata (title, description, OpenGraph, etc.) from a web page',
    'low',
    'free',
    true,
    '200/hour',
    1,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"}},"required":["url"]}',
    'internal',
    true,
    false
),
-- Fetch text content only
(
    'web.fetch.text',
    'web',
    'Fetch Page Text',
    'Fetch and extract only the text content from a web page (stripped of HTML)',
    'low',
    'free',
    true,
    '200/hour',
    1,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"},"maxLength":{"type":"integer","default":5000,"description":"Maximum text length to return"}},"required":["url"]}',
    'internal',
    true,
    false
),
-- Extract links
(
    'web.extract.links',
    'web',
    'Extract Links',
    'Extract all links from a web page with their text and external/internal classification',
    'low',
    'free',
    true,
    '200/hour',
    1,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"},"limit":{"type":"integer","default":50,"description":"Maximum number of links to return"}},"required":["url"]}',
    'internal',
    true,
    false
),
-- Extract headings
(
    'web.extract.headings',
    'web',
    'Extract Headings',
    'Extract heading structure (H1-H6) from a web page for outline generation',
    'low',
    'free',
    true,
    '200/hour',
    1,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"}},"required":["url"]}',
    'internal',
    true,
    false
),
-- Extract images
(
    'web.extract.images',
    'web',
    'Extract Images',
    'Extract all images from a web page with their URLs, alt text, and dimensions if available',
    'medium',
    'basic',
    true,
    '100/hour',
    2,
    '[]',
    '{"type":"object","properties":{"url":{"type":"string","description":"URL to fetch"},"limit":{"type":"integer","default":20,"description":"Maximum number of images to return"}},"required":["url"]}',
    'internal',
    true,
    false
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level,
    config_schema = EXCLUDED.config_schema,
    is_active = EXCLUDED.is_active;

COMMIT;

-- Verify insertion
SELECT
    c.capability_key,
    c.name,
    c.risk_level,
    cc.name as category
FROM capabilities c
JOIN capability_categories cc ON c.category_key = cc.key
WHERE c.category_key = 'web'
ORDER BY c.capability_key;
