-- Create Comprehensive Demo Data
-- Demo Tools/Projects

INSERT INTO projects (id, user_id, name, slug, description, category, prompt_template, metadata, is_published, version)
VALUES
(
    '33333333-3333-3333-3333-333333333333',
    '00000000-0000-0000-0000-000000000001',
    'AI Blog Post Generator',
    'ai-blog-post-generator-demo',
    'Generate high-quality blog posts on any topic with AI assistance',
    'content',
    'Write a comprehensive blog post about {{topic}} for {{audience}}. The post should be {{tone}} in tone and include {{sections}} sections.',
    '{"enhanced_demo": "true", "featured": true}',
    true,
    '1.0.0'
),
(
    '44444444-4444-4444-4444-444444444444',
    '11111111-1111-1111-1111-111111111111',
    'Product Description Writer',
    'product-description-writer-demo',
    'Create compelling product descriptions that convert',
    'marketing',
    'Write a product description for {{product_name}}. Target audience: {{target_audience}}. Key features: {{features}}. Tone: {{tone}}.',
    '{"enhanced_demo": "true", "premium": true}',
    true,
    '1.0.0'
),
(
    '55555555-5555-5555-5555-555555555555',
    '22222222-2222-2222-2222-222222222222',
    'Email Newsletter Generator',
    'email-newsletter-generator-demo',
    'Generate engaging email newsletters in minutes',
    'marketing',
    'Create an email newsletter about {{topic}}. Include {{sections}} sections. Tone: {{tone}}. Call to action: {{cta}}.',
    '{"enhanced_demo": "true"}',
    true,
    '1.0.0'
)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- Demo Deployments with Advertising

INSERT INTO deployments (id, project_id, version, subdomain, status, ssl_enabled, advertising_config)
VALUES
(
    '66666666-6666-6666-6666-666666666666',
    '33333333-3333-3333-3333-333333333333',
    '1.0.0',
    'ai-blog-generator-demo',
    'active',
    true,
    '{
        "enabled": true,
        "provider": "google-adsense",
        "publisher_id": "ca-pub-DEMO123456789",
        "slots": {
            "header": {"enabled": true, "slot_id": "1234567890"},
            "content": {"enabled": true, "slot_id": "0987654321"},
            "footer": {"enabled": true, "slot_id": "1122334455"}
        },
        "revenue_share": {
            "enabled": true,
            "percentage": 70
        }
    }'
),
(
    '77777777-7777-7777-7777-777777777777',
    '44444444-4444-4444-4444-444444444444',
    '1.0.0',
    'product-description-demo',
    'active',
    true,
    '{
        "enabled": true,
        "provider": "custom-html",
        "custom_code": "<div class=\"demo-ad\" style=\"padding: 20px; background: #f0f0f0; text-align: center;\">📢 Custom Ad Slot</div>",
        "slots": {
            "header": {"enabled": true},
            "footer": {"enabled": true}
        },
        "revenue_share": {
            "enabled": true,
            "percentage": 80
        }
    }'
),
(
    '88888888-8888-8888-8888-888888888888',
    '55555555-5555-5555-5555-555555555555',
    '1.0.0',
    'email-newsletter-demo',
    'active',
    true,
    '{
        "enabled": false,
        "provider": null,
        "revenue_share": {
            "enabled": false,
            "percentage": 0
        }
    }'
)
ON CONFLICT (subdomain) DO UPDATE SET advertising_config = EXCLUDED.advertising_config, version = EXCLUDED.version;

-- Update advertising settings

UPDATE advertising_settings
SET setting_value = '{
    "enabled": true,
    "default_provider": "google-adsense",
    "default_revenue_share": 70,
    "minimum_revenue_share": 50,
    "maximum_revenue_share": 90
}'
WHERE setting_key = 'default_config';

UPDATE advertising_settings
SET setting_value = '{
    "platform_minimum": 10,
    "platform_maximum": 50,
    "creator_minimum": 50,
    "creator_maximum": 90,
    "default_split": {"platform": 30, "creator": 70}
}'
WHERE setting_key = 'revenue_rules';

-- Show results
SELECT '✅ Demo Data Created!' as status;
SELECT COUNT(*) as demo_projects FROM projects WHERE slug LIKE '%-demo';
SELECT COUNT(*) as demo_deployments FROM deployments WHERE subdomain LIKE '%-demo';
SELECT setting_key, setting_value->>'enabled' as enabled FROM advertising_settings WHERE is_active = true;
