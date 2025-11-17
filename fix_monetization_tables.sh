#!/bin/bash
# Fix monetization_packages table - Add missing columns
# Run this script from /opt/prompt-machine directory

# Load environment variables
source .env

echo "=== Monetization Packages Table Migration ==="
echo "Database: $DB_NAME"
echo "Host: $DB_HOST"
echo "User: $DB_USER"
echo ""

# SQL to add missing columns
SQL_MIGRATION=$(cat <<'EOSQL'
-- Add missing columns to monetization_packages
ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS is_customizable BOOLEAN DEFAULT false;
ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS allow_module_selection BOOLEAN DEFAULT false;
ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS allow_feature_selection BOOLEAN DEFAULT false;
ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS base_price_monthly NUMERIC(10,2);
ALTER TABLE monetization_packages ADD COLUMN IF NOT EXISTS base_price_yearly NUMERIC(10,2);

-- Verify columns were added
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'monetization_packages'
AND column_name IN ('is_customizable', 'allow_module_selection', 'allow_feature_selection', 'base_price_monthly', 'base_price_yearly')
ORDER BY column_name;
EOSQL
)

echo "Attempting migration with application user..."
echo "$SQL_MIGRATION" | PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME

if [ $? -eq 0 ]; then
    echo ""
    echo "✅ Migration completed successfully!"
    exit 0
else
    echo ""
    echo "❌ Migration failed with application user"
    echo ""
    echo "The table 'monetization_packages' is owned by 'postgres' user."
    echo "You need to run this migration with postgres superuser credentials."
    echo ""
    echo "Option 1: Run with postgres user (if you have the password):"
    echo "  PGPASSWORD='<postgres_password>' psql -h $DB_HOST -U postgres -d $DB_NAME -f /tmp/add_monetization_package_columns.sql"
    echo ""
    echo "Option 2: Grant permissions to application user first:"
    echo "  As postgres user, run: ALTER TABLE monetization_packages OWNER TO promptmachine_user061619;"
    echo ""
    echo "Option 3: Contact your database administrator to run:"
    echo "  /tmp/add_monetization_package_columns.sql"
    exit 1
fi
