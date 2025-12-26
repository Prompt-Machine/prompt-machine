-- Migration: 025_payment_gateway_settings.sql
-- Description: Add system settings for payment gateway credentials (Stripe, PayPal, Square)
-- These are stored encrypted in the system_settings table

-- Note: The system_settings table already exists with proper structure
-- We just need to seed the payment gateway setting keys

-- Stripe Settings
INSERT INTO system_settings (key, value, type, category, description, is_public)
VALUES
    ('stripe_enabled', 'false', 'boolean', 'payment_gateways', 'Enable Stripe payment processing', false),
    ('stripe_mode', 'test', 'string', 'payment_gateways', 'Stripe mode: test or live', false),
    ('stripe_publishable_key', '', 'string', 'payment_gateways', 'Stripe publishable API key', false),
    ('stripe_secret_key', '', 'encrypted', 'payment_gateways', 'Stripe secret API key (encrypted)', false),
    ('stripe_secret_key_iv', '', 'string', 'payment_gateways', 'Stripe secret key IV', false),
    ('stripe_secret_key_tag', '', 'string', 'payment_gateways', 'Stripe secret key auth tag', false),
    ('stripe_webhook_secret', '', 'encrypted', 'payment_gateways', 'Stripe webhook signing secret (encrypted)', false),
    ('stripe_webhook_secret_iv', '', 'string', 'payment_gateways', 'Stripe webhook secret IV', false),
    ('stripe_webhook_secret_tag', '', 'string', 'payment_gateways', 'Stripe webhook secret auth tag', false)
ON CONFLICT (key) DO NOTHING;

-- PayPal Settings
INSERT INTO system_settings (key, value, type, category, description, is_public)
VALUES
    ('paypal_enabled', 'false', 'boolean', 'payment_gateways', 'Enable PayPal payment processing', false),
    ('paypal_mode', 'sandbox', 'string', 'payment_gateways', 'PayPal mode: sandbox or live', false),
    ('paypal_client_id', '', 'string', 'payment_gateways', 'PayPal client ID', false),
    ('paypal_client_secret', '', 'encrypted', 'payment_gateways', 'PayPal client secret (encrypted)', false),
    ('paypal_client_secret_iv', '', 'string', 'payment_gateways', 'PayPal secret IV', false),
    ('paypal_client_secret_tag', '', 'string', 'payment_gateways', 'PayPal secret auth tag', false),
    ('paypal_webhook_id', '', 'string', 'payment_gateways', 'PayPal webhook ID', false)
ON CONFLICT (key) DO NOTHING;

-- Square Settings
INSERT INTO system_settings (key, value, type, category, description, is_public)
VALUES
    ('square_enabled', 'false', 'boolean', 'payment_gateways', 'Enable Square payment processing', false),
    ('square_mode', 'sandbox', 'string', 'payment_gateways', 'Square mode: sandbox or production', false),
    ('square_application_id', '', 'string', 'payment_gateways', 'Square application ID', false),
    ('square_access_token', '', 'encrypted', 'payment_gateways', 'Square access token (encrypted)', false),
    ('square_access_token_iv', '', 'string', 'payment_gateways', 'Square access token IV', false),
    ('square_access_token_tag', '', 'string', 'payment_gateways', 'Square access token auth tag', false),
    ('square_location_id', '', 'string', 'payment_gateways', 'Square location ID', false),
    ('square_webhook_signature_key', '', 'encrypted', 'payment_gateways', 'Square webhook signature key (encrypted)', false),
    ('square_webhook_signature_key_iv', '', 'string', 'payment_gateways', 'Square webhook signature key IV', false),
    ('square_webhook_signature_key_tag', '', 'string', 'payment_gateways', 'Square webhook signature key auth tag', false)
ON CONFLICT (key) DO NOTHING;

-- General Payment Settings
INSERT INTO system_settings (key, value, type, category, description, is_public)
VALUES
    ('default_payment_gateway', 'stripe', 'string', 'payment_gateways', 'Default payment gateway to use', false),
    ('payment_currency', 'USD', 'string', 'payment_gateways', 'Default payment currency', false),
    ('allow_multiple_gateways', 'true', 'boolean', 'payment_gateways', 'Allow users to choose payment method', false)
ON CONFLICT (key) DO NOTHING;

-- Create index for payment gateway settings
CREATE INDEX IF NOT EXISTS idx_system_settings_payment_gateways
ON system_settings(category)
WHERE category = 'payment_gateways';
