-- =====================================================
-- AI Content Monetizer Module
-- Migration 039: Core tables for affiliate content system
-- =====================================================

-- Affiliate programs/networks that users can connect
CREATE TABLE IF NOT EXISTS monetizer_affiliate_programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    program_type VARCHAR(50) NOT NULL DEFAULT 'affiliate', -- affiliate, adsense, amazon, custom
    network VARCHAR(50), -- amazon, cj, shareasale, impact, etc.
    tracking_param VARCHAR(50) DEFAULT 'ref', -- URL parameter for tracking
    affiliate_id VARCHAR(255), -- User's affiliate ID
    commission_rate DECIMAL(5,2), -- e.g., 5.00 for 5%
    cookie_days INTEGER DEFAULT 30,
    notes TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Campaigns - collections of related content
CREATE TABLE IF NOT EXISTS monetizer_campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    description TEXT,
    niche VARCHAR(100), -- finance, tech, health, lifestyle, etc.
    default_affiliate_program_id UUID REFERENCES monetizer_affiliate_programs(id) ON DELETE SET NULL,
    default_content_type VARCHAR(50) DEFAULT 'review', -- review, comparison, listicle, guide, landing
    default_tone VARCHAR(50) DEFAULT 'professional', -- professional, casual, enthusiastic, educational
    target_audience TEXT,
    seo_keywords TEXT[], -- Array of target keywords
    status VARCHAR(20) DEFAULT 'active', -- active, paused, archived
    content_count INTEGER DEFAULT 0,
    total_views INTEGER DEFAULT 0,
    total_clicks INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Individual content pieces
CREATE TABLE IF NOT EXISTS monetizer_content (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES monetizer_campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Content identification
    title VARCHAR(300) NOT NULL,
    slug VARCHAR(300) NOT NULL,
    subdomain VARCHAR(100), -- For deployed pages

    -- Source/research
    product_url TEXT, -- URL that was researched
    product_name VARCHAR(200),
    product_data JSONB, -- Cached research data from web fetch

    -- Affiliate setup
    affiliate_program_id UUID REFERENCES monetizer_affiliate_programs(id) ON DELETE SET NULL,
    affiliate_link TEXT, -- The actual affiliate URL
    additional_affiliate_links JSONB, -- For comparison/listicle pages with multiple products

    -- Content configuration
    content_type VARCHAR(50) NOT NULL DEFAULT 'review',
    tone VARCHAR(50) DEFAULT 'professional',
    target_word_count INTEGER DEFAULT 1000,
    seo_keywords TEXT[],

    -- Generated content
    meta_title VARCHAR(200),
    meta_description VARCHAR(320),
    content_html TEXT, -- The generated HTML content
    content_markdown TEXT, -- Markdown version
    featured_image_url TEXT,

    -- Deployment
    status VARCHAR(20) DEFAULT 'draft', -- draft, review, published, archived
    is_deployed BOOLEAN DEFAULT false,
    deployed_at TIMESTAMPTZ,
    deployment_url TEXT, -- Full URL when deployed

    -- Settings
    show_ads BOOLEAN DEFAULT true,
    ad_positions JSONB DEFAULT '["header", "mid-content", "footer"]',
    cta_style VARCHAR(50) DEFAULT 'button', -- button, banner, inline

    -- Analytics (denormalized for quick access)
    view_count INTEGER DEFAULT 0,
    click_count INTEGER DEFAULT 0,
    conversion_count INTEGER DEFAULT 0,
    estimated_revenue DECIMAL(10,2) DEFAULT 0,

    -- Timestamps
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    last_regenerated_at TIMESTAMPTZ,

    UNIQUE(subdomain)
);

-- Content versions/history
CREATE TABLE IF NOT EXISTS monetizer_content_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES monetizer_content(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    title VARCHAR(300),
    content_html TEXT,
    content_markdown TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

-- Analytics - daily aggregates
CREATE TABLE IF NOT EXISTS monetizer_analytics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES monetizer_content(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES monetizer_campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,

    -- Metrics
    page_views INTEGER DEFAULT 0,
    unique_visitors INTEGER DEFAULT 0,
    affiliate_clicks INTEGER DEFAULT 0,
    ad_impressions INTEGER DEFAULT 0,
    ad_clicks INTEGER DEFAULT 0,
    time_on_page_seconds INTEGER DEFAULT 0,
    bounce_rate DECIMAL(5,2),

    -- Revenue
    affiliate_revenue DECIMAL(10,2) DEFAULT 0,
    ad_revenue DECIMAL(10,2) DEFAULT 0,
    total_revenue DECIMAL(10,2) DEFAULT 0,

    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(content_id, date)
);

-- Click tracking for affiliate links
CREATE TABLE IF NOT EXISTS monetizer_clicks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES monetizer_content(id) ON DELETE CASCADE,
    affiliate_program_id UUID REFERENCES monetizer_affiliate_programs(id),

    -- Click data
    clicked_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    referrer TEXT,
    country VARCHAR(2),
    device_type VARCHAR(20), -- desktop, mobile, tablet

    -- Conversion tracking
    converted BOOLEAN DEFAULT false,
    conversion_value DECIMAL(10,2),
    converted_at TIMESTAMPTZ
);

-- Templates for different content types
CREATE TABLE IF NOT EXISTS monetizer_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    content_type VARCHAR(50) NOT NULL,
    description TEXT,

    -- Template configuration
    system_prompt TEXT NOT NULL,
    content_structure JSONB, -- Sections, headings structure
    cta_templates JSONB, -- Call-to-action variations

    -- Styling
    page_template VARCHAR(50) DEFAULT 'modern', -- modern, minimal, bold, elegant
    color_scheme JSONB,

    is_system BOOLEAN DEFAULT false, -- Built-in vs user-created
    is_active BOOLEAN DEFAULT true,

    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_monetizer_campaigns_user ON monetizer_campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_monetizer_content_campaign ON monetizer_content(campaign_id);
CREATE INDEX IF NOT EXISTS idx_monetizer_content_user ON monetizer_content(user_id);
CREATE INDEX IF NOT EXISTS idx_monetizer_content_subdomain ON monetizer_content(subdomain) WHERE subdomain IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_monetizer_content_status ON monetizer_content(status);
CREATE INDEX IF NOT EXISTS idx_monetizer_analytics_content_date ON monetizer_analytics(content_id, date);
CREATE INDEX IF NOT EXISTS idx_monetizer_analytics_user_date ON monetizer_analytics(user_id, date);
CREATE INDEX IF NOT EXISTS idx_monetizer_clicks_content ON monetizer_clicks(content_id);
CREATE INDEX IF NOT EXISTS idx_monetizer_clicks_date ON monetizer_clicks(clicked_at);

-- Insert default templates
INSERT INTO monetizer_templates (name, content_type, description, system_prompt, content_structure, cta_templates, is_system) VALUES
(
    'Product Review',
    'review',
    'In-depth product review with pros/cons and recommendation',
    'You are an expert product reviewer. Write honest, detailed reviews that help readers make informed decisions. Include specific features, benefits, drawbacks, and a clear recommendation. Use a conversational but authoritative tone.',
    '{"sections": ["introduction", "overview", "features", "pros_cons", "pricing", "alternatives", "verdict", "cta"]}',
    '{"primary": "Check Current Price", "secondary": "Learn More", "urgency": "Limited Time Offer"}',
    true
),
(
    'Product Comparison',
    'comparison',
    'Side-by-side comparison of 2-4 products',
    'You are a comparison expert. Create fair, balanced comparisons that highlight the strengths of each option. Help readers choose the best product for their specific needs. Include a comparison table and clear winner recommendations for different use cases.',
    '{"sections": ["introduction", "quick_comparison_table", "product_breakdowns", "head_to_head", "best_for", "verdict"]}',
    '{"primary": "See Best Price", "secondary": "Compare Deals"}',
    true
),
(
    'Best Of Listicle',
    'listicle',
    'Top 5/10 list with multiple product recommendations',
    'You are a curator of the best products. Create engaging listicles that provide value while naturally incorporating affiliate recommendations. Each item should have a brief but compelling description. Start with your top pick.',
    '{"sections": ["introduction", "selection_criteria", "list_items", "honorable_mentions", "how_to_choose", "conclusion"]}',
    '{"primary": "Check Price", "secondary": "See Details"}',
    true
),
(
    'How-To Guide',
    'guide',
    'Tutorial/guide that features products as solutions',
    'You are a helpful expert creating step-by-step guides. Naturally recommend relevant products as solutions to problems within the guide. Focus on providing genuine value while incorporating affiliate products where they genuinely help.',
    '{"sections": ["introduction", "what_youll_need", "steps", "tips", "recommended_products", "conclusion"]}',
    '{"primary": "Get Started", "secondary": "See Recommended Products"}',
    true
),
(
    'Landing Page',
    'landing',
    'Direct response landing page for single product',
    'You are a conversion copywriter. Create compelling landing page copy that drives action. Focus on benefits over features, use social proof concepts, address objections, and create urgency. Write punchy, scannable content.',
    '{"sections": ["hero", "problem", "solution", "benefits", "features", "social_proof", "faq", "cta"]}',
    '{"primary": "Get Started Now", "secondary": "Learn More", "urgency": "Special Offer - Limited Time"}',
    true
),
(
    'AdSense Article',
    'adsense',
    'High-value keyword content designed for ad revenue',
    'You are a content writer creating informative articles on high-value topics. Write comprehensive, engaging content that keeps readers on the page. Include multiple sections to allow for ad placements. Focus on answering user questions thoroughly.',
    '{"sections": ["introduction", "main_content", "detailed_sections", "faq", "conclusion"]}',
    '{"primary": "Read More", "secondary": "Related Articles"}',
    true
)
ON CONFLICT DO NOTHING;

-- Add monetizer settings to system_settings if not exists
INSERT INTO system_settings (key, value, description) VALUES
('monetizer_enabled', 'true', 'Enable AI Content Monetizer module'),
('monetizer_max_free_pages', '3', 'Maximum free content pages for non-premium users'),
('monetizer_subdomain_suffix', '.content.prompt-machine.com', 'Subdomain suffix for deployed content')
ON CONFLICT (key) DO NOTHING;

-- Function to update campaign stats
CREATE OR REPLACE FUNCTION update_campaign_stats()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        UPDATE monetizer_campaigns
        SET
            content_count = (SELECT COUNT(*) FROM monetizer_content WHERE campaign_id = NEW.campaign_id),
            total_views = (SELECT COALESCE(SUM(view_count), 0) FROM monetizer_content WHERE campaign_id = NEW.campaign_id),
            total_clicks = (SELECT COALESCE(SUM(click_count), 0) FROM monetizer_content WHERE campaign_id = NEW.campaign_id),
            updated_at = NOW()
        WHERE id = NEW.campaign_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE monetizer_campaigns
        SET
            content_count = (SELECT COUNT(*) FROM monetizer_content WHERE campaign_id = OLD.campaign_id),
            total_views = (SELECT COALESCE(SUM(view_count), 0) FROM monetizer_content WHERE campaign_id = OLD.campaign_id),
            total_clicks = (SELECT COALESCE(SUM(click_count), 0) FROM monetizer_content WHERE campaign_id = OLD.campaign_id),
            updated_at = NOW()
        WHERE id = OLD.campaign_id;
        RETURN OLD;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Trigger for campaign stats
DROP TRIGGER IF EXISTS trigger_update_campaign_stats ON monetizer_content;
CREATE TRIGGER trigger_update_campaign_stats
AFTER INSERT OR UPDATE OR DELETE ON monetizer_content
FOR EACH ROW EXECUTE FUNCTION update_campaign_stats();

COMMENT ON TABLE monetizer_campaigns IS 'AI Content Monetizer - Campaign collections';
COMMENT ON TABLE monetizer_content IS 'AI Content Monetizer - Individual content pieces';
COMMENT ON TABLE monetizer_analytics IS 'AI Content Monetizer - Daily analytics aggregates';
