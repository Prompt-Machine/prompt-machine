-- Migration: Add Advertising Support to Deployments
-- Version: v4.0.0rc
-- Date: 2025-10-18
-- Description: Adds advertising configuration capabilities to tool deployments

-- Add advertising_config column to deployments table
-- This stores all advertising settings for each deployment
ALTER TABLE deployments
ADD COLUMN IF NOT EXISTS advertising_config JSONB DEFAULT '{
    "enabled": false,
    "provider": null,
    "publisher_id": null,
    "slots": {
        "header": {"enabled": false, "slot_id": null},
        "sidebar": {"enabled": false, "slot_id": null},
        "content": {"enabled": false, "slot_id": null},
        "footer": {"enabled": false, "slot_id": null}
    },
    "revenue_share": {
        "enabled": false,
        "percentage": 0
    },
    "custom_code": null
}'::jsonb;

-- Create advertising_settings table for global defaults
CREATE TABLE IF NOT EXISTS advertising_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value JSONB NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert default advertising settings
INSERT INTO advertising_settings (setting_key, setting_value, description)
VALUES
(
    'default_config',
    '{
        "enabled": false,
        "provider": "google-adsense",
        "publisher_id": null,
        "default_slots": {
            "header": {"enabled": false, "slot_id": null},
            "sidebar": {"enabled": true, "slot_id": null},
            "content": {"enabled": false, "slot_id": null},
            "footer": {"enabled": true, "slot_id": null}
        },
        "revenue_share": {
            "enabled": false,
            "default_percentage": 70,
            "platform_percentage": 30
        }
    }'::jsonb,
    'Default advertising configuration for new deployments'
),
(
    'supported_providers',
    '{
        "providers": [
            {
                "id": "google-adsense",
                "name": "Google AdSense",
                "requires_publisher_id": true,
                "requires_slot_ids": true,
                "script_template": "<script async src=\"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={{publisher_id}}\" crossorigin=\"anonymous\"></script>"
            },
            {
                "id": "custom-html",
                "name": "Custom HTML Ads",
                "requires_publisher_id": false,
                "requires_slot_ids": false,
                "script_template": null
            }
        ]
    }'::jsonb,
    'List of supported advertising providers'
),
(
    'revenue_rules',
    '{
        "min_percentage_creator": 50,
        "max_percentage_creator": 90,
        "default_percentage_creator": 70,
        "default_percentage_platform": 30
    }'::jsonb,
    'Revenue sharing rules and limits'
)
ON CONFLICT (setting_key) DO NOTHING;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_deployments_advertising_enabled
ON deployments ((advertising_config->>'enabled'));

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_advertising_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_advertising_settings_updated_at_trigger ON advertising_settings;
CREATE TRIGGER update_advertising_settings_updated_at_trigger
    BEFORE UPDATE ON advertising_settings
    FOR EACH ROW
    EXECUTE FUNCTION update_advertising_settings_updated_at();

-- Add comment to table
COMMENT ON TABLE advertising_settings IS 'Global advertising configuration and defaults for the platform';
COMMENT ON COLUMN deployments.advertising_config IS 'Per-deployment advertising configuration including provider, slots, and revenue sharing';
