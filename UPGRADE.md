# Prompt Machine SAAS v2.0.0 - Upgrade Guide

Complete guide for upgrading your production Prompt Machine installation.

---

## Prerequisites

- Prompt Machine already installed (see `INSTALLATION.md`)
- SSH access to your server
- Git repository initialized during installation
- GitHub repository with your code

---

## Upgrade Methods

### Method 1: Automated Upgrade Script (Recommended)

The upgrade script automatically handles:
- ✅ Backup creation (database + files)
- ✅ Git pull from remote
- ✅ Dependency installation
- ✅ Database migration detection
- ✅ Application restart
- ✅ Health verification
- ✅ Automatic rollback on failure

#### Quick Upgrade

```bash
# SSH to your server
ssh ubuntu@your-server-ip

# Navigate to installation directory
cd /opt/prompt-machine

# Run upgrade script
sudo -u promptmachine ./scripts/upgrade.sh
```

The script will:
1. Check for updates on GitHub
2. Create automatic backup
3. Pull latest code
4. Install new dependencies (if needed)
5. Apply database migrations (if needed)
6. Restart the application
7. Verify everything is working

#### Upgrade Options

```bash
# Force upgrade even if no changes detected
sudo -u promptmachine ./scripts/upgrade.sh --force

# Skip backup (faster but risky - not recommended)
sudo -u promptmachine ./scripts/upgrade.sh --skip-backup

# View help
./scripts/upgrade.sh --help
```

---

### Method 2: Manual Upgrade

If you prefer manual control or the upgrade script fails:

#### Step 1: Create Backup

```bash
# Create backup directory
BACKUP_DIR="/opt/prompt-machine-backups/$(date +%Y%m%d_%H%M%S)"
sudo mkdir -p "$BACKUP_DIR"

# Backup application files
sudo rsync -av --exclude='node_modules' --exclude='.git' --exclude='logs' \
  /opt/prompt-machine/ "$BACKUP_DIR/app/"

# Backup database
source /opt/prompt-machine/.env
PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -U "$DB_USER" "$DB_NAME" > "$BACKUP_DIR/database.sql"

# Backup PM2 config
sudo -u promptmachine pm2 save

echo "Backup created at: $BACKUP_DIR"
```

#### Step 2: Stop Application

```bash
cd /opt/prompt-machine
sudo -u promptmachine pm2 stop prompt-machine-api
sudo -u promptmachine pm2 delete prompt-machine-api
```

#### Step 3: Pull Latest Code

```bash
cd /opt/prompt-machine
sudo -u promptmachine git stash push -m "Backup before upgrade"
sudo -u promptmachine git pull origin main
```

#### Step 4: Install Dependencies

```bash
cd /opt/prompt-machine
sudo -u promptmachine npm install --production
```

#### Step 5: Run Database Migrations (if needed)

```bash
# Check if schema.sql changed
git diff HEAD~1 HEAD database/schema.sql

# If changes detected, apply them
source /opt/prompt-machine/.env
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" < database/schema.sql
```

#### Step 6: Restart Application

```bash
cd /opt/prompt-machine
sudo -u promptmachine pm2 start ecosystem.config.cjs
sudo -u promptmachine pm2 save
```

#### Step 7: Verify Deployment

```bash
# Check PM2 status
sudo -u promptmachine pm2 list

# Check logs
sudo -u promptmachine pm2 logs prompt-machine-api --lines 50

# Test API
curl http://localhost:3001/api/health

# Test external access
curl https://api.yourdomain.com/api/health
```

---

## Pushing Code Changes from Development to Production

### From Replit/Development Environment

```bash
# On your development machine (Replit)
cd /path/to/prompt-machine

# Check current status
git status

# Stage your changes
git add .

# Commit changes
git commit -m "Description of changes"

# Push to GitHub (Prompt-Machine/prompt-machine repo)
git push origin main
```

### Then on Production Server

```bash
# SSH to production
ssh ubuntu@your-server-ip

# Navigate to installation
cd /opt/prompt-machine

# Run upgrade
sudo -u promptmachine ./scripts/upgrade.sh
```

---

## Common Upgrade Scenarios

### Scenario 1: Code Changes Only

```bash
# Push from dev
git push origin main

# Pull on production
cd /opt/prompt-machine
sudo -u promptmachine git pull origin main
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Scenario 2: New Dependencies Added

```bash
# After pulling code
sudo -u promptmachine npm install --production
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Scenario 3: Database Schema Changed

```bash
# Pull code first
sudo -u promptmachine git pull origin main

# Apply schema changes
source /opt/prompt-machine/.env
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" < database/schema.sql

# Restart application
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Scenario 4: Configuration Changes (.env)

```bash
# Edit .env file
sudo -u promptmachine nano /opt/prompt-machine/.env

# Restart to apply
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Scenario 5: Nginx Configuration Changed

```bash
# Update nginx configs
sudo nano /etc/nginx/sites-available/prompt-machine-app.conf

# Test configuration
sudo nginx -t

# Reload nginx
sudo systemctl reload nginx
```

---

## Rollback Procedure

### Automatic Rollback (Upgrade Script)

If the upgrade script fails, it automatically rolls back. You'll see:
```
ERROR: Upgrade failed! Starting rollback procedure...
Rolling back to /opt/prompt-machine-backups/20250105_143022...
```

### Manual Rollback

If you need to manually rollback:

```bash
# Find latest backup
ls -lt /opt/prompt-machine-backups/

# Set backup directory
BACKUP_DIR="/opt/prompt-machine-backups/20250105_143022"

# Stop application
sudo -u promptmachine pm2 stop prompt-machine-api
sudo -u promptmachine pm2 delete prompt-machine-api

# Restore files
sudo rsync -av --delete "$BACKUP_DIR/app/" /opt/prompt-machine/
sudo chown -R promptmachine:promptmachine /opt/prompt-machine

# Restore database
source /opt/prompt-machine/.env
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" < "$BACKUP_DIR/database.sql"

# Reinstall dependencies
cd /opt/prompt-machine
sudo -u promptmachine npm install --production

# Restart application
sudo -u promptmachine pm2 start ecosystem.config.cjs
sudo -u promptmachine pm2 save
```

---

## Upgrade Checklist

Before upgrading:
- [ ] Create manual backup (if not using upgrade script)
- [ ] Check disk space: `df -h`
- [ ] Review changes in GitHub
- [ ] Check current application status: `pm2 list`
- [ ] Note current version: `git rev-parse HEAD`

After upgrading:
- [ ] Verify PM2 status: `pm2 list`
- [ ] Check logs for errors: `pm2 logs`
- [ ] Test login and basic functionality
- [ ] Verify API endpoints respond
- [ ] Check nginx logs: `tail -f /var/log/nginx/*-error.log`

---

## Monitoring During Upgrade

### Watch Logs in Real-Time

```bash
# In one terminal: Watch PM2 logs
sudo -u promptmachine pm2 logs prompt-machine-api

# In another terminal: Watch nginx logs
sudo tail -f /var/log/nginx/prompt-machine-api-error.log
```

### Check Resource Usage

```bash
# CPU and memory
htop

# Disk space
df -h

# Database connections
sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity;"
```

---

## Troubleshooting Upgrades

### Upgrade Script Fails

```bash
# Check upgrade log
tail -f /var/log/prompt-machine-upgrade.log

# Check PM2 logs
sudo -u promptmachine pm2 logs prompt-machine-api

# Try manual upgrade instead
```

### Git Pull Conflicts

```bash
# See what files conflict
git status

# Option 1: Stash local changes
git stash
git pull origin main
git stash pop

# Option 2: Reset to remote (discards local changes)
git fetch origin
git reset --hard origin/main
```

### Dependencies Won't Install

```bash
# Clear npm cache
sudo -u promptmachine npm cache clean --force

# Remove node_modules and reinstall
cd /opt/prompt-machine
sudo -u promptmachine rm -rf node_modules
sudo -u promptmachine npm install --production
```

### Database Migration Errors

```bash
# Check database connection
source /opt/prompt-machine/.env
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "SELECT version();"

# Check for locked tables
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "SELECT * FROM pg_locks WHERE granted = false;"

# If stuck, restart PostgreSQL
sudo systemctl restart postgresql
```

### Application Won't Start After Upgrade

```bash
# Check PM2 logs for errors
sudo -u promptmachine pm2 logs prompt-machine-api --lines 100

# Check .env file exists and is readable
ls -la /opt/prompt-machine/.env

# Check file permissions
sudo chown -R promptmachine:promptmachine /opt/prompt-machine

# Try starting manually
cd /opt/prompt-machine
sudo -u promptmachine node api/src/index.js
```

---

## Zero-Downtime Upgrades (Advanced)

For critical production systems, use a blue-green deployment:

### Setup Blue-Green Deployment

```bash
# Install two PM2 instances
pm2 start ecosystem.config.cjs --name prompt-machine-blue
pm2 start ecosystem.config.cjs --name prompt-machine-green

# Configure nginx upstream with both
upstream prompt_machine_api {
    server 127.0.0.1:3001;
    server 127.0.0.1:3002;
}
```

### Deploy to Green First

```bash
# Stop green
pm2 stop prompt-machine-green

# Upgrade green instance
# ... run upgrade steps ...

# Start green
pm2 start prompt-machine-green

# If successful, upgrade blue
pm2 stop prompt-machine-blue
# ... run upgrade steps ...
pm2 start prompt-machine-blue
```

---

## Scheduled Maintenance Window

For major upgrades, schedule a maintenance window:

### 1. Notify Users (24 hours before)

Create a maintenance banner in the application or send email notifications.

### 2. During Maintenance Window

```bash
# Put application in maintenance mode
sudo -u promptmachine pm2 stop prompt-machine-api

# Create nginx maintenance page
echo "Under Maintenance - Back Soon" > /var/www/maintenance.html

# Update nginx to show maintenance page
# ... configure nginx to serve maintenance.html ...

# Perform upgrade
./scripts/upgrade.sh

# Remove maintenance mode
sudo systemctl reload nginx
```

---

## Backup Retention Policy

The upgrade script keeps the last 5 backups automatically. To manage manually:

```bash
# List all backups
ls -lt /opt/prompt-machine-backups/

# Remove backups older than 30 days
find /opt/prompt-machine-backups -maxdepth 1 -type d -mtime +30 -exec rm -rf {} \;

# Keep only last 10 backups
ls -t /opt/prompt-machine-backups | tail -n +11 | xargs -I {} rm -rf /opt/prompt-machine-backups/{}
```

---

## Testing Upgrades

### Test in Staging First

1. Clone production to a staging server
2. Run upgrade script on staging
3. Test all functionality
4. If successful, upgrade production

### Smoke Tests After Upgrade

```bash
# Test suite
curl https://api.yourdomain.com/api/health
curl https://app.yourdomain.com/
# ... more tests ...
```

---

## Emergency Rollback Script

Create a quick rollback script:

```bash
cat > /opt/prompt-machine/emergency-rollback.sh << 'EOF'
#!/bin/bash
LATEST_BACKUP=$(ls -t /opt/prompt-machine-backups | head -1)
echo "Rolling back to: $LATEST_BACKUP"
sudo -u promptmachine pm2 stop prompt-machine-api
sudo rsync -av --delete /opt/prompt-machine-backups/$LATEST_BACKUP/app/ /opt/prompt-machine/
sudo -u promptmachine pm2 start ecosystem.config.cjs
echo "Rollback complete"
EOF

chmod +x /opt/prompt-machine/emergency-rollback.sh
```

---

## Getting Help

If you encounter issues during upgrade:

1. Check `/var/log/prompt-machine-upgrade.log`
2. Check PM2 logs: `pm2 logs`
3. Check nginx logs: `/var/log/nginx/`
4. Review `INSTALLATION.md` for troubleshooting
5. Check GitHub issues

---

**Safe Upgrading! 🚀**
