# Database Migration Required

## Issue
The application user `promptmachine_user061619` does not have CREATE TABLE permissions on the database.

## Action Required
The database administrator needs to run the AI optimization migration:

```bash
psql -h mtlsql.llnet-inc.ca -U postgres -d promptmachine_db061619 -f database/migration-ai-optimization.sql
```

Or grant CREATE permissions to the app user:
```sql
GRANT CREATE ON SCHEMA public TO promptmachine_user061619;
```

## Tables Being Created
- `model_test_results` - Stores AI model performance test results
- `model_availability` - Tracks which models are available

## System Settings Added
- `ai_optimizer_enabled`
- `ai_default_provider`
- `ai_fallback_strategy`
- `ai_cache_enabled`
- `ai_cache_ttl`

## Until Migration Runs
The optimization features will work with fallback logic, but model testing/analytics won't be stored in the database.
