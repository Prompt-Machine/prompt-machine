## Installation Guide: Prompt Machine v1.5.0-beta
# Media Handling & File Management System

**Target Audience**: System Administrators
**Time Required**: 15-30 minutes
**Complexity**: Intermediate
**Database Access Required**: PostgreSQL Superuser (e.g., postgres)

---

## Pre-Installation Checklist

- [ ] Backup current database
- [ ] Verify PostgreSQL version 14+
- [ ] Verify Node.js version 18+
- [ ] Ensure disk space available (minimum 10GB recommended for file storage)
- [ ] Have database superuser credentials ready
- [ ] Application is in maintenance window (recommended)

---

## Step 1: Pre-Installation Backup

**Critical**: Always backup before major upgrades.

```bash
# Navigate to application directory
cd /opt/prompt-machine

# Load environment variables
source .env

# Create backup directory if it doesn't exist
mkdir -p backups

# Backup database
pg_dump -h $DB_HOST -p $DB_PORT -U postgres -d $DB_NAME > backups/pre-v1.5.0-backup-$(date +%Y%m%d-%H%M%S).sql

# Verify backup was created
ls -lh backups/
```

**Expected Output**: You should see a new .sql file with current timestamp.

---

## Step 2: Verify Current Installation

```bash
# Check current application status
pm2 status

# Check current version
grep '"version"' package.json

# Verify database connection
source .env
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "SELECT COUNT(*) FROM users;"
```

**Expected Output**:
- PM2 should show running processes
- Version should show 4.0.1
- Database query should return user count

---

## Step 3: Install Dependencies

```bash
cd /opt/prompt-machine

# Install new dependencies
npm install

# Verify critical packages installed
npm list pdfkit sharp canvas fluent-ffmpeg gifencoder archiver file-type
```

**Expected Output**: All packages should show as installed without errors.

**Note**: `canvas` may require build tools. If compilation fails:

```bash
# On Debian/Ubuntu
sudo apt-get install build-essential libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

# On CentOS/RHEL
sudo yum install gcc-c++ cairo-devel pango-devel libjpeg-turbo-devel giflib-devel

# Then retry
npm install canvas --build-from-source
```

---

## Step 4: Create File Storage Directories

```bash
# Create storage directory structure
mkdir -p /opt/prompt-machine/user-files/{uploads,downloads,generated,temp}

# Set ownership (adjust user as needed)
chown -R promptmachine:promptmachine /opt/prompt-machine/user-files

# Set permissions (secure - only app can access)
chmod 700 /opt/prompt-machine/user-files
chmod 700 /opt/prompt-machine/user-files/*

# Create temp upload directory
mkdir -p /tmp/prompt-machine-uploads
chmod 700 /tmp/prompt-machine-uploads

# Verify structure
tree -L 2 /opt/prompt-machine/user-files
# or
find /opt/prompt-machine/user-files -type d
```

**Expected Output**: Directory tree showing all subdirectories.

---

## Step 5: Run Database Migration

**Critical**: This step MUST be performed by a PostgreSQL superuser.

### Option A: Using postgres User (Recommended)

```bash
cd /opt/prompt-machine
source .env

# Run migration as postgres superuser
sudo -u postgres psql -h $DB_HOST -p $DB_PORT -d $DB_NAME -f database/ADMIN_RUN_v1.5.0-beta.sql
```

### Option B: Using Remote Admin Connection

```bash
cd /opt/prompt-machine

# You will be prompted for postgres password
psql -h mtlsql.llnet-inc.ca -p 5432 -U postgres -d promptmachine_db061619 -f database/ADMIN_RUN_v1.5.0-beta.sql
```

**Expected Output**:
```
GRANT
GRANT
CREATE TABLE
CREATE TABLE
CREATE TABLE
...
Migration v1.5.0-beta completed! Please verify tables were created.
```

### Verify Migration Success

```bash
source .env

# Check new tables exist
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME << EOF
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name IN ('user_files', 'media_generation_logs', 'file_share_links')
ORDER BY table_name;
EOF
```

**Expected Output**: All three tables should be listed.

---

## Step 6: Verify Environment Configuration

```bash
cd /opt/prompt-machine

# Check .env file has necessary variables
grep -E "^(FILE_STORAGE_DIR|TEMP_UPLOAD_DIR|DB_)" .env

# Add if missing:
echo "FILE_STORAGE_DIR=/opt/prompt-machine/user-files" >> .env
echo "TEMP_UPLOAD_DIR=/tmp/prompt-machine-uploads" >> .env
```

**Expected Variables**:
- DB_HOST
- DB_PORT
- DB_NAME
- DB_USER
- DB_PASSWORD
- FILE_STORAGE_DIR
- TEMP_UPLOAD_DIR

---

## Step 7: Test Configuration

```bash
# Test database connection with new tables
source .env
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME << EOF
-- Test new tables accessible
SELECT COUNT(*) as user_files FROM user_files;
SELECT COUNT(*) as media_logs FROM media_generation_logs;
SELECT COUNT(*) as share_links FROM file_share_links;

-- Test new user columns
SELECT storage_quota_mb, storage_used_mb, max_file_size_mb
FROM users
LIMIT 1;

-- Test new project columns
SELECT accepts_file_upload, output_formats
FROM projects
LIMIT 1;
EOF
```

**Expected Output**: Queries should execute without errors, returning 0 for counts (empty tables).

---

## Step 8: Restart Application

```bash
# Reload PM2 configuration (if ecosystem.config.js changed)
pm2 delete all
pm2 start ecosystem.config.js

# Or simply restart existing processes
pm2 restart all

# Watch logs for any errors
pm2 logs --lines 50
```

**Expected Output**:
```
🚀 Prompt Machine API Server v4.0.1
🔐 RBAC Permission System Active
📡 Server running on localhost:3001
File storage initialized successfully
```

---

## Step 9: Verify Application Health

```bash
# Check health endpoint
curl http://localhost:3001/health

# Check file stats endpoint (requires auth, will return 401 if not logged in - expected)
curl http://localhost:3001/api/files/stats

# Check PM2 status
pm2 status
```

**Expected Output**: Health endpoint should return JSON with "status": "healthy"

---

## Step 10: Test File Operations

### Through UI (Recommended):

1. Login to application: `https://your-domain.com`
2. Navigate to: **Dashboard → My Files**
3. Upload a test file (drag & drop or browse)
4. Verify file appears in list
5. Download the file
6. Delete the file

### Through API (Advanced):

```bash
# Get auth token (replace with actual credentials)
TOKEN=$(curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"yourpassword"}' \
  | jq -r '.token')

# Test file stats
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/api/files/stats

# Test media templates
curl -H "Authorization: Bearer $TOKEN" \
  http://localhost:3001/api/media/templates
```

---

## Step 11: Configure Automated Cleanup (Optional but Recommended)

Create cron job to cleanup expired temporary files:

```bash
# Edit crontab
crontab -e

# Add this line (runs daily at 3 AM)
0 3 * * * cd /opt/prompt-machine && node -e "require('./api/src/services/fileStorage').cleanupExpiredFiles().catch(console.error)"
```

Or create a system service:

```bash
# Create cleanup script
cat > /opt/prompt-machine/scripts/cleanup-files.js << 'EOF'
const fileStorage = require('../api/src/services/fileStorage');

async function cleanup() {
    try {
        const count = await fileStorage.cleanupExpiredFiles();
        console.log(`Cleaned up ${count} expired files`);
        process.exit(0);
    } catch (error) {
        console.error('Cleanup failed:', error);
        process.exit(1);
    }
}

cleanup();
EOF

# Make executable
chmod +x /opt/prompt-machine/scripts/cleanup-files.js

# Test
node /opt/prompt-machine/scripts/cleanup-files.js

# Add to crontab
echo "0 3 * * * node /opt/prompt-machine/scripts/cleanup-files.js >> /var/log/prompt-machine-cleanup.log 2>&1" | crontab -
```

---

## Step 12: Update Nginx Configuration (If Applicable)

If you use Nginx as reverse proxy, ensure file upload size limits are adequate:

```bash
# Edit Nginx config
sudo nano /etc/nginx/sites-available/prompt-machine

# Add or update in server block:
client_max_body_size 500M;  # Adjust based on your max file size
proxy_read_timeout 300;     # For large file uploads
proxy_send_timeout 300;
```

```bash
# Test configuration
sudo nginx -t

# Reload if successful
sudo systemctl reload nginx
```

---

## Verification Checklist

After installation, verify all functionality:

- [ ] Application starts without errors
- [ ] Database tables created successfully
- [ ] File storage directories exist with correct permissions
- [ ] Can access /dashboard/my-files.html
- [ ] Can upload a file
- [ ] Can download a file
- [ ] Can delete a file
- [ ] Storage quota displays correctly
- [ ] PM2 process running stable
- [ ] Logs show no errors

---

## Rollback Procedure

If critical issues occur, rollback steps:

1. **Stop Application**:
   ```bash
   pm2 stop all
   ```

2. **Restore Database**:
   ```bash
   source .env
   psql -h $DB_HOST -p $DB_PORT -U postgres -d $DB_NAME < backups/pre-v1.5.0-backup-YYYYMMDD-HHMMSS.sql
   ```

3. **Revert Code** (if needed):
   ```bash
   git checkout v4.0.1  # or previous stable version
   npm install
   ```

4. **Restart**:
   ```bash
   pm2 restart all
   ```

---

## Troubleshooting

### Issue: "Permission denied for schema public"

**Cause**: Migration run with wrong user
**Solution**: Run `database/ADMIN_RUN_v1.5.0-beta.sql` as postgres superuser

### Issue: "Cannot find module 'sharp'"

**Cause**: Native dependencies not compiled
**Solution**:
```bash
npm rebuild sharp
npm rebuild canvas
```

### Issue: File uploads fail with "ENOENT"

**Cause**: Storage directory doesn't exist or wrong permissions
**Solution**:
```bash
mkdir -p /opt/prompt-machine/user-files
chmod 700 /opt/prompt-machine/user-files
chown promptmachine:promptmachine /opt/prompt-machine/user-files
```

### Issue: "File storage initialization failed"

**Cause**: Application doesn't have write permissions
**Solution**: Check directory ownership and permissions (Step 4)

### Issue: PM2 process crashes immediately

**Cause**: Database migration not complete or environment misconfigured
**Solution**:
1. Check PM2 logs: `pm2 logs`
2. Verify database tables exist (Step 5)
3. Verify .env variables (Step 6)

---

## Post-Installation

### Configure User Storage Quotas

Update subscription plans with appropriate storage limits:

```sql
-- Connect to database
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME

-- Update storage quotas (if subscription_plans columns exist)
UPDATE subscription_plans
SET storage_quota_mb = 100,
    max_file_size_mb = 10
WHERE slug = 'free';

UPDATE subscription_plans
SET storage_quota_mb = 500,
    max_file_size_mb = 50
WHERE slug = 'basic';

UPDATE subscription_plans
SET storage_quota_mb = 5120,
    max_file_size_mb = 100
WHERE slug = 'pro';

UPDATE subscription_plans
SET storage_quota_mb = 51200,
    max_file_size_mb = 500
WHERE slug = 'enterprise';
```

### Monitor Disk Usage

```bash
# Create monitoring script
cat > /opt/prompt-machine/scripts/monitor-storage.sh << 'EOF'
#!/bin/bash
STORAGE_DIR="/opt/prompt-machine/user-files"
THRESHOLD=80  # Alert if over 80% full

USAGE=$(df -h $STORAGE_DIR | awk 'NR==2 {print $5}' | sed 's/%//')

if [ $USAGE -gt $THRESHOLD ]; then
    echo "WARNING: Storage usage at ${USAGE}%"
    # Add email notification here if desired
fi

echo "Storage usage: ${USAGE}%"
EOF

chmod +x /opt/prompt-machine/scripts/monitor-storage.sh

# Add to crontab (runs hourly)
echo "0 * * * * /opt/prompt-machine/scripts/monitor-storage.sh >> /var/log/storage-monitor.log 2>&1" | crontab -
```

---

## Support

For issues or questions:
- Review logs: `pm2 logs`
- Check release notes: `/opt/prompt-machine/RELEASE_NOTES_v1.5.0-beta.md`
- Review documentation: `/opt/prompt-machine/CLAUDE.md`

---

## Success Criteria

Installation is successful when:
1. All verification checks pass ✓
2. No errors in PM2 logs ✓
3. File upload/download working through UI ✓
4. Storage quotas tracking correctly ✓
5. PDF and image generation functional ✓

**Congratulations! Prompt Machine v1.5.0-beta is now installed.**
