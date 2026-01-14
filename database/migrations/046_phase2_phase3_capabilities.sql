-- =====================================================
-- PHASE 2 & PHASE 3 CAPABILITIES
-- Migration: 046_phase2_phase3_capabilities.sql
-- Description: Register chart, time, geo, doc, seo, ecommerce, social, legal capabilities
-- Version: 1.0.0
-- Date: 2026-01-05
-- =====================================================

-- ======================
-- ADD CHART CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('chart', 'Charts & Visualization', 'Chart data preparation and visualization utilities', 'fa-chart-bar', 22)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD TIME CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('time', 'Date & Time', 'Date/time parsing, formatting, and calculations', 'fa-clock', 23)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD GEO CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('geo', 'Geographic', 'Geographic calculations and location utilities', 'fa-map-marker-alt', 24)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD DOC CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('doc', 'Documents', 'Document generation and text processing', 'fa-file-alt', 25)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD SEO CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('seo', 'SEO & Marketing', 'SEO analysis, meta tags, and marketing utilities', 'fa-search', 26)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD ECOMMERCE CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('ecommerce', 'E-commerce', 'Shopping cart, pricing, and commerce utilities', 'fa-shopping-cart', 27)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD SOCIAL CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('social', 'Social Media', 'Social sharing, formatting, and engagement', 'fa-share-alt', 28)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- ADD LEGAL CATEGORY
-- ======================
INSERT INTO capability_categories (key, name, description, icon, sort_order)
VALUES ('legal', 'Legal & Compliance', 'Legal documents, disclaimers, and compliance', 'fa-gavel', 29)
ON CONFLICT (key) DO NOTHING;

-- ======================
-- CHART CAPABILITIES (Phase 2)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('chart.data.line', 'chart', 'Line Chart Data', 'Prepare data for line charts', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.data.bar', 'chart', 'Bar Chart Data', 'Prepare data for bar charts', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.data.pie', 'chart', 'Pie Chart Data', 'Prepare data for pie/donut charts', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.data.scatter', 'chart', 'Scatter Plot Data', 'Prepare data for scatter plots', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.data.histogram', 'chart', 'Histogram Data', 'Generate histogram bins from data', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.data.area', 'chart', 'Area Chart Data', 'Prepare data for area charts', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.transform.normalize', 'chart', 'Normalize Data', 'Normalize data to 0-100 range', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.transform.aggregate', 'chart', 'Aggregate Data', 'Aggregate data by time period', 'low', true, '500/hour', 'free', 'internal', '{}'),
('chart.transform.cumulative', 'chart', 'Cumulative Data', 'Convert to cumulative values', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.colors.palette', 'chart', 'Color Palette', 'Generate chart color palettes', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.colors.gradient', 'chart', 'Color Gradient', 'Generate gradient colors', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('chart.stats.trend', 'chart', 'Trend Line', 'Calculate trend line (linear regression)', 'low', true, '500/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- TIME CAPABILITIES (Phase 2)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('time.parse', 'time', 'Parse Date', 'Parse date strings into components', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.format', 'time', 'Format Date', 'Format dates with custom patterns', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.diff', 'time', 'Date Difference', 'Calculate difference between dates', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.add', 'time', 'Add to Date', 'Add time units to a date', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.subtract', 'time', 'Subtract from Date', 'Subtract time units from a date', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.compare', 'time', 'Compare Dates', 'Compare two dates', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.range', 'time', 'Date Range', 'Generate date ranges', 'low', true, '500/hour', 'free', 'internal', '{}'),
('time.timezone', 'time', 'Timezone Convert', 'Convert between timezones', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.business.days', 'time', 'Business Days', 'Count business days between dates', 'low', true, '500/hour', 'free', 'internal', '{}'),
('time.business.add', 'time', 'Add Business Days', 'Add business days to a date', 'low', true, '500/hour', 'free', 'internal', '{}'),
('time.relative', 'time', 'Relative Time', 'Get relative time (e.g., "2 hours ago")', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.parts', 'time', 'Date Parts', 'Extract date components', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.now', 'time', 'Current Time', 'Get current timestamp', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('time.validate', 'time', 'Validate Date', 'Validate date format and value', 'low', true, '1000/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- GEO CAPABILITIES (Phase 2)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('geo.distance', 'geo', 'Calculate Distance', 'Calculate distance between coordinates', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.bounds', 'geo', 'Check Bounds', 'Check if point is within bounds', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.center', 'geo', 'Find Center', 'Find center point of coordinates', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.bearing', 'geo', 'Calculate Bearing', 'Calculate bearing between points', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.destination', 'geo', 'Find Destination', 'Find destination from bearing/distance', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.validate', 'geo', 'Validate Coordinates', 'Validate lat/lon coordinates', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.format', 'geo', 'Format Coordinates', 'Format coordinates (DMS, decimal)', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.bbox', 'geo', 'Bounding Box', 'Calculate bounding box around point', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('geo.nearby', 'geo', 'Find Nearby', 'Find nearby points from list', 'low', true, '500/hour', 'free', 'internal', '{}'),
('geo.country.info', 'geo', 'Country Info', 'Get country information by code', 'low', true, '1000/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- DOC CAPABILITIES (Phase 2)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('doc.markdown.generate', 'doc', 'Generate Markdown', 'Generate markdown from structured data', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.markdown.parse', 'doc', 'Parse Markdown', 'Parse markdown to structured data', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.html.generate', 'doc', 'Generate HTML', 'Generate HTML from structured data', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.html.strip', 'doc', 'Strip HTML', 'Strip HTML tags from text', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('doc.table.generate', 'doc', 'Generate Table', 'Generate markdown/HTML tables', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.table.parse', 'doc', 'Parse Table', 'Parse tables to structured data', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.list.generate', 'doc', 'Generate List', 'Generate formatted lists', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('doc.template.fill', 'doc', 'Fill Template', 'Fill template with data', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.excerpt.create', 'doc', 'Create Excerpt', 'Create excerpts from content', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('doc.toc.generate', 'doc', 'Generate TOC', 'Generate table of contents', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.cite.format', 'doc', 'Format Citation', 'Format citations (APA, MLA, etc.)', 'low', true, '500/hour', 'free', 'internal', '{}'),
('doc.outline.create', 'doc', 'Create Outline', 'Create document outline', 'low', true, '500/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- SEO CAPABILITIES (Phase 3)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('seo.meta.generate', 'seo', 'Generate Meta Tags', 'Generate SEO meta tags', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.meta.analyze', 'seo', 'Analyze Meta', 'Analyze existing meta tags', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.keywords.extract', 'seo', 'Extract Keywords', 'Extract keywords from content', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.keywords.density', 'seo', 'Keyword Density', 'Calculate keyword density', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.readability.score', 'seo', 'Readability Score', 'Calculate readability scores', 'low', true, '300/hour', 'free', 'internal', '{}'),
('seo.heading.analyze', 'seo', 'Analyze Headings', 'Analyze heading structure', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.links.analyze', 'seo', 'Analyze Links', 'Analyze internal/external links', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.schema.generate', 'seo', 'Generate Schema', 'Generate schema.org markup', 'low', true, '300/hour', 'free', 'internal', '{}'),
('seo.sitemap.entry', 'seo', 'Sitemap Entry', 'Generate sitemap XML entry', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.robots.generate', 'seo', 'Generate Robots', 'Generate robots.txt content', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.canonical.generate', 'seo', 'Generate Canonical', 'Generate canonical URL', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.opengraph.generate', 'seo', 'Generate OpenGraph', 'Generate OpenGraph tags', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.twitter.generate', 'seo', 'Generate Twitter Card', 'Generate Twitter Card tags', 'low', true, '500/hour', 'free', 'internal', '{}'),
('seo.audit.basic', 'seo', 'Basic SEO Audit', 'Perform basic SEO audit', 'low', true, '200/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- ECOMMERCE CAPABILITIES (Phase 3)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('ecommerce.cart.calculate', 'ecommerce', 'Calculate Cart', 'Calculate cart totals', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.cart.discount', 'ecommerce', 'Apply Discount', 'Apply discount to amount', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.price.format', 'ecommerce', 'Format Price', 'Format price for display', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.price.convert', 'ecommerce', 'Convert Currency', 'Convert between currencies', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.tax.calculate', 'ecommerce', 'Calculate Tax', 'Calculate taxes', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.shipping.estimate', 'ecommerce', 'Estimate Shipping', 'Estimate shipping cost', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.shipping.rates', 'ecommerce', 'Shipping Rates', 'Get all shipping rates', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.inventory.check', 'ecommerce', 'Check Inventory', 'Check inventory levels', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.inventory.status', 'ecommerce', 'Inventory Status', 'Get inventory status label', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.sku.generate', 'ecommerce', 'Generate SKU', 'Generate SKU codes', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.order.number', 'ecommerce', 'Order Number', 'Generate order numbers', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.coupon.validate', 'ecommerce', 'Validate Coupon', 'Validate coupon codes', 'low', true, '500/hour', 'free', 'internal', '{}'),
('ecommerce.margin.calculate', 'ecommerce', 'Calculate Margin', 'Calculate profit margin', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('ecommerce.bundle.price', 'ecommerce', 'Bundle Price', 'Calculate bundle pricing', 'low', true, '500/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- SOCIAL CAPABILITIES (Phase 3)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('social.share.urls', 'social', 'Share URLs', 'Generate share URLs for platforms', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('social.share.buttons', 'social', 'Share Buttons', 'Generate HTML share buttons', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.post.format', 'social', 'Format Post', 'Format content for social platforms', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.post.truncate', 'social', 'Truncate Post', 'Truncate post to platform limit', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.hashtag.generate', 'social', 'Generate Hashtags', 'Generate relevant hashtags', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.hashtag.parse', 'social', 'Parse Hashtags', 'Parse hashtags from text', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('social.mention.parse', 'social', 'Parse Mentions', 'Parse mentions from text', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('social.handle.validate', 'social', 'Validate Handle', 'Validate social handle', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('social.handle.format', 'social', 'Format Handle', 'Format social handle', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('social.embed.code', 'social', 'Embed Code', 'Generate embed codes', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.analytics.engagement', 'social', 'Engagement Metrics', 'Calculate engagement metrics', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.analytics.rate', 'social', 'Engagement Rate', 'Calculate engagement rate', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.schedule.optimal', 'social', 'Optimal Posting', 'Suggest optimal posting times', 'low', true, '500/hour', 'free', 'internal', '{}'),
('social.character.count', 'social', 'Character Count', 'Count characters for platform', 'low', true, '1000/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- LEGAL CAPABILITIES (Phase 3)
-- ======================
INSERT INTO capabilities (
    capability_key, category_key, name, description,
    risk_level, auto_approve, default_rate_limit, min_tier,
    handler_type, handler_config
) VALUES
('legal.disclaimer.generate', 'legal', 'Generate Disclaimer', 'Generate general disclaimers', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.disclaimer.medical', 'legal', 'Medical Disclaimer', 'Generate medical disclaimer', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.disclaimer.financial', 'legal', 'Financial Disclaimer', 'Generate financial disclaimer', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.disclaimer.affiliate', 'legal', 'Affiliate Disclaimer', 'Generate affiliate disclosure', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.privacy.sections', 'legal', 'Privacy Sections', 'Generate privacy policy sections', 'low', true, '300/hour', 'free', 'internal', '{}'),
('legal.terms.sections', 'legal', 'Terms Sections', 'Generate terms of service sections', 'low', true, '300/hour', 'free', 'internal', '{}'),
('legal.cookie.notice', 'legal', 'Cookie Notice', 'Generate cookie notice banner', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.cookie.categories', 'legal', 'Cookie Categories', 'Get cookie category information', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.copyright.notice', 'legal', 'Copyright Notice', 'Generate copyright notice', 'low', true, '1000/hour', 'free', 'internal', '{}'),
('legal.gdpr.rights', 'legal', 'GDPR Rights', 'Generate GDPR rights information', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.ccpa.rights', 'legal', 'CCPA Rights', 'Generate CCPA rights information', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.age.gate', 'legal', 'Age Gate', 'Generate age verification content', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.license.info', 'legal', 'License Info', 'Get software license information', 'low', true, '500/hour', 'free', 'internal', '{}'),
('legal.accessibility.statement', 'legal', 'Accessibility', 'Generate accessibility statement', 'low', true, '500/hour', 'free', 'internal', '{}')
ON CONFLICT (capability_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    risk_level = EXCLUDED.risk_level;

-- ======================
-- LOG MIGRATION
-- ======================
INSERT INTO system_settings (key, value, type, description)
VALUES ('migration_046_phase2_phase3', 'completed', 'string', 'Phase 2 & Phase 3 capabilities registered')
ON CONFLICT (key) DO UPDATE SET value = 'completed', updated_at = NOW();

-- ======================
-- COMPLETION MESSAGE
-- ======================
DO $$
BEGIN
    RAISE NOTICE 'Phase 2 & Phase 3 Capabilities Registered Successfully!';
    RAISE NOTICE 'Phase 2: chart (12), time (14), geo (10), doc (12) = 48 capabilities';
    RAISE NOTICE 'Phase 3: seo (14), ecommerce (14), social (14), legal (14) = 56 capabilities';
    RAISE NOTICE 'Total new capabilities: 104';
    RAISE NOTICE 'New categories: 8';
END $$;
