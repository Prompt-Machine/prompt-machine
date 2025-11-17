-- Demo Advertising Providers for Platform Approval
-- These show realistic placeholder ads so you can apply to real ad networks
-- Once approved, simply update the tool_advertising config with real credentials

-- Demo Google AdSense (Shows placeholder ad units)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'demo-adsense',
    'demo-adsense',
    'Demo AdSense (For Platform Approval)',
    'Realistic Google AdSense placeholder ads. Use this to apply for real AdSense account. No credentials required.',
    'advertising',
    'https://www.gstatic.com/adsense/icon_48.png',
    NULL,
    '{}'::jsonb,
    '["header","footer","sidebar","content","inline"]'::jsonb,
    '<!-- Demo AdSense - No script needed for demo -->',
    '<div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px; text-align: center; color: white; font-family: Arial, sans-serif; box-shadow: 0 4px 6px rgba(0,0,0,0.1);"><div style="font-size: 12px; opacity: 0.9; margin-bottom: 8px;">Advertisement</div><div style="font-size: 18px; font-weight: bold; margin-bottom: 8px;">🎯 Your Ad Could Be Here</div><div style="font-size: 14px; opacity: 0.95;">Premium advertising space available</div><div style="font-size: 11px; margin-top: 12px; opacity: 0.8;">Demo Ad - Google AdSense Placeholder</div></div>',
    TRUE
) ON CONFLICT (slug) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    ad_unit_template = EXCLUDED.ad_unit_template;

-- Demo Amazon Associates (Shows placeholder affiliate links)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'demo-amazon',
    'demo-amazon',
    'Demo Amazon Associates (For Platform Approval)',
    'Realistic Amazon affiliate link placeholders. Use this to apply for Amazon Associates. No credentials required.',
    'affiliate',
    'https://m.media-amazon.com/images/G/01/associates/Amazon_Associates_logo.jpg',
    NULL,
    '{}'::jsonb,
    '["sidebar","inline","footer","content"]'::jsonb,
    '',
    '<div style="border: 2px solid #FF9900; background: white; padding: 16px; border-radius: 8px; font-family: Arial, sans-serif; box-shadow: 0 2px 8px rgba(0,0,0,0.1);"><div style="display: flex; align-items: center; margin-bottom: 12px;"><img src="https://upload.wikimedia.org/wikipedia/commons/a/a9/Amazon_logo.svg" alt="Amazon" style="height: 24px; margin-right: 8px;"><span style="color: #232F3E; font-size: 14px; font-weight: bold;">Recommended Products</span></div><div style="background: #F7F7F7; padding: 12px; border-radius: 4px; margin-bottom: 8px;"><div style="font-weight: bold; color: #007185; margin-bottom: 4px;">🎁 Featured Product</div><div style="font-size: 13px; color: #565959;">Check out our top recommendations on Amazon</div></div><div style="text-align: center; margin-top: 12px;"><a href="#" style="display: inline-block; background: #FF9900; color: white; padding: 10px 24px; border-radius: 4px; text-decoration: none; font-weight: bold; font-size: 14px;">View on Amazon</a></div><div style="font-size: 10px; color: #888; text-align: center; margin-top: 8px;">Demo - Amazon Associates Placeholder</div></div>',
    TRUE
) ON CONFLICT (slug) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    ad_unit_template = EXCLUDED.ad_unit_template;

-- Demo Banner Ads (Generic placeholder banners)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'demo-banner',
    'demo-banner',
    'Demo Banner Ads (For Platform Approval)',
    'Generic banner ad placeholders. Shows professional ad spaces for platform approval.',
    'advertising',
    NULL,
    NULL,
    '{}'::jsonb,
    '["header","footer","sidebar","content"]'::jsonb,
    '',
    '<div style="background: linear-gradient(90deg, #1e3a8a 0%, #3b82f6 100%); padding: 15px; border-radius: 6px; text-align: center; color: white; font-family: Arial, sans-serif; box-shadow: 0 2px 4px rgba(0,0,0,0.1);"><div style="font-size: 11px; opacity: 0.9; margin-bottom: 6px;">SPONSORED</div><div style="font-size: 16px; font-weight: bold; margin-bottom: 6px;">💼 Business Solutions</div><div style="font-size: 13px; opacity: 0.95;">Professional advertising opportunities available</div><div style="margin-top: 10px;"><span style="display: inline-block; background: white; color: #1e3a8a; padding: 6px 16px; border-radius: 4px; font-size: 12px; font-weight: bold;">Learn More →</span></div><div style="font-size: 10px; margin-top: 8px; opacity: 0.7;">Demo Banner Advertisement</div></div>',
    TRUE
) ON CONFLICT (slug) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    ad_unit_template = EXCLUDED.ad_unit_template;

-- Demo Affiliate Links (Generic affiliate placeholders)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'demo-affiliate',
    'demo-affiliate',
    'Demo Affiliate Links (For Platform Approval)',
    'Generic affiliate link placeholders. Show professional affiliate marketing integration.',
    'affiliate',
    NULL,
    NULL,
    '{}'::jsonb,
    '["sidebar","inline","content","footer"]'::jsonb,
    '',
    '<div style="border: 2px solid #10b981; background: #f0fdf4; padding: 16px; border-radius: 8px; font-family: Arial, sans-serif;"><div style="display: flex; align-items: center; margin-bottom: 10px;"><span style="background: #10b981; color: white; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; margin-right: 8px;">PARTNER</span><span style="color: #065f46; font-weight: bold; font-size: 14px;">Recommended by Experts</span></div><div style="background: white; padding: 12px; border-radius: 6px; border-left: 4px solid #10b981; margin-bottom: 10px;"><div style="font-size: 13px; color: #374151; margin-bottom: 6px;">🌟 Premium Partner Products</div><div style="font-size: 12px; color: #6b7280;">Discover trusted solutions from our verified partners</div></div><div style="text-align: center;"><a href="#" style="display: inline-block; background: #10b981; color: white; padding: 8px 20px; border-radius: 6px; text-decoration: none; font-weight: bold; font-size: 13px;">Explore Partners</a></div><div style="font-size: 9px; color: #9ca3af; text-align: center; margin-top: 8px;">Demo - Affiliate Marketing Placeholder</div></div>',
    TRUE
) ON CONFLICT (slug) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    ad_unit_template = EXCLUDED.ad_unit_template;

-- Demo Native Ads (Content-style placeholders)
INSERT INTO advertising_providers (
    name, slug, display_name, description, category, logo_url, documentation_url,
    config_schema, supported_placements, header_template, ad_unit_template, is_active
) VALUES (
    'demo-native',
    'demo-native',
    'Demo Native Ads (For Platform Approval)',
    'Native advertising placeholders that blend with content. Perfect for platform approval applications.',
    'advertising',
    NULL,
    NULL,
    '{}'::jsonb,
    '["content","inline","sidebar"]'::jsonb,
    '',
    '<div style="border: 1px solid #e5e7eb; background: white; padding: 16px; border-radius: 8px; font-family: Arial, sans-serif; box-shadow: 0 1px 3px rgba(0,0,0,0.1);"><div style="font-size: 10px; color: #9ca3af; margin-bottom: 8px;">Sponsored Content</div><div style="display: flex; gap: 12px;"><div style="flex-shrink: 0; width: 80px; height: 80px; background: linear-gradient(135deg, #f59e0b 0%, #ef4444 100%); border-radius: 6px; display: flex; align-items: center; justify-content: center; color: white; font-size: 32px;">📱</div><div style="flex-grow: 1;"><div style="font-weight: bold; color: #111827; font-size: 14px; margin-bottom: 4px;">Discover Something Amazing</div><div style="font-size: 12px; color: #6b7280; line-height: 1.5;">Sponsored content recommendation tailored for your interests</div><div style="margin-top: 8px;"><span style="color: #3b82f6; font-size: 12px; font-weight: 500;">Learn More →</span></div></div></div><div style="font-size: 9px; color: #d1d5db; margin-top: 10px; text-align: right;">Demo Native Ad</div></div>',
    TRUE
) ON CONFLICT (slug) DO UPDATE SET
    display_name = EXCLUDED.display_name,
    description = EXCLUDED.description,
    ad_unit_template = EXCLUDED.ad_unit_template;
