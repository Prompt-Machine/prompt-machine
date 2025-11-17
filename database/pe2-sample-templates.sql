-- ========================================
-- PE2 Sample Tool Templates
-- Initial templates for various tool types
-- ========================================

-- Business Assessment Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Business Viability Assessment',
    'business-viability',
    'Comprehensive business idea evaluation tool with market analysis and risk assessment',
    'business',
    'assessment',
    'Evaluate this business idea: {{business_idea}}

Industry: {{industry}}
Target Market: {{target_market}}
Initial Investment: {{initial_investment}}
Revenue Model: {{revenue_model}}

Please provide a comprehensive assessment covering:
1. Market opportunity and demand
2. Competitive landscape analysis
3. Financial viability projection
4. Risk factors and mitigation strategies
5. Implementation roadmap
6. Success probability score',
    'You are a expert business strategist and market analyst with 20+ years of experience evaluating startups and business ventures. Provide data-driven, realistic assessments.',
    '[
        {"name": "business_idea", "type": "textarea", "label": "Business Idea", "required": true, "maxLength": 500},
        {"name": "industry", "type": "select", "label": "Industry", "required": true, "options": ["Technology", "Healthcare", "Finance", "Retail", "Services", "Manufacturing", "Other"]},
        {"name": "target_market", "type": "text", "label": "Target Market", "required": true},
        {"name": "initial_investment", "type": "number", "label": "Initial Investment ($)", "required": true, "min": 0},
        {"name": "revenue_model", "type": "select", "label": "Revenue Model", "required": true, "options": ["Subscription", "One-time Sale", "Freemium", "Advertising", "Commission", "Other"]}
    ]'::jsonb,
    'weighted',
    '{"enableScoring": true, "scoreRange": [0, 100], "includeRecommendations": true}'::jsonb,
    ARRAY['business', 'assessment', 'startup', 'viability'],
    TRUE,
    FALSE
) ON CONFLICT (slug) DO NOTHING;

-- Health Risk Calculator Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Health Risk Assessment',
    'health-risk-assessment',
    'Personal health risk calculator based on lifestyle and medical history',
    'health',
    'assessment',
    'Calculate health risks based on:

Age: {{age}}
Gender: {{gender}}
Height: {{height}} cm
Weight: {{weight}} kg
Smoking: {{smoking}}
Alcohol Consumption: {{alcohol}}
Exercise Frequency: {{exercise}}
Medical History: {{medical_history}}
Family History: {{family_history}}

Provide:
1. Overall health risk score
2. Specific risk factors identified
3. Personalized recommendations
4. Preventive measures
5. When to seek medical consultation',
    'You are a medical professional providing evidence-based health risk assessments. Be accurate but avoid diagnosing specific conditions. Always recommend consulting healthcare providers for medical advice.',
    '[
        {"name": "age", "type": "number", "label": "Age", "required": true, "min": 1, "max": 120},
        {"name": "gender", "type": "select", "label": "Gender", "required": true, "options": ["Male", "Female", "Other"]},
        {"name": "height", "type": "number", "label": "Height (cm)", "required": true, "min": 50, "max": 250},
        {"name": "weight", "type": "number", "label": "Weight (kg)", "required": true, "min": 20, "max": 300},
        {"name": "smoking", "type": "select", "label": "Smoking Status", "required": true, "options": ["Never", "Former", "Current - Light", "Current - Heavy"]},
        {"name": "alcohol", "type": "select", "label": "Alcohol Consumption", "required": true, "options": ["None", "Occasional", "Moderate", "Heavy"]},
        {"name": "exercise", "type": "select", "label": "Exercise Frequency", "required": true, "options": ["Never", "1-2 times/week", "3-4 times/week", "5+ times/week"]},
        {"name": "medical_history", "type": "textarea", "label": "Medical History", "required": false, "placeholder": "List any chronic conditions or medications"},
        {"name": "family_history", "type": "textarea", "label": "Family History", "required": false, "placeholder": "List family medical conditions"}
    ]'::jsonb,
    'weighted',
    '{"enableScoring": true, "scoreRange": [0, 100], "includeRecommendations": true, "disclaimer": true}'::jsonb,
    ARRAY['health', 'assessment', 'risk', 'wellness'],
    TRUE,
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Creative Writing Assistant Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Story Generator',
    'story-generator',
    'AI-powered creative story generator with customizable elements',
    'creative',
    'creative',
    'Create a {{story_length}} story with the following elements:

Genre: {{genre}}
Main Character: {{main_character}}
Setting: {{setting}}
Conflict: {{conflict}}
Tone: {{tone}}
Additional Requirements: {{requirements}}

The story should be engaging, well-structured with a clear beginning, middle, and end.',
    'You are a talented creative writer with expertise in multiple genres. Create engaging, original stories that captivate readers.',
    '[
        {"name": "genre", "type": "select", "label": "Genre", "required": true, "options": ["Fantasy", "Science Fiction", "Mystery", "Romance", "Thriller", "Horror", "Comedy", "Drama", "Historical Fiction"]},
        {"name": "story_length", "type": "select", "label": "Story Length", "required": true, "options": ["Flash Fiction (< 500 words)", "Short Story (1000-3000 words)", "Chapter (3000-5000 words)"]},
        {"name": "main_character", "type": "text", "label": "Main Character Description", "required": true, "placeholder": "e.g., A young detective with a mysterious past"},
        {"name": "setting", "type": "text", "label": "Setting", "required": true, "placeholder": "e.g., Victorian London, Space Station, Modern Tokyo"},
        {"name": "conflict", "type": "textarea", "label": "Central Conflict", "required": true, "maxLength": 200},
        {"name": "tone", "type": "select", "label": "Tone", "required": true, "options": ["Lighthearted", "Serious", "Dark", "Humorous", "Inspirational", "Mysterious"]},
        {"name": "requirements", "type": "textarea", "label": "Additional Requirements", "required": false, "placeholder": "Any specific elements to include"}
    ]'::jsonb,
    NULL,
    '{"enableFormatting": true, "allowExport": true}'::jsonb,
    ARRAY['creative', 'writing', 'story', 'fiction'],
    TRUE,
    FALSE
) ON CONFLICT (slug) DO NOTHING;

-- Educational Quiz Builder Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Custom Quiz Generator',
    'quiz-generator',
    'Create customized quizzes for any subject with automatic scoring',
    'educational',
    'educational',
    'Create a {{question_count}}-question quiz on the following topic:

Subject: {{subject}}
Difficulty Level: {{difficulty}}
Question Types: {{question_types}}
Grade Level: {{grade_level}}
Focus Areas: {{focus_areas}}

Format each question clearly with:
1. The question
2. Multiple choice options (if applicable)
3. Correct answer
4. Brief explanation

Ensure questions are appropriate for the specified grade level and difficulty.',
    'You are an experienced educator creating effective assessment materials. Ensure questions are clear, accurate, and appropriately challenging.',
    '[
        {"name": "subject", "type": "text", "label": "Subject/Topic", "required": true},
        {"name": "grade_level", "type": "select", "label": "Grade Level", "required": true, "options": ["Elementary (K-5)", "Middle School (6-8)", "High School (9-12)", "College", "Professional"]},
        {"name": "difficulty", "type": "select", "label": "Difficulty Level", "required": true, "options": ["Easy", "Medium", "Hard", "Mixed"]},
        {"name": "question_count", "type": "number", "label": "Number of Questions", "required": true, "min": 5, "max": 50, "default": 10},
        {"name": "question_types", "type": "select", "label": "Question Types", "required": true, "options": ["Multiple Choice Only", "True/False Only", "Short Answer Only", "Mixed Types"]},
        {"name": "focus_areas", "type": "textarea", "label": "Focus Areas", "required": false, "placeholder": "Specific topics or concepts to emphasize"}
    ]'::jsonb,
    'scoring',
    '{"enableScoring": true, "showAnswers": true, "allowRetake": true}'::jsonb,
    ARRAY['education', 'quiz', 'assessment', 'learning'],
    TRUE,
    FALSE
) ON CONFLICT (slug) DO NOTHING;

-- Marketing Copy Generator Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Marketing Copy Generator',
    'marketing-copy-generator',
    'Professional marketing copy generator for various platforms',
    'business',
    'creative',
    'Create {{copy_type}} marketing copy for:

Product/Service: {{product_name}}
Description: {{product_description}}
Target Audience: {{target_audience}}
Key Benefits: {{key_benefits}}
Brand Voice: {{brand_voice}}
Platform: {{platform}}
Call to Action: {{cta}}

Generate compelling copy that:
- Captures attention immediately
- Highlights unique value proposition
- Speaks directly to the target audience
- Includes the specified call to action
- Matches the brand voice',
    'You are an expert copywriter with experience in digital marketing, conversion optimization, and brand messaging.',
    '[
        {"name": "copy_type", "type": "select", "label": "Copy Type", "required": true, "options": ["Advertisement", "Social Media Post", "Email Campaign", "Landing Page", "Product Description", "Blog Post"]},
        {"name": "product_name", "type": "text", "label": "Product/Service Name", "required": true},
        {"name": "product_description", "type": "textarea", "label": "Product/Service Description", "required": true, "maxLength": 300},
        {"name": "target_audience", "type": "text", "label": "Target Audience", "required": true, "placeholder": "e.g., Small business owners, Young professionals"},
        {"name": "key_benefits", "type": "textarea", "label": "Key Benefits (one per line)", "required": true},
        {"name": "brand_voice", "type": "select", "label": "Brand Voice", "required": true, "options": ["Professional", "Casual", "Playful", "Authoritative", "Inspirational", "Urgent"]},
        {"name": "platform", "type": "select", "label": "Platform", "required": true, "options": ["Facebook", "Instagram", "LinkedIn", "Twitter", "Email", "Website", "Print"]},
        {"name": "cta", "type": "text", "label": "Call to Action", "required": true, "placeholder": "e.g., Shop Now, Learn More, Sign Up Today"}
    ]'::jsonb,
    NULL,
    '{"enableVariations": true, "includeHashtags": true, "characterLimits": true}'::jsonb,
    ARRAY['marketing', 'copy', 'advertising', 'creative'],
    TRUE,
    FALSE
) ON CONFLICT (slug) DO NOTHING;

-- Code Review Assistant Template
INSERT INTO tool_templates (
    name,
    slug,
    description,
    category,
    tool_type,
    prompt_template,
    system_prompt,
    field_schema,
    calculation_type,
    settings,
    tags,
    is_active,
    is_premium
) VALUES (
    'Code Review Assistant',
    'code-review-assistant',
    'Automated code review with best practices and improvement suggestions',
    'development',
    'utility',
    'Review the following {{language}} code:

```{{language}}
{{code}}
```

Review Focus: {{review_focus}}
Specific Concerns: {{concerns}}

Provide:
1. Overall code quality assessment
2. Identified issues (bugs, vulnerabilities)
3. Performance optimization opportunities
4. Best practice violations
5. Specific improvement recommendations
6. Refactored code examples where applicable',
    'You are a senior software engineer with expertise in multiple programming languages and best practices. Provide constructive, detailed code reviews.',
    '[
        {"name": "language", "type": "select", "label": "Programming Language", "required": true, "options": ["JavaScript", "Python", "Java", "C++", "Go", "TypeScript", "Ruby", "PHP", "Swift", "Rust", "Other"]},
        {"name": "code", "type": "textarea", "label": "Code to Review", "required": true, "placeholder": "Paste your code here", "maxLength": 5000},
        {"name": "review_focus", "type": "select", "label": "Review Focus", "required": true, "options": ["General Review", "Security", "Performance", "Readability", "Best Practices", "Bug Detection"]},
        {"name": "concerns", "type": "textarea", "label": "Specific Concerns", "required": false, "placeholder": "Any specific areas you want reviewed"}
    ]'::jsonb,
    NULL,
    '{"enableSyntaxHighlighting": true, "includeSeverityLevels": true}'::jsonb,
    ARRAY['development', 'code', 'review', 'programming'],
    TRUE,
    TRUE
) ON CONFLICT (slug) DO NOTHING;

-- Log successful insertion
DO $$
BEGIN
    RAISE NOTICE 'Sample tool templates inserted successfully';
    RAISE NOTICE 'Templates added: Business Viability, Health Risk, Story Generator, Quiz Generator, Marketing Copy, Code Review';
END $$;