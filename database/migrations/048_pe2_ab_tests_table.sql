-- Migration: 048_pe2_ab_tests_table.sql
-- Description: Create table for PE2 A/B test results storage
-- Date: 2026-01-14

-- Create pe2_ab_tests table
CREATE TABLE IF NOT EXISTS pe2_ab_tests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    project_id INTEGER REFERENCES pe2_projects(id) ON DELETE SET NULL,
    variant_a JSONB NOT NULL,
    variant_b JSONB NOT NULL,
    winner VARCHAR(1) CHECK (winner IN ('A', 'B')),
    scores JSONB,
    test_input JSONB,
    evaluation_details JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_pe2_ab_tests_user_id ON pe2_ab_tests(user_id);
CREATE INDEX IF NOT EXISTS idx_pe2_ab_tests_project_id ON pe2_ab_tests(project_id);
CREATE INDEX IF NOT EXISTS idx_pe2_ab_tests_created_at ON pe2_ab_tests(created_at DESC);

-- Add comment for documentation
COMMENT ON TABLE pe2_ab_tests IS 'Stores A/B test results for PE2 prompt optimization';
COMMENT ON COLUMN pe2_ab_tests.variant_a IS 'JSON containing systemPrompt and executionTemplate for variant A';
COMMENT ON COLUMN pe2_ab_tests.variant_b IS 'JSON containing systemPrompt and executionTemplate for variant B';
COMMENT ON COLUMN pe2_ab_tests.winner IS 'Winner of the A/B test (A or B)';
COMMENT ON COLUMN pe2_ab_tests.scores IS 'JSON containing score breakdown for each variant';
COMMENT ON COLUMN pe2_ab_tests.test_input IS 'JSON containing the test input data used for evaluation';
COMMENT ON COLUMN pe2_ab_tests.evaluation_details IS 'JSON containing detailed AI evaluation feedback';
