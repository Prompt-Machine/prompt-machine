-- Prompt Machine SAAS v3.0.0rc - Seed Data
-- Initial data for system setup

-- Insert default admin user (password: Uhr4ryPWey)
-- Password hash is for 'Uhr4ryPWey' using bcrypt
INSERT INTO users (
    id,
    email,
    password_hash,
    first_name,
    last_name,
    role,
    status,
    email_verified
) VALUES (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'admin@prompt-machine.com',
    '$2a$10$YKpxLW8.O0JKZmG3V7kPreOJmGXZvHPpabNJZI7RPOB8qn8e5j3fO',
    'System',
    'Administrator',
    'superadmin',
    'active',
    true
);

-- Create default client for admin user
INSERT INTO clients (
    id,
    owner_id,
    name,
    slug,
    description,
    status
) VALUES (
    '00000000-0000-0000-0000-000000000002'::uuid,
    '00000000-0000-0000-0000-000000000001'::uuid,
    'System Client',
    'system-client',
    'Default client for system administrator',
    'active'
);

-- Add admin to their own client as owner
INSERT INTO client_team_members (
    client_id,
    user_id,
    role,
    joined_at
) VALUES (
    '00000000-0000-0000-0000-000000000002'::uuid,
    '00000000-0000-0000-0000-000000000001'::uuid,
    'owner',
    CURRENT_TIMESTAMP
);

-- Migrate existing admin projects to the system client
UPDATE projects 
SET client_id = '00000000-0000-0000-0000-000000000002'::uuid 
WHERE user_id = '00000000-0000-0000-0000-000000000001'::uuid 
AND client_id IS NULL;

-- Insert default subscription plans
INSERT INTO subscription_plans (
    name,
    slug,
    description,
    price_monthly,
    price_yearly,
    currency,
    features,
    limits,
    trial_days,
    sort_order,
    is_active
) VALUES
(
    'Free',
    'free',
    'Perfect for trying out Prompt Machine',
    0.00,
    0.00,
    'USD',
    '["3 AI tools", "100 executions/month", "Basic analytics", "Community support", "Public marketplace access"]',
    '{"tools": 3, "executions": 100, "team_members": 1, "storage": "100MB", "max_expertise_per_tool": 1, "can_create_custom_expertise": false}',
    0,
    1,
    true
),
(
    'Pro',
    'pro',
    'For professionals and growing businesses',
    29.99,
    299.90,
    'USD',
    '["Unlimited AI tools", "10,000 executions/month", "Advanced analytics", "Priority support", "Custom domains", "Team collaboration", "API access", "Remove branding"]',
    '{"tools": -1, "executions": 10000, "team_members": 5, "storage": "10GB", "max_expertise_per_tool": 3, "can_create_custom_expertise": true}',
    14,
    2,
    true
),
(
    'Enterprise',
    'enterprise',
    'For large organizations with advanced needs',
    99.99,
    999.90,
    'USD',
    '["Unlimited everything", "Dedicated support", "Custom integrations", "White-label options", "SLA guarantee", "Advanced security", "Audit logs", "Custom AI models"]',
    '{"tools": -1, "executions": -1, "team_members": -1, "storage": "100GB", "max_expertise_per_tool": 3, "can_create_custom_expertise": true}',
    30,
    3,
    true
);

-- Insert default AI expertise types
INSERT INTO ai_expertise (name, slug, description, icon, is_default) VALUES
('Marketing Expert', 'marketing', 'AI specialized in marketing strategies and content', 'fa-bullhorn', true),
('Sales Professional', 'sales', 'AI expert in sales techniques and customer relations', 'fa-handshake', true),
('Technical Writer', 'technical-writer', 'AI specialized in technical documentation', 'fa-file-code', true),
('Data Analyst', 'data-analyst', 'AI expert in data analysis and insights', 'fa-chart-bar', true),
('Customer Support', 'customer-support', 'AI specialized in customer service', 'fa-headset', true),
('Legal Advisor', 'legal', 'AI expert in legal documentation and compliance', 'fa-gavel', true),
('Financial Analyst', 'finance', 'AI specialized in financial analysis', 'fa-dollar-sign', true),
('HR Professional', 'hr', 'AI expert in human resources management', 'fa-users', true);

-- Insert default AI expert options for admin management
-- Basic AI Experts
INSERT INTO ai_expert_options (name, description, category, sort_order) VALUES
('Marketing Expert', 'AI specialized in marketing strategies, campaigns, and content creation', 'basic', 1),
('Content Writer', 'AI expert in creating engaging written content for various purposes', 'basic', 2),
('Data Analyst', 'AI specialized in analyzing data and providing actionable insights', 'basic', 3),
('Customer Service Agent', 'AI expert in handling customer inquiries and support requests', 'basic', 4),
('Email Writer', 'AI specialized in crafting professional and effective emails', 'basic', 5),
('Social Media Manager', 'AI expert in managing social media content and engagement', 'basic', 6),
('SEO Specialist', 'AI specialized in search engine optimization and content ranking', 'basic', 7),
('Product Description Writer', 'AI expert in writing compelling product descriptions', 'basic', 8);

-- Advanced AI Experts
INSERT INTO ai_expert_options (name, description, category, sort_order) VALUES
('Legal Document Specialist', 'AI specialized in legal documentation and compliance', 'advanced', 1),
('Financial Advisor', 'AI expert in financial planning and investment strategies', 'advanced', 2),
('Technical Writer', 'AI specialized in technical documentation and manuals', 'advanced', 3),
('Research Analyst', 'AI expert in conducting research and analysis', 'advanced', 4),
('Strategic Planner', 'AI specialized in business strategy and planning', 'advanced', 5),
('Code Reviewer', 'AI expert in reviewing code and providing technical feedback', 'advanced', 6),
('Medical Information Assistant', 'AI specialized in medical information and healthcare content', 'advanced', 7),
('Translation Expert', 'AI expert in translating content between languages', 'advanced', 8);

-- Insert system settings
INSERT INTO system_settings (key, value, type, category, description, is_public) VALUES
-- Domain configuration (primary source of truth for all domain settings)
('app_domain', 'prompt-machine.com', 'string', 'domains', 'Primary application domain (without protocol)', true),
('api_domain', 'api.prompt-machine.com', 'string', 'domains', 'API domain (without protocol)', true),
('tool_domain', 'tool.prompt-machine.com', 'string', 'domains', 'Tool deployment subdomain root (without protocol)', true),
('use_ssl', 'true', 'boolean', 'domains', 'Use HTTPS for all URLs', true),
('tool_wildcard_domain', 'tool.prompt-machine.com', 'string', 'domains', 'Wildcard domain for tool deployments', true),
('tool_base_url_protocol', 'https', 'string', 'domains', 'Protocol for tool URLs (http or https)', true),

-- General settings
('site_name', 'Prompt Machine', 'string', 'general', 'Site name', true),
('support_email', 'support@prompt-machine.com', 'string', 'contact', 'Support email address', true),
('sales_email', 'sales@prompt-machine.com', 'string', 'contact', 'Sales email address', true),
('from_email', 'noreply@prompt-machine.com', 'string', 'email', 'System email sender address', false),
('smtp_host', 'smtp.gmail.com', 'string', 'email', 'SMTP server host', false),
('smtp_port', '587', 'string', 'email', 'SMTP server port', false),
('smtp_secure', 'false', 'boolean', 'email', 'Use secure SMTP', false),
('maintenance_mode', 'false', 'boolean', 'system', 'Maintenance mode enabled', false),
('registration_enabled', 'true', 'boolean', 'auth', 'User registration enabled', false),
('email_verification_required', 'true', 'boolean', 'auth', 'Email verification required', false),
('google_analytics_id', '', 'string', 'analytics', 'Google Analytics tracking ID', false),
('stripe_publishable_key', '', 'string', 'payment', 'Stripe publishable key', true),
('square_application_id', '', 'string', 'payment', 'Square application ID', true),
('paypal_mode', 'sandbox', 'string', 'payment', 'PayPal mode (sandbox/live)', false),
('ai_model', 'claude-3-opus-20240229', 'string', 'ai', 'Default AI model', false),
('max_file_upload_size', '10485760', 'integer', 'limits', 'Max file upload size in bytes', false),
('session_timeout', '86400', 'integer', 'auth', 'Session timeout in seconds', false),
('password_min_length', '8', 'integer', 'auth', 'Minimum password length', false),
('rate_limit_requests', '100', 'integer', 'limits', 'Rate limit requests per window', false),
('rate_limit_window', '900', 'integer', 'limits', 'Rate limit window in seconds', false);

-- Insert email templates
INSERT INTO email_templates (name, subject, html_body, text_body, variables) VALUES
(
    'welcome',
    'Welcome to Prompt Machine!',
    '<h1>Welcome to Prompt Machine, {{firstName}}!</h1><p>We''re excited to have you on board. Start creating amazing AI tools today!</p><p><a href="{{siteUrl}}/verify-email/{{verificationToken}}">Verify your email</a></p>',
    'Welcome to Prompt Machine, {{firstName}}! We''re excited to have you on board. Verify your email: {{siteUrl}}/verify-email/{{verificationToken}}',
    '["firstName", "siteUrl", "verificationToken"]'
),
(
    'password_reset',
    'Reset your Prompt Machine password',
    '<h1>Password Reset Request</h1><p>Hi {{firstName}},</p><p>Click the link below to reset your password:</p><p><a href="{{siteUrl}}/reset-password/{{resetToken}}">Reset Password</a></p><p>This link expires in 1 hour.</p>',
    'Hi {{firstName}}, Reset your password: {{siteUrl}}/reset-password/{{resetToken}}. This link expires in 1 hour.',
    '["firstName", "siteUrl", "resetToken"]'
),
(
    'subscription_created',
    'Your Prompt Machine subscription is active!',
    '<h1>Subscription Confirmed</h1><p>Hi {{firstName}},</p><p>Your {{planName}} subscription is now active. You can now access all premium features!</p>',
    'Hi {{firstName}}, Your {{planName}} subscription is now active!',
    '["firstName", "planName"]'
),
(
    'tool_deployed',
    'Your AI tool is live!',
    '<h1>Tool Successfully Deployed</h1><p>Hi {{firstName}},</p><p>Your tool "{{toolName}}" is now live at:</p><p><a href="{{toolUrl}}">{{toolUrl}}</a></p>',
    'Hi {{firstName}}, Your tool "{{toolName}}" is now live at: {{toolUrl}}',
    '["firstName", "toolName", "toolUrl"]'
);

-- Create some sample AI tool templates
INSERT INTO projects (
    user_id,
    name,
    slug,
    description,
    prompt_system,
    prompt_template,
    is_public,
    is_published,
    is_template,
    category,
    tags
) VALUES
(
    '00000000-0000-0000-0000-000000000001'::uuid,
    'Story Writer',
    'story-writer',
    'AI-powered story generation tool',
    'You are an expert creative writer who helps users create engaging stories.',
    'Write a {{genre}} story about {{topic}} that includes {{characters}}. The story should be {{length}} words long and have a {{tone}} tone.',
    true,
    true,
    true,
    'Creative Writing',
    ARRAY['writing', 'creative', 'stories']
),
(
    '00000000-0000-0000-0000-000000000001'::uuid,
    'Business Name Generator',
    'business-name-generator',
    'Generate unique business names with AI',
    'You are a branding expert who creates memorable business names.',
    'Generate 10 unique business names for a {{industry}} company that {{description}}. The names should be {{style}} and easy to remember.',
    true,
    true,
    true,
    'Business',
    ARRAY['business', 'naming', 'branding']
),
(
    '00000000-0000-0000-0000-000000000001'::uuid,
    'SEO Content Optimizer',
    'seo-content-optimizer',
    'Optimize your content for search engines',
    'You are an SEO expert who helps optimize content for better search rankings.',
    'Optimize the following content for the keyword "{{keyword}}": {{content}}. Provide suggestions for improvements.',
    true,
    true,
    true,
    'Marketing',
    ARRAY['seo', 'marketing', 'content']
);

-- Add fields for the Story Writer template
INSERT INTO project_fields (
    project_id,
    field_type,
    field_name,
    field_label,
    field_placeholder,
    field_description,
    field_required,
    sort_order
) VALUES
(
    (SELECT id FROM projects WHERE slug = 'story-writer'),
    'select',
    'genre',
    'Story Genre',
    'Select a genre',
    'Choose the genre for your story',
    true,
    1
),
(
    (SELECT id FROM projects WHERE slug = 'story-writer'),
    'text',
    'topic',
    'Story Topic',
    'Enter the main topic',
    'What should the story be about?',
    true,
    2
),
(
    (SELECT id FROM projects WHERE slug = 'story-writer'),
    'textarea',
    'characters',
    'Main Characters',
    'Describe the main characters',
    'Who are the protagonists?',
    true,
    3
),
(
    (SELECT id FROM projects WHERE slug = 'story-writer'),
    'number',
    'length',
    'Story Length (words)',
    '500',
    'Approximate word count',
    true,
    4
),
(
    (SELECT id FROM projects WHERE slug = 'story-writer'),
    'select',
    'tone',
    'Story Tone',
    'Select tone',
    'The emotional tone of the story',
    true,
    5
);

-- Add choices for Story Writer genre field
INSERT INTO project_choices (
    field_id,
    choice_value,
    choice_label,
    sort_order
) VALUES
(
    (SELECT id FROM project_fields WHERE field_name = 'genre' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'fantasy',
    'Fantasy',
    1
),
(
    (SELECT id FROM project_fields WHERE field_name = 'genre' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'sci-fi',
    'Science Fiction',
    2
),
(
    (SELECT id FROM project_fields WHERE field_name = 'genre' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'mystery',
    'Mystery',
    3
),
(
    (SELECT id FROM project_fields WHERE field_name = 'genre' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'romance',
    'Romance',
    4
),
(
    (SELECT id FROM project_fields WHERE field_name = 'genre' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'thriller',
    'Thriller',
    5
);

-- Add choices for Story Writer tone field
INSERT INTO project_choices (
    field_id,
    choice_value,
    choice_label,
    sort_order
) VALUES
(
    (SELECT id FROM project_fields WHERE field_name = 'tone' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'humorous',
    'Humorous',
    1
),
(
    (SELECT id FROM project_fields WHERE field_name = 'tone' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'serious',
    'Serious',
    2
),
(
    (SELECT id FROM project_fields WHERE field_name = 'tone' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'dramatic',
    'Dramatic',
    3
),
(
    (SELECT id FROM project_fields WHERE field_name = 'tone' AND project_id = (SELECT id FROM projects WHERE slug = 'story-writer')),
    'lighthearted',
    'Lighthearted',
    4
);

-- Insert sample analytics data for demo purposes (last 30 days)
INSERT INTO analytics_events (
    project_id,
    event_type,
    event_category,
    event_action,
    created_at
)
SELECT 
    (SELECT id FROM projects ORDER BY RANDOM() LIMIT 1),
    'pageview',
    'tool',
    'view',
    CURRENT_TIMESTAMP - (random() * INTERVAL '30 days')
FROM generate_series(1, 100);

-- Create function to generate invoice numbers
CREATE OR REPLACE FUNCTION generate_invoice_number()
RETURNS VARCHAR AS $$
DECLARE
    new_number VARCHAR;
    year_month VARCHAR;
    sequence_num INTEGER;
BEGIN
    year_month := TO_CHAR(CURRENT_DATE, 'YYYYMM');
    
    SELECT COUNT(*) + 1 INTO sequence_num
    FROM invoices
    WHERE invoice_number LIKE year_month || '%';
    
    new_number := year_month || '-' || LPAD(sequence_num::TEXT, 5, '0');
    
    RETURN new_number;
END;
$$ LANGUAGE plpgsql;

-- Modular Monetization Seed Data

-- Insert core modules
INSERT INTO modules (name, slug, description, version, icon, is_core) VALUES
('Prompt Engineer', 'prompt-engineer', 'Advanced AI tool creation and prompt engineering system', 'v1.5.0rc', 'fa-robot', TRUE),
('Marketplace', 'marketplace', 'Deploy and monetize your AI tools', 'v1.0.0', 'fa-store', TRUE),
('Analytics', 'analytics', 'Track usage and performance metrics', 'v1.0.0', 'fa-chart-line', FALSE),
('Team Management', 'team-management', 'Manage teams and permissions', 'v1.0.0', 'fa-users', FALSE);

-- Insert Prompt Engineer features
INSERT INTO module_features (module_id, name, slug, feature_type, settings) 
SELECT id, 'AI Expertise Limit', 'expertise-limit', 'numeric', '{"min": 1, "max": 10, "default": 1}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Custom Expertise Creation', 'custom-expertise', 'boolean', '{"default": false}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Max Response Length', 'max-response-length', 'numeric', '{"min": 500, "max": 10000, "default": 1000}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Available LLMs', 'available-llms', 'list', '{"options": ["gpt-3.5", "gpt-4", "claude-2", "claude-3"], "default": ["gpt-3.5"]}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Advanced Field Types', 'advanced-fields', 'boolean', '{"default": false}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Basic AI Experts', 'basic-experts', 'list', '{"manageable": true, "source": "ai_expert_options", "filter": {"category": "basic"}}'
FROM modules WHERE slug = 'prompt-engineer';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Advanced AI Experts', 'advanced-experts', 'list', '{"manageable": true, "source": "ai_expert_options", "filter": {"category": "advanced"}}'
FROM modules WHERE slug = 'prompt-engineer';

-- Insert Marketplace features
INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Public Listings', 'public-listings', 'numeric', '{"min": 0, "max": 100, "default": 3}'
FROM modules WHERE slug = 'marketplace';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Custom Domains', 'custom-domains', 'boolean', '{"default": false}'
FROM modules WHERE slug = 'marketplace';

-- Insert Analytics features
INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Data Retention Days', 'data-retention', 'numeric', '{"min": 7, "max": 365, "default": 30}'
FROM modules WHERE slug = 'analytics';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Export Reports', 'export-reports', 'boolean', '{"default": false}'
FROM modules WHERE slug = 'analytics';

-- Insert Team Management features
INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Team Members', 'team-members', 'numeric', '{"min": 1, "max": 100, "default": 1}'
FROM modules WHERE slug = 'team-management';

INSERT INTO module_features (module_id, name, slug, feature_type, settings)
SELECT id, 'Role Management', 'role-management', 'boolean', '{"default": false}'
FROM modules WHERE slug = 'team-management';

-- Insert monetization packages (replacing old subscription_plans)
INSERT INTO monetization_packages (name, slug, description, price_monthly, price_yearly, trial_days, is_default, sort_order) VALUES
('Free', 'free', 'Get started with basic features', 0, 0, 0, TRUE, 1),
('Professional', 'professional', 'For professional creators and small teams', 29.99, 299.90, 14, FALSE, 2),
('Enterprise', 'enterprise', 'Advanced features for large organizations', 99.99, 999.90, 30, FALSE, 3);

-- Configure package modules (which modules are available in each package)
-- Free package gets core modules only
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, TRUE
FROM monetization_packages p, modules m
WHERE p.slug = 'free' AND m.slug IN ('prompt-engineer', 'marketplace');

-- Professional package gets all modules except team management
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, TRUE
FROM monetization_packages p, modules m
WHERE p.slug = 'professional' AND m.slug IN ('prompt-engineer', 'marketplace', 'analytics');

-- Enterprise package gets all modules
INSERT INTO package_modules (package_id, module_id, is_enabled)
SELECT p.id, m.id, TRUE
FROM monetization_packages p, modules m
WHERE p.slug = 'enterprise';

-- Configure package features for Free plan
INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 1}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'expertise-limit';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": false}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'custom-expertise';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 1000}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'max-response-length';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": ["gpt-3.5"]}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'available-llms';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": false}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'advanced-fields';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 3}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'public-listings';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": false}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'free' AND f.slug = 'custom-domains';

-- Configure package features for Professional plan
INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 3}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'expertise-limit';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'custom-expertise';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 5000}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'max-response-length';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": ["gpt-3.5", "gpt-4", "claude-2"]}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'available-llms';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'advanced-fields';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 10}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'public-listings';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": false}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'custom-domains';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 90}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'data-retention';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'professional' AND f.slug = 'export-reports';

-- Configure package features for Enterprise plan
INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 10}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'expertise-limit';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'custom-expertise';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 10000}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'max-response-length';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": ["gpt-3.5", "gpt-4", "claude-2", "claude-3"]}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'available-llms';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'advanced-fields';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 100}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'public-listings';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'custom-domains';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 365}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'data-retention';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'export-reports';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": 100}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'team-members';

INSERT INTO package_features (package_id, feature_id, feature_value)
SELECT p.id, f.id, '{"value": true}'
FROM monetization_packages p, module_features f
WHERE p.slug = 'enterprise' AND f.slug = 'role-management';

-- Assign free package to the default admin client
INSERT INTO client_package_subscriptions (client_id, package_id, status)
SELECT '00000000-0000-0000-0000-000000000002'::uuid, id, 'active'
FROM monetization_packages WHERE slug = 'free';
