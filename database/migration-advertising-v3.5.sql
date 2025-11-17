-- Migration: Enhanced Advertising & Affiliate Marketing System for v3.5.0
-- Date: October 2025
-- Description: Flexible advertising system supporting multiple providers (AdSense, Amazon, Lenovo, etc.)

-- ============================================================================
-- ADVERTISING PROVIDERS TABLE
-- ============================================================================
-- Stores supported advertising/affiliate provider configurations
CREATE TABLE IF NOT EXISTS advertising_providers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,           -- e.g., 'google-adsense', 'amazon-affiliates', 'lenovo-affiliate'
    slug VARCHAR(100) NOT NULL UNIQUE,           -- URL-friendly identifier
    display_name VARCHAR(200) NOT NULL,          -- Human-readable name
    description TEXT,                            -- Provider description
    category VARCHAR(50) NOT NULL,               -- 'advertising' or 'affiliate'
    logo_url VARCHAR(500),                       -- Provider logo
    documentation_url VARCHAR(500),              -- Link to provider docs

    -- Configuration schema (what fields are needed for this provider)
    config_schema JSONB NOT NULL DEFAULT '{}',   -- JSON schema of required config
    /*
    Example config_schema for Google AdSense:
    {
        "client_id": {
            "type": "string",
            "label": "AdSense Client ID",
            "placeholder": "ca-pub-xxxxxxxxxxxxxxx",
            "pattern": "^ca-pub-\\d{16}$",
            "required": true,
            "help": "Your Google AdSense publisher ID"
        },
        "slot_id": {
            "type": "string",
            "label": "Ad Slot ID",
            "placeholder": "1234567890",
            "required": false,
            "help": "Optional: Specific ad slot ID"
        }
    }

    Example config_schema for Amazon Affiliates:
    {
        "associate_id": {
            "type": "string",
            "label": "Amazon Associate ID",
            "placeholder": "yourname-20",
            "required": true,
            "help": "Your Amazon Associate tracking ID"
        },
        "marketplace": {
            "type": "select",
            "label": "Marketplace",
            "options": ["US", "CA", "UK", "DE", "FR", "JP"],
            "default": "US",
            "required": true
        }
    }
    */

    -- Placement options (where ads can appear)
    supported_placements JSONB NOT NULL DEFAULT '["header","footer","sidebar","inline"]',

    -- Code templates for rendering
    header_template TEXT,                        -- HTML/JS for <head> section
    ad_unit_template TEXT,                       -- HTML template for ad unit

    -- System fields
    is_active BOOLEAN DEFAULT TRUE,
    requires_approval BOOLEAN DEFAULT FALSE,     -- Some providers need manual approval
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TOOL ADVERTISING SETTINGS TABLE (Enhanced)
-- ============================================================================
-- Stores advertising configuration for each tool
CREATE TABLE IF NOT EXISTS tool_advertising (
    id SERIAL PRIMARY KEY,
    tool_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Provider selection
    provider_id INTEGER REFERENCES advertising_providers(id) ON DELETE SET NULL,
    provider_slug VARCHAR(100),                  -- Denormalized for quick access

    -- Provider-specific configuration
    provider_config JSONB NOT NULL DEFAULT '{}', -- Config values for the provider
    /*
    Example for Google AdSense:
    {
        "client_id": "ca-pub-1234567890123456",
        "slot_id": "9876543210"
    }

    Example for Amazon Affiliates:
    {
        "associate_id": "yourname-20",
        "marketplace": "US",
        "link_format": "text_link"
    }
    */

    -- Placement configuration
    placements JSONB NOT NULL DEFAULT '{}',      -- Which placements are enabled
    /*
    Example:
    {
        "header": { "enabled": true, "slot_id": "123" },
        "footer": { "enabled": true, "slot_id": "456" },
        "sidebar": { "enabled": false },
        "inline": { "enabled": true, "position": "after-input" }
    }
    */

    -- Custom code override (for advanced users)
    custom_header_code TEXT,                     -- Custom <head> code
    custom_body_code TEXT,                       -- Custom body code
    use_custom_code BOOLEAN DEFAULT FALSE,       -- Override provider templates

    -- Monetization tracking
    enabled BOOLEAN DEFAULT FALSE,
    impressions_tracked INTEGER DEFAULT 0,
    clicks_tracked INTEGER DEFAULT 0,
    last_impression_at TIMESTAMP,
    last_click_at TIMESTAMP,

    -- Revenue sharing (platform-level)
    revenue_share_enabled BOOLEAN DEFAULT FALSE,
    platform_revenue_percentage DECIMAL(5,2) DEFAULT 0.00,

    -- System fields
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Constraints
    UNIQUE(tool_id),                             -- One advertising config per tool
    CHECK (platform_revenue_percentage >= 0 AND platform_revenue_percentage <= 100)
);

-- ============================================================================
-- ADVERTISING ANALYTICS TABLE
-- ============================================================================
-- Detailed tracking of advertising performance
CREATE TABLE IF NOT EXISTS advertising_analytics (
    id SERIAL PRIMARY KEY,
    tool_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    provider_id INTEGER REFERENCES advertising_providers(id) ON DELETE SET NULL,

    -- Event tracking
    event_type VARCHAR(20) NOT NULL,             -- 'impression', 'click', 'conversion'
    placement VARCHAR(50),                       -- 'header', 'footer', 'sidebar', 'inline'

    -- Context
    session_id VARCHAR(100),                     -- User session identifier
    user_agent TEXT,                             -- Browser/device info
    referrer TEXT,                               -- Traffic source
    ip_address INET,                             -- User IP (hashed for privacy)

    -- Revenue (if available)
    estimated_revenue DECIMAL(10,4),             -- Estimated earnings
    currency VARCHAR(3) DEFAULT 'USD',

    -- Metadata
    metadata JSONB DEFAULT '{}',                 -- Additional tracking data

    -- Timestamp
    tracked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- SEED DATA: Default Advertising Providers
-- ============================================================================

-- Google AdSense
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'google-adsense',
    'google-adsense',
    'Google AdSense',
    'Display ads from Google''s advertising network. Earn revenue from clicks and impressions.',
    'advertising',
    'https://www.gstatic.com/adsense/icon_48.png',
    'https://support.google.com/adsense',
    '{
        "client_id": {
            "type": "string",
            "label": "AdSense Client ID",
            "placeholder": "ca-pub-xxxxxxxxxxxxxxx",
            "pattern": "^ca-pub-\\\\d{16}$",
            "required": true,
            "help": "Your Google AdSense publisher ID (starts with ca-pub-)"
        },
        "slot_id": {
            "type": "string",
            "label": "Default Ad Slot ID",
            "placeholder": "1234567890",
            "required": false,
            "help": "Optional: Default ad unit slot ID"
        }
    }'::jsonb,
    '["header","footer","sidebar","inline"]'::jsonb,
    '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={{client_id}}" crossorigin="anonymous"></script>',
    '<ins class="adsbygoogle" style="display:block" data-ad-client="{{client_id}}" data-ad-slot="{{slot_id}}" data-ad-format="{{format}}" data-full-width-responsive="true"></ins><script>(adsbygoogle = window.adsbygoogle || []).push({});</script>',
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Amazon Affiliates
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'amazon-affiliates',
    'amazon-affiliates',
    'Amazon Associates',
    'Earn commissions by promoting Amazon products with affiliate links.',
    'affiliate',
    'https://m.media-amazon.com/images/G/01/associates/Amazon_Associates_logo.jpg',
    'https://affiliate-program.amazon.com/help/operating',
    '{
        "associate_id": {
            "type": "string",
            "label": "Amazon Associate ID",
            "placeholder": "yourname-20",
            "required": true,
            "help": "Your Amazon Associate tracking ID"
        },
        "marketplace": {
            "type": "select",
            "label": "Marketplace",
            "options": ["US", "CA", "UK", "DE", "FR", "JP", "IN", "CN"],
            "default": "US",
            "required": true,
            "help": "Your primary Amazon marketplace"
        }
    }'::jsonb,
    '["sidebar","inline","footer"]'::jsonb,
    '',
    '<div class="amazon-affiliate-link"><a href="{{product_url}}?tag={{associate_id}}" target="_blank" rel="nofollow sponsored">{{link_text}}</a></div>',
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Lenovo Affiliate Program
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'lenovo-affiliate',
    'lenovo-affiliate',
    'Lenovo Affiliate Program',
    'Promote Lenovo products and earn commissions on sales.',
    'affiliate',
    'https://www.lenovo.com/favicon.ico',
    'https://www.lenovo.com/us/en/affiliate',
    '{
        "affiliate_id": {
            "type": "string",
            "label": "Lenovo Affiliate ID",
            "placeholder": "your-affiliate-id",
            "required": true,
            "help": "Your Lenovo affiliate program ID"
        },
        "tracking_code": {
            "type": "string",
            "label": "Tracking Code",
            "placeholder": "LENOVO123",
            "required": false,
            "help": "Optional campaign tracking code"
        }
    }'::jsonb,
    '["sidebar","inline","footer"]'::jsonb,
    '',
    '<div class="lenovo-affiliate-banner"><a href="https://www.lenovo.com?affid={{affiliate_id}}&cid={{tracking_code}}" target="_blank" rel="nofollow sponsored"><img src="{{banner_url}}" alt="Lenovo Products" /></a></div>',
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Media.net (Contextual Advertising)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'media-net',
    'media-net',
    'Media.net',
    'Contextual advertising network powered by Yahoo and Bing.',
    'advertising',
    'https://www.media.net/assets/images/logo.svg',
    'https://www.media.net/publishers-help-center',
    '{
        "customer_id": {
            "type": "string",
            "label": "Customer ID",
            "placeholder": "12345678",
            "required": true,
            "help": "Your Media.net customer ID"
        },
        "ad_unit_id": {
            "type": "string",
            "label": "Ad Unit ID",
            "placeholder": "87654321",
            "required": true,
            "help": "Default ad unit ID"
        }
    }'::jsonb,
    '["header","footer","sidebar"]'::jsonb,
    '<script type="text/javascript">window._mNHandle = window._mNHandle || {};window._mNHandle.queue = window._mNHandle.queue || [];medianet_versionId = "3121199";</script><script src="https://contextual.media.net/dmedianet.js?cid={{customer_id}}" async="async"></script>',
    '<div id="{{ad_unit_id}}"><script type="text/javascript">try{window._mNHandle.queue.push(function(){window._mNDetails.loadTag("{{ad_unit_id}}", "{{width}}x{{height}}", "{{ad_unit_id}}");});}catch(error){}</script></div>',
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Custom HTML/JS (for any provider)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'custom-code',
    'custom-code',
    'Custom Code',
    'Use custom HTML/JavaScript for any advertising or affiliate network.',
    'advertising',
    NULL,
    NULL,
    '{}'::jsonb,
    '["header","footer","sidebar","inline"]'::jsonb,
    '',
    '',
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_tool_advertising_tool ON tool_advertising(tool_id);
CREATE INDEX IF NOT EXISTS idx_tool_advertising_user ON tool_advertising(user_id);
CREATE INDEX IF NOT EXISTS idx_tool_advertising_provider ON tool_advertising(provider_id);
CREATE INDEX IF NOT EXISTS idx_tool_advertising_enabled ON tool_advertising(enabled);

CREATE INDEX IF NOT EXISTS idx_adproviders_slug ON advertising_providers(slug);
CREATE INDEX IF NOT EXISTS idx_adproviders_category ON advertising_providers(category);
CREATE INDEX IF NOT EXISTS idx_adproviders_active ON advertising_providers(is_active);

CREATE INDEX IF NOT EXISTS idx_adanalytics_tool ON advertising_analytics(tool_id);
CREATE INDEX IF NOT EXISTS idx_adanalytics_provider ON advertising_analytics(provider_id);
CREATE INDEX IF NOT EXISTS idx_adanalytics_event ON advertising_analytics(event_type);
CREATE INDEX IF NOT EXISTS idx_adanalytics_date ON advertising_analytics(tracked_at);

-- ============================================================================
-- UPDATE TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION update_advertising_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER advertising_providers_updated
    BEFORE UPDATE ON advertising_providers
    FOR EACH ROW
    EXECUTE FUNCTION update_advertising_timestamp();

CREATE TRIGGER tool_advertising_updated
    BEFORE UPDATE ON tool_advertising
    FOR EACH ROW
    EXECUTE FUNCTION update_advertising_timestamp();

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================
-- Notes:
-- 1. This schema supports multiple advertising/affiliate providers
-- 2. Each provider has configurable fields defined in config_schema
-- 3. Tools can choose one provider at a time (but can switch easily)
-- 4. Custom code option available for unsupported networks
-- 5. Analytics tracking for performance monitoring
-- 6. Revenue sharing capability for platform monetization
