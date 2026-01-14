-- =====================================================
-- TEXT, MATH, AND FORMAT CAPABILITIES
-- Migration: 045_text_math_format_capabilities.sql
-- Description: Register text processing, math, and formatting capabilities
-- Version: 1.0.0
-- Date: 2026-01-05
-- =====================================================

-- ======================
-- ADD TEXT CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('text', 'Text Processing', 'Text manipulation, analysis, and transformation', 'fa-font', 19)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD MATH CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('math', 'Math & Calculations', 'Mathematical operations, statistics, and conversions', 'fa-calculator', 20)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD FORMAT CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('format', 'Data Formatting', 'Number, date, and display formatting', 'fa-align-left', 21)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- TEXT CAPABILITIES
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
-- Text transformation
(
    'text.transform.case',
    'text',
    'Transform Text Case',
    'Change text case (upper, lower, title, sentence, camel, snake, kebab)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.transform.slug',
    'text',
    'Generate URL Slug',
    'Convert text to URL-safe slug format',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.transform.trim',
    'text',
    'Trim Whitespace',
    'Remove leading, trailing, or all extra whitespace',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Text counting
(
    'text.count.words',
    'text',
    'Count Words',
    'Count words in text with unique word count',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.count.chars',
    'text',
    'Count Characters',
    'Count characters with breakdown (letters, digits, spaces)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.count.lines',
    'text',
    'Count Lines',
    'Count lines with empty/non-empty breakdown',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Text extraction
(
    'text.extract.emails',
    'text',
    'Extract Emails',
    'Extract email addresses from text',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.extract.urls',
    'text',
    'Extract URLs',
    'Extract URLs from text',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.extract.numbers',
    'text',
    'Extract Numbers',
    'Extract numbers from text with sum and average',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
-- Text operations
(
    'text.search.replace',
    'text',
    'Search and Replace',
    'Find and replace text with regex support',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.split',
    'text',
    'Split Text',
    'Split text by delimiter into parts',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.join',
    'text',
    'Join Text',
    'Join array of strings with delimiter',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.truncate',
    'text',
    'Truncate Text',
    'Truncate text to length with word boundary option',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'text.diff.compare',
    'text',
    'Compare Texts',
    'Compare two texts for similarity',
    'low',
    true,
    '200/hour',
    'free',
    'internal',
    '{}'
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level,
    default_rate_limit = EXCLUDED.default_rate_limit;

-- ======================
-- MATH CAPABILITIES
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
-- Basic math
(
    'math.basic',
    'math',
    'Basic Arithmetic',
    'Add, subtract, multiply, divide, modulo, power operations',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.percentage',
    'math',
    'Percentage Calculations',
    'Calculate percentages (of, is, change, add, subtract)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.round',
    'math',
    'Round Numbers',
    'Round numbers (round, floor, ceil, truncate)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Statistics
(
    'math.stats.sum',
    'math',
    'Sum Numbers',
    'Calculate sum of numbers',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.stats.average',
    'math',
    'Calculate Average',
    'Calculate mean, geometric, or harmonic average',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.stats.minmax',
    'math',
    'Min/Max Values',
    'Find minimum and maximum values',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.stats.median',
    'math',
    'Calculate Median',
    'Find median value of numbers',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.stats.stddev',
    'math',
    'Standard Deviation',
    'Calculate standard deviation and variance',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
-- Conversions
(
    'math.convert.units',
    'math',
    'Unit Conversion',
    'Convert between units (length, weight, volume, temperature, time, data)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Random
(
    'math.random',
    'math',
    'Random Numbers',
    'Generate random numbers with range and uniqueness options',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
-- Financial
(
    'math.financial.interest',
    'math',
    'Interest Calculation',
    'Calculate simple interest',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.financial.compound',
    'math',
    'Compound Interest',
    'Calculate compound interest',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'math.financial.loan',
    'math',
    'Loan Calculator',
    'Calculate loan payments (monthly payment, total interest)',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level,
    default_rate_limit = EXCLUDED.default_rate_limit;

-- ======================
-- FORMAT CAPABILITIES
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
-- Number formatting
(
    'format.number',
    'format',
    'Format Number',
    'Format numbers with locale, decimals, and notation',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.currency',
    'format',
    'Format Currency',
    'Format numbers as currency with locale support',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Date formatting
(
    'format.date',
    'format',
    'Format Date',
    'Format dates with locale, timezone, and custom patterns',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Other formats
(
    'format.phone',
    'format',
    'Format Phone',
    'Format phone numbers for different countries',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.bytes',
    'format',
    'Format Bytes',
    'Format file sizes (bytes to KB, MB, GB, etc.)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.duration',
    'format',
    'Format Duration',
    'Format time durations (seconds to human-readable)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.ordinal',
    'format',
    'Format Ordinal',
    'Convert numbers to ordinals (1st, 2nd, 3rd)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.pluralize',
    'format',
    'Pluralize Words',
    'Pluralize words based on count',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
-- Masking
(
    'format.mask',
    'format',
    'Mask Data',
    'Mask sensitive data (credit cards, SSN, emails, phones)',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
-- JSON and lists
(
    'format.json',
    'format',
    'Format JSON',
    'Pretty-print or minify JSON',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.list',
    'format',
    'Format List',
    'Format arrays as human-readable lists (and/or, oxford comma)',
    'low',
    true,
    '1000/hour',
    'free',
    'internal',
    '{}'
),
(
    'format.table',
    'format',
    'Format Table',
    'Format data as ASCII table',
    'low',
    true,
    '500/hour',
    'free',
    'internal',
    '{}'
)
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level,
    default_rate_limit = EXCLUDED.default_rate_limit;

-- ======================
-- LOG MIGRATION
-- ======================
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_045_text_math_format', 'completed', 'string', 'Text, Math, and Format capabilities registered')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();

-- ======================
-- COMPLETION MESSAGE
-- ======================
DO $$
BEGIN
    RAISE NOTICE 'Text, Math, and Format Capabilities Registered Successfully!';
    RAISE NOTICE 'New categories: text (14 capabilities), math (13 capabilities), format (12 capabilities)';
    RAISE NOTICE 'Total new capabilities: 39';
END $$;
