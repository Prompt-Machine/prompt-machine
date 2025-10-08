# 🚀 PROMPT MACHINE v2.0.0rc - INSTALLATION INSTRUCTIONS

## For Claude CLI Implementation

**IMPORTANT**: Follow these steps exactly in order. This will upgrade your Prompt Machine from v1.5.0rc to v2.0.0rc with all new revolutionary features.

---

## 📋 PRE-INSTALLATION CHECKLIST

Before starting, ensure you have:
- [ ] Backed up your database
- [ ] Saved your current configuration files
- [ ] Confirmed Node.js version is 18 or higher
- [ ] PostgreSQL 14+ is running
- [ ] Have database superuser credentials ready

---

## 🗄️ STEP 1: DATABASE MIGRATION

### 1.1 Backup Current Database
```bash
pg_dump -U promptmachine_userbeta -h sql.prompt-machine.com promptmachine_dbbeta > backup_before_v2_$(date +%Y%m%d_%H%M%S).sql
```

### 1.2 Run Migration Script
```bash
psql -U promptmachine_userbeta -h sql.prompt-machine.com -d promptmachine_dbbeta < database-migration-v2.0.0rc.sql
```

### 1.3 Verify Migration
```bash
psql -U promptmachine_userbeta -h sql.prompt-machine.com -d promptmachine_dbbeta -c "SELECT * FROM tool_templates LIMIT 1;"
```

Expected: Should see tool template records

---

## 📦 STEP 2: INSTALL BACKEND FILES

### 2.1 Navigate to API Directory
```bash
cd /home/ubuntu/prompt-machine/api
```

### 2.2 Create New Service Files
```bash
# Create services directory if not exists
mkdir -p src/services

# Copy new services
cp /tmp/v2-files/api/services/universalGenerator.js src/services/
cp /tmp/v2-files/api/services/calculationEngine.js src/services/
cp /tmp/v2-files/api/services/permissionManager.js src/services/

# Copy new routes
cp /tmp/v2-files/api/routes/promptEngineerV2.js src/routes/

# Copy new middleware
mkdir -p src/middleware
cp /tmp/v2-files/api/middleware/fieldAccess.js src/middleware/
```

### 2.3 Update Main API Index
Add to `/home/ubuntu/prompt-machine/api/src/index.js`:

```javascript
// After existing route imports, add:
const promptEngineerV2Routes = require('./routes/promptEngineerV2');

// After existing route definitions, add:
app.use('/api/v2/prompt-engineer', promptEngineerV2Routes);
```

### 2.4 Install New Dependencies
```bash
cd /home/ubuntu/prompt-machine/api
npm install uuid@latest
```

---

## 🎨 STEP 3: INSTALL FRONTEND FILES

### 3.1 Navigate to Frontend Directory
```bash
cd /home/ubuntu/prompt-machine/frontend
```

### 3.2 Copy New Frontend Files
```bash
# Copy HTML files
cp /tmp/v2-files/frontend/index.html .          # NEW: Main dashboard
cp /tmp/v2-files/frontend/login.html .          # NEW: Login page
cp /tmp/v2-files/frontend/prompt-engineer-v2.html .

# Copy JavaScript
cp /tmp/v2-files/frontend/js/prompt-engineer-v2.js js/

# Copy Assessment Engine
cp /tmp/v2-files/frontend/js/assessment-engine.js js/
```

### 3.3 Update Navigation
The new index.html serves as the main dashboard and includes:
- Quick access to v2.0.0rc features
- Dashboard with stats and recent tools
- Version comparison table
- Links to both v2 and legacy v6 builders

No additional navigation updates needed - the new index.html handles everything!

---

## 🔧 STEP 4: UPDATE CONFIGURATION

### 4.1 Environment Variables
Add to `/home/ubuntu/prompt-machine/config/domains.env`:

```env
# v2.0.0rc Configuration
ENABLE_V2_FEATURES=true
ENABLE_FIELD_PERMISSIONS=true
ENABLE_AI_GENERATION=true
MAX_AI_REQUESTS_PER_HOUR=100
```

### 4.2 Update Package Features
Run this SQL to ensure package features are configured:

```sql
UPDATE packages 
SET features = features || 
    '{"v2_access": true, "field_permissions": true, "ai_generation": true}'::jsonb
WHERE name = 'premium';
```

---

## 🚀 STEP 5: DEPLOY CHANGES

### 5.1 Restart API Server
```bash
cd /home/ubuntu/prompt-machine
pm2 restart api
pm2 logs api --lines 50
```

Check for any errors in the logs.

### 5.2 Clear Browser Cache
Important: Tell users to clear their browser cache or hard refresh (Ctrl+F5)

### 5.3 Test Basic Functionality
```bash
# Test new API endpoint
curl -X GET http://localhost:3000/api/v2/prompt-engineer/templates \
  -H "Authorization: Bearer YOUR_TEST_TOKEN"
```

---

## ✅ STEP 6: VERIFICATION

### 6.1 Database Verification
```sql
-- Check new tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('tool_templates', 'field_permissions', 'calculation_rules');

-- Check field modifications
SELECT column_name FROM information_schema.columns
WHERE table_name = 'project_fields_v6'
AND column_name IN ('required_package_id', 'weight_in_calculation');
```

### 6.2 API Verification
```bash
# Check v2 routes are loaded
curl http://localhost:3000/api/v2/prompt-engineer/templates

# Should return JSON with tool templates
```

### 6.3 Frontend Verification
1. Navigate to `/prompt-engineer-v2.html`
2. Should see the new Universal AI Tool Creator interface
3. Try creating a test tool

---

## 🔄 STEP 7: CREATE TOOL DEPLOYMENT DIRECTORY

### 7.1 Setup Deployment Structure
```bash
# Create deployment directories
mkdir -p /home/ubuntu/prompt-machine/deployed-tools/templates
chmod 755 /home/ubuntu/prompt-machine/deployed-tools
```

### 7.2 Configure Nginx for Tool Subdomains
Add to `/etc/nginx/sites-available/prompt-machine`:

```nginx
# Wildcard subdomain for deployed tools
server {
    listen 80;
    listen 443 ssl http2;
    server_name *.tool.prompt-machine.com;
    
    root /home/ubuntu/prompt-machine/deployed-tools/$subdomain;
    index index.html;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    location /api/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 7.3 Reload Nginx
```bash
sudo nginx -t
sudo systemctl reload nginx
```

---

## 🎯 STEP 8: QUICK FUNCTIONALITY TEST

### 8.1 Create Test Tool via API
```bash
curl -X POST http://localhost:3000/api/v2/prompt-engineer/analyze-request \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "description": "I want to create a simple calculator",
    "toolType": "utility"
  }'
```

### 8.2 Test Field Permissions
```bash
curl -X GET http://localhost:3000/api/v2/prompt-engineer/projects/PROJECT_ID/field-permissions \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## 🐛 TROUBLESHOOTING

### Common Issues and Solutions:

#### 1. Migration Fails
```bash
# Check PostgreSQL connection
psql -U promptmachine_userbeta -h sql.prompt-machine.com -d promptmachine_dbbeta -c "SELECT 1;"

# If connection fails, check credentials in domains.env
```

#### 2. API Routes Not Found
```bash
# Check if routes are loaded
pm2 logs api | grep "prompt-engineer/v2"

# Restart with verbose logging
pm2 restart api --update-env
```

#### 3. Frontend Not Loading
```bash
# Check file permissions
ls -la /home/ubuntu/prompt-machine/frontend/prompt-engineer-v2.html

# Check browser console for errors
```

#### 4. Tools Not Deploying
```bash
# Check deployment directory permissions
ls -la /home/ubuntu/prompt-machine/deployed-tools/

# Check subdomain DNS
nslookup test.tool.prompt-machine.com
```

---

## 📊 POST-INSTALLATION

### Monitor System
```bash
# Watch API logs
pm2 logs api --lines 100

# Monitor database connections
psql -c "SELECT count(*) FROM pg_stat_activity;"

# Check disk space
df -h
```

### Performance Optimization
```bash
# Add database indexes if slow
psql -c "ANALYZE;"

# Increase PM2 instances if needed
pm2 scale api 4
```

---

## 🎉 SUCCESS INDICATORS

You'll know the installation is successful when:
1. ✅ New tables appear in database
2. ✅ `/api/v2/prompt-engineer/templates` returns data
3. ✅ Frontend shows "v2.0.0rc" badge
4. ✅ Can create a new tool through the interface
5. ✅ Field-level permissions show lock icons
6. ✅ AI suggestions work when creating fields
7. ✅ Tools can be deployed to subdomains

---

## 🆘 EMERGENCY ROLLBACK

If something goes wrong:

```bash
# 1. Restore database
psql -U promptmachine_userbeta -h sql.prompt-machine.com -d promptmachine_dbbeta < backup_before_v2_[timestamp].sql

# 2. Checkout previous version
cd /home/ubuntu/prompt-machine
git checkout stable-v1.5.0rc

# 3. Restart services
pm2 restart all

# 4. Clear any cached data
redis-cli FLUSHALL  # If using Redis
```

---

## 📝 FINAL NOTES

- **Version**: This installs v2.0.0rc (Release Candidate)
- **Breaking Changes**: None - fully backward compatible
- **New Features**: Universal tool generation, field permissions, AI integration
- **Support**: Check logs first, then create GitHub issue if needed

**Congratulations! You've successfully upgraded to Prompt Machine v2.0.0rc! 🚀**

---

## 🔐 SECURITY NOTES

After installation:
1. Review field permission settings
2. Test package-based access control
3. Monitor AI API usage (rate limiting active)
4. Ensure SSL certificates are valid for subdomains
5. Check firewall rules allow subdomain access

---

**Installation Time**: Approximately 15-20 minutes
**Downtime Required**: 2-3 minutes during PM2 restart
