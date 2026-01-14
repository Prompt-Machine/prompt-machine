-- Migration 047: PDF Styles and Configuration
-- Adds PDF style templates and configuration options for PE 2 and PE 2.5 projects

-- Add PDF configuration columns to pe2_projects
ALTER TABLE pe2_projects
ADD COLUMN IF NOT EXISTS pdf_style VARCHAR(50) DEFAULT 'clean-modern',
ADD COLUMN IF NOT EXISTS pdf_qr_enabled BOOLEAN DEFAULT false;

-- Ensure pdf_config column exists (may already exist)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'pe2_projects' AND column_name = 'pdf_config'
    ) THEN
        ALTER TABLE pe2_projects ADD COLUMN pdf_config JSONB DEFAULT '{}';
    END IF;
END $$;

-- Update comment on pe25_projects.pdf_config for clarity
COMMENT ON COLUMN pe25_projects.pdf_config IS 'PDF configuration: {"style": "clean-modern", "qr_enabled": false, "include_inputs": true, "include_stats": true}';

-- Create PDF styles reference table
CREATE TABLE IF NOT EXISTS pdf_style_templates (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    preview_image_url VARCHAR(500),
    config JSONB DEFAULT '{}',
    is_active BOOLEAN DEFAULT true,
    display_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed the 5 PDF style templates
INSERT INTO pdf_style_templates (id, name, description, config, display_order) VALUES
('clean-modern', 'Clean Modern', 'Minimalist design with purple accents and clean typography. Perfect for general use.',
 '{"primary_color": "#7C3AED", "secondary_color": "#4F46E5", "bg_color": "#FFFFFF", "text_color": "#1F2937", "accent_color": "#8B5CF6", "header_style": "gradient", "font_family": "Helvetica"}', 1),
('professional-dark', 'Professional Dark', 'Dark theme with high contrast, ideal for formal and professional documents.',
 '{"primary_color": "#1E293B", "secondary_color": "#334155", "bg_color": "#0F172A", "text_color": "#F1F5F9", "accent_color": "#3B82F6", "header_style": "solid", "font_family": "Helvetica"}', 2),
('minimal-light', 'Minimal Light', 'Ultra-minimal design with maximum whitespace and subtle styling. Clean and simple.',
 '{"primary_color": "#6B7280", "secondary_color": "#9CA3AF", "bg_color": "#FAFAFA", "text_color": "#374151", "accent_color": "#A855F7", "header_style": "minimal", "font_family": "Helvetica"}', 3),
('colorful-gradient', 'Colorful Gradient', 'Vibrant gradients and bold colors for creative and eye-catching outputs.',
 '{"primary_color": "#EC4899", "secondary_color": "#8B5CF6", "bg_color": "#FFFFFF", "text_color": "#1F2937", "accent_color": "#F59E0B", "header_style": "gradient", "font_family": "Helvetica", "use_gradients": true}', 4),
('classic-corporate', 'Classic Corporate', 'Traditional business style with navy and gold accents. Perfect for professional reports.',
 '{"primary_color": "#1E3A5F", "secondary_color": "#2563EB", "bg_color": "#FFFFFF", "text_color": "#111827", "accent_color": "#D97706", "header_style": "solid", "font_family": "Helvetica"}', 5)
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    config = EXCLUDED.config,
    display_order = EXCLUDED.display_order;

-- Add index for faster style lookups
CREATE INDEX IF NOT EXISTS idx_pdf_style_templates_active ON pdf_style_templates(is_active, display_order);

-- Log migration
DO $$
BEGIN
    RAISE NOTICE 'Migration 047: PDF styles and configuration completed successfully';
END $$;
