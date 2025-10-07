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

-- Insert system settings
INSERT INTO system_settings (key, value, type, category, description, is_public) VALUES
('site_name', 'Prompt Machine', 'string', 'general', 'Site name', true),
('site_url', 'https://prompt-machine.ca', 'string', 'general', 'Main site URL', true),
('api_url', 'https://api.prompt-machine.ca', 'string', 'general', 'API URL', true),
('support_email', 'support@prompt-machine.ca', 'string', 'contact', 'Support email address', true),
('sales_email', 'sales@prompt-machine.ca', 'string', 'contact', 'Sales email address', true),
('from_email', 'noreply@prompt-machine.ca', 'string', 'email', 'System email sender address', false),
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
