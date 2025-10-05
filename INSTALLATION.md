# Prompt Machine v2.1.0-rc - Production Server Installation Guide

Complete step-by-step guide for deploying Prompt Machine on a fresh Ubuntu 22.04/24.04 server (AWS EC2/Bare Metal).

---

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Initial Server Setup](#part-1-initial-server-setup)
3. [GitHub SSH Configuration](#part-2-github-ssh-configuration)
4. [Clone Repository](#part-3-clone-repository-to-staging)
5. [Run Automated Installer](#part-4-run-automated-installer) ⭐ **Recommended**
6. [Manual Installation](#part-5-manual-installation-alternative) (Alternative)
7. [Post-Installation](#post-installation-setup)

---

## Prerequisites

### Server Requirements
- Fresh Ubuntu 22.04 or 24.04 server (AWS EC2, DigitalOcean, bare metal, etc.)
- Minimum 2GB RAM, 20GB disk space
- Root or sudo access
- Public IP address

### Domain Requirements
Configure these DNS A records **before** installation:
- `app.yourdomain.com` → Your server IP
- `api.yourdomain.com` → Your server IP  
- `*.tool.yourdomain.com` → Your server IP (wildcard)

### GitHub Access
- GitHub account with access to `git@github.com:Prompt-Machine/prompt-machine.git`
- SSH key added to GitHub (we'll set this up)

---

## Part 1: Initial Server Setup

### Step 1: Connect to Your Server

```bash
# Connect as root or ubuntu user
ssh root@your-server-ip
# OR
ssh ubuntu@your-server-ip
```

### Step 2: Switch to Root (if needed)

```bash
# If you logged in as ubuntu user
sudo -i
```

**From this point forward, all commands assume you're running as root.**

### Step 3: Update System

```bash
apt update && apt upgrade -y
```

### Step 4: Verify DNS Configuration

```bash
# Install dig if not available
apt install -y dnsutils

# Test DNS resolution
dig app.yourdomain.com +short
dig api.yourdomain.com +short

# Should show your server IP
```

---

## Part 2: GitHub SSH Configuration

### Step 1: Generate SSH Key (as root)

```bash
# Generate SSH key for root user
ssh-keygen -t ed25519 -C "root@$(hostname)"

# Press Enter to accept default location: /root/.ssh/id_ed25519
# Press Enter twice for no passphrase (recommended for automation)
```

### Step 2: Display and Copy Public Key

```bash
cat /root/.ssh/id_ed25519.pub
```

**Copy the entire output** (starts with `ssh-ed25519 ...`)

### Step 3: Add SSH Key to GitHub

1. Go to: https://github.com/settings/keys
2. Click **"New SSH key"**
3. Title: `Production Server - yourdomain.com`
4. Paste your public key
5. Click **"Add SSH key"**

### Step 4: Test GitHub Connection

```bash
ssh -T git@github.com

# Expected output:
# Hi username! You've successfully authenticated, but GitHub does not provide shell access.
```

If you see "Permission denied", verify:
- SSH key was added to GitHub correctly
- You're using the correct GitHub account
- The repository is accessible to your account

---

## Part 3: Clone Repository to Staging

### Step 1: Create Staging Directory

```bash
# Create a staging area for deployment
mkdir -p /tmp/prompt-machine-deploy
cd /tmp/prompt-machine-deploy
```

**Why /tmp/?** The installer will copy files from here to `/opt/prompt-machine` with proper ownership and permissions.

### Step 2: Clone Repository

```bash
git clone git@github.com:Prompt-Machine/prompt-machine.git .
```

**Note:** The `.` at the end clones into the current directory.

### Step 3: Verify Clone Success

```bash
ls -la
# Should see: api/, frontend/, scripts/, database/, etc.

# Check version
cat VERSION
# Should show: 2.1.0-rc
```

---

## Part 4: Run Automated Installer

### Step 1: Make Installer Executable

```bash
chmod +x scripts/install.sh
```

### Step 2: Run Installation Script

```bash
sudo bash scripts/install.sh
```

The installer will:
- ✅ Create `promptmachine` system user
- ✅ Install Node.js, PM2, Nginx, PostgreSQL, Redis
- ✅ Copy files to `/opt/prompt-machine`
- ✅ Set proper ownership: `promptmachine:promptmachine`
- ✅ Configure database and environment
- ✅ Setup nginx with HTTP-only config (SSL added later)
- ✅ Start application with PM2
- ✅ Configure firewall (SSH, HTTP, HTTPS)

### Step 3: Follow Interactive Prompts

The installer will ask for:
- **Domain names** (app, api, tools)
- **Database configuration** (local or remote)
- **Admin credentials** (email + password)
- **SMTP settings** (optional - skip if not ready)
- **Anthropic API key** (optional - skip if not ready)

### Step 4: Verify Installation

```bash
# Check PM2 process
sudo -u promptmachine pm2 list
# Status should be: online

# Check application logs
sudo -u promptmachine pm2 logs prompt-machine-api --lines 30

# Test API endpoint
curl http://localhost:3001/api/health
# Should return: {"status":"ok"}
```

---

## Part 5: Manual Installation (Alternative)

If the automated installer fails, use this manual process:

```bash
# 1. Become root
sudo su

# 2. Update system
apt update && apt upgrade -y

# 3. Install dependencies
apt install -y curl wget git build-essential software-properties-common \
  apt-transport-https ca-certificates gnupg lsb-release ufw unzip jq \
  htop net-tools postgresql-client postgresql-client-common openssl

# 4. Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 5. Install PM2
npm install -g pm2

# 6. Install Nginx
apt install -y nginx
systemctl enable nginx

# 7. Install PostgreSQL
apt install -y postgresql postgresql-contrib
systemctl enable postgresql
systemctl start postgresql

# 8. Install Redis
apt install -y redis-server
sed -i 's/^# maxmemory <bytes>/maxmemory 256mb/' /etc/redis/redis.conf
sed -i 's/^# maxmemory-policy noeviction/maxmemory-policy allkeys-lru/' /etc/redis/redis.conf
systemctl enable redis-server
systemctl restart redis-server

# 9. Create application user
useradd -r -s /bin/bash -d /opt/prompt-machine -m promptmachine
usermod -a -G www-data promptmachine

# 10. Copy application files
mkdir -p /opt/prompt-machine
cp -R ~/prompt-machine/* /opt/prompt-machine/
chown -R promptmachine:promptmachine /opt/prompt-machine

# 11. Create required directories
mkdir -p /opt/prompt-machine/logs
mkdir -p /opt/prompt-machine/uploads/avatars
mkdir -p /opt/prompt-machine/uploads/tools
mkdir -p /var/www/tools
chown -R promptmachine:promptmachine /opt/prompt-machine
chown -R promptmachine:promptmachine /var/www/tools
```

### Step 4: Configure Database

```bash
# Create database and user
sudo -u postgres psql << EOF
CREATE USER promptmachine_user WITH PASSWORD 'your-secure-password-here';
CREATE DATABASE promptmachine_db OWNER promptmachine_user;
GRANT ALL PRIVILEGES ON DATABASE promptmachine_db TO promptmachine_user;
ALTER USER promptmachine_user CREATEDB;
EOF

# Load database schema
cd /opt/prompt-machine
PGPASSWORD='your-secure-password-here' psql -h localhost -U promptmachine_user -d promptmachine_db < database/schema.sql

# Create admin user (install bcrypt first)
cd /tmp
npm install bcrypt

# Generate password hash and create admin
ADMIN_EMAIL="admin@yourdomain.com"
ADMIN_PASSWORD="YourSecurePassword123"
ADMIN_HASH=$(node -e "const bcrypt = require('bcrypt'); console.log(bcrypt.hashSync('$ADMIN_PASSWORD', 10));")

PGPASSWORD='your-secure-password-here' psql -h localhost -U promptmachine_user -d promptmachine_db << EOF
INSERT INTO users (email, password_hash, first_name, last_name, role, is_verified, created_at)
VALUES ('$ADMIN_EMAIL', '$ADMIN_HASH', 'System', 'Administrator', 'superadmin', true, NOW())
ON CONFLICT (email) DO UPDATE SET password_hash = '$ADMIN_HASH', role = 'superadmin';
EOF
```

**⚠️ SAVE THESE CREDENTIALS:**
- Database Password: (write it down)
- Admin Email: admin@yourdomain.com
- Admin Password: YourSecurePassword123

### Step 5: Configure Environment

```bash
cd /opt/prompt-machine

# Generate secrets
JWT_SECRET=$(openssl rand -hex 32)
SESSION_SECRET=$(openssl rand -hex 32)
ENCRYPTION_KEY=$(openssl rand -hex 16)

# Create .env file
cat > .env << EOF
# Environment
NODE_ENV=production
PORT=3001

# URLs and Domains
APP_URL=https://app.yourdomain.com
API_URL=https://api.yourdomain.com
TOOL_DOMAIN=yourdomain.com

# Database
DB_HOST=localhost
DB_NAME=promptmachine_db
DB_USER=promptmachine_user
DB_PASSWORD=your-secure-password-here
DB_PORT=5432

# Redis
REDIS_ENABLED=true
REDIS_HOST=localhost
REDIS_PORT=6379

# Security
JWT_SECRET=$JWT_SECRET
SESSION_SECRET=$SESSION_SECRET
ENCRYPTION_KEY=$ENCRYPTION_KEY

# Email (optional - configure later)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

# AI (optional - configure later)
ANTHROPIC_API_KEY=

# Paths
INSTALL_DIR=/opt/prompt-machine
DEPLOYMENTS_DIR=/var/www/tools

# Nginx Configuration (enable in production)
CONFIGURE_NGINX=true
EOF

# Secure permissions
chmod 600 .env
chown promptmachine:promptmachine .env
```

### Step 6: Install Application Dependencies

```bash
cd /opt/prompt-machine
sudo -u promptmachine npm install --production
```

### Step 7: Initialize Git Repository

```bash
cd /opt/prompt-machine

# Configure git (already cloned from GitHub)
git config user.email "deploy@prompt-machine.local"
git config user.name "Prompt Machine Deployment"

# Verify remote
git remote -v
# Should show: origin  git@github.com:Prompt-Machine/prompt-machine.git
```

### Step 8: Configure Nginx

**⚠️ Important:** The nginx templates use HTTP-only configuration. SSL/HTTPS will be automatically added by certbot in Step 11.

```bash
# Remove default site
rm -f /etc/nginx/sites-enabled/default

# Create app domain config (HTTP-only, certbot adds HTTPS)
cat > /etc/nginx/sites-available/prompt-machine-app.conf << 'EOF'
server {
    listen 80;
    server_name app.yourdomain.com;
    
    root /opt/prompt-machine/frontend;
    index login.html index.html;
    
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    
    location / {
        try_files $uri $uri/ =404;
    }
    
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
    
    access_log /var/log/nginx/prompt-machine-app-access.log;
    error_log /var/log/nginx/prompt-machine-app-error.log;
}
EOF

# Create API domain config (HTTP-only, certbot adds HTTPS)
cat > /etc/nginx/sites-available/prompt-machine-api.conf << 'EOF'
upstream prompt_machine_api {
    server 127.0.0.1:3001;
    keepalive 64;
}

server {
    listen 80;
    server_name api.yourdomain.com;
    
    client_max_body_size 50M;
    
    location / {
        proxy_pass http://prompt_machine_api;
        proxy_http_version 1.1;
        
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        
        proxy_buffering off;
        proxy_cache_bypass $http_upgrade;
    }
    
    access_log /var/log/nginx/prompt-machine-api-access.log;
    error_log /var/log/nginx/prompt-machine-api-error.log;
}
EOF

# Create wildcard tools config (HTTP-only)
cat > /etc/nginx/sites-available/prompt-machine-tools.conf << 'EOF'
server {
    listen 80;
    server_name ~^(?<subdomain>.+)\.tool\.yourdomain\.com$;
    
    root /var/www/tools/$subdomain;
    index index.html;
    
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
    
    access_log /var/log/nginx/tools-$subdomain-access.log;
    error_log /var/log/nginx/tools-$subdomain-error.log;
}
EOF

# Replace yourdomain.com with your actual domain in all files
sed -i 's/yourdomain.com/yourrealdomain.com/g' /etc/nginx/sites-available/prompt-machine-*.conf

# Enable sites
ln -sf /etc/nginx/sites-available/prompt-machine-app.conf /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/prompt-machine-api.conf /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/prompt-machine-tools.conf /etc/nginx/sites-enabled/

# Test and reload
nginx -t
systemctl reload nginx
```

### Step 9: Configure Firewall

```bash
# Allow SSH (CRITICAL - do this first!)
ufw allow 22/tcp

# Allow HTTP and HTTPS
ufw allow 80/tcp
ufw allow 443/tcp

# Enable firewall
echo "y" | ufw enable

# Check status
ufw status
```

### Step 10: Start Application with PM2

```bash
cd /opt/prompt-machine

# Start as promptmachine user
sudo -u promptmachine pm2 start ecosystem.config.cjs

# Save PM2 configuration
sudo -u promptmachine pm2 save

# Setup PM2 to start on boot
env PATH=$PATH:/usr/bin pm2 startup systemd -u promptmachine --hp /opt/prompt-machine

# Check status
sudo -u promptmachine pm2 list
sudo -u promptmachine pm2 logs prompt-machine-api --lines 50
```

### Step 11: Configure SSL with Let's Encrypt

**Note:** Certbot will automatically modify your nginx configs to add HTTPS, SSL certificates, and HTTP→HTTPS redirects.

```bash
# Install certbot
apt install -y certbot python3-certbot-nginx

# Get certificates - certbot automatically updates nginx configs
certbot --nginx -d app.yourdomain.com --non-interactive --agree-tos --email admin@yourdomain.com --redirect
certbot --nginx -d api.yourdomain.com --non-interactive --agree-tos --email admin@yourdomain.com --redirect

# For wildcard certificate (requires manual DNS validation)
# Note: This is for *.tool.yourdomain.com subdomains
certbot certonly --manual --preferred-challenges dns \
  -d "*.tool.yourdomain.com" -d "yourdomain.com"

# Follow the prompts to add TXT records to your DNS
# Then manually update the tools nginx config to use the wildcard cert

# Setup auto-renewal
systemctl enable certbot.timer
systemctl start certbot.timer
```

---

## Part 5: Verify Installation

### Check Services

```bash
# Check PM2
sudo -u promptmachine pm2 list
sudo -u promptmachine pm2 logs --lines 20

# Check Nginx
systemctl status nginx

# Check PostgreSQL
systemctl status postgresql

# Check Redis
redis-cli ping
```

### Test URLs

```bash
# Test API
curl http://localhost:3001/api/health

# Test from outside
curl https://api.yourdomain.com/api/health
```

### Access Your Application

1. Open browser: `https://app.yourdomain.com`
2. Login with admin credentials
3. Verify dashboard loads

---

## Part 6: Post-Installation Configuration

### Configure Email (Optional)

Edit `/opt/prompt-machine/.env` and add SMTP settings:
```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

Restart:
```bash
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Configure AI (Optional)

Add Anthropic API key to `.env`:
```bash
ANTHROPIC_API_KEY=sk-ant-...
```

Restart:
```bash
sudo -u promptmachine pm2 restart prompt-machine-api
```

---

## Post-Installation Setup

### Configure GitHub Access for promptmachine User

After installation, the application runs as the `promptmachine` user. For ongoing deployments and updates, this user needs GitHub access.

#### Option 1: Share Root's SSH Key (Quick)

```bash
# Copy root's SSH key to promptmachine user
mkdir -p /opt/prompt-machine/.ssh
cp /root/.ssh/id_ed25519* /opt/prompt-machine/.ssh/
chown -R promptmachine:promptmachine /opt/prompt-machine/.ssh
chmod 700 /opt/prompt-machine/.ssh
chmod 600 /opt/prompt-machine/.ssh/id_ed25519
chmod 644 /opt/prompt-machine/.ssh/id_ed25519.pub

# Test as promptmachine user
sudo -u promptmachine ssh -T git@github.com
# Should show: Hi username! You've successfully authenticated...
```

#### Option 2: Generate Separate SSH Key for promptmachine (More Secure)

```bash
# Generate new key for promptmachine user
sudo -u promptmachine ssh-keygen -t ed25519 -C "promptmachine@$(hostname)" -f /opt/prompt-machine/.ssh/id_ed25519 -N ""

# Display public key
sudo -u promptmachine cat /opt/prompt-machine/.ssh/id_ed25519.pub

# Add this key to GitHub:
# 1. Go to https://github.com/settings/keys
# 2. Click "New SSH key"
# 3. Title: "Production App User - yourdomain.com"
# 4. Paste the public key
# 5. Click "Add SSH key"

# Test connection
sudo -u promptmachine ssh -T git@github.com
```

### Setup Git Configuration for promptmachine User

```bash
# Configure git for promptmachine user
sudo -u promptmachine git config --global user.email "deploy@yourdomain.com"
sudo -u promptmachine git config --global user.name "Prompt Machine Deploy"

# Configure safe directory (fixes ownership warnings)
sudo -u promptmachine git config --global --add safe.directory /opt/prompt-machine
```

### Enable Future Updates via Git Pull

```bash
# Now the promptmachine user can pull updates
cd /opt/prompt-machine
sudo -u promptmachine git pull origin main

# Restart after updates
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Directory Structure Summary

After installation, your server will have:

```
/tmp/prompt-machine-deploy/          # Staging directory (optional, can be deleted)
├── api/
├── frontend/
├── scripts/
└── ...

/opt/prompt-machine/                  # Production directory
├── api/                              # Backend API code
├── frontend/                         # Frontend code
├── database/                         # SQL schemas
├── scripts/                          # Deployment scripts
├── logs/                             # Application logs
├── uploads/                          # User uploads
├── .env                              # Environment variables
├── .git/                             # Git repository
└── node_modules/                     # Node dependencies

/var/www/tools/                       # Deployed AI tools
└── [subdomain]/                      # Each tool gets its own directory
```

### Ownership and Permissions

All production files should be owned by `promptmachine:promptmachine`:

```bash
# Verify ownership
ls -la /opt/prompt-machine

# Fix if needed
chown -R promptmachine:promptmachine /opt/prompt-machine
chown -R promptmachine:promptmachine /var/www/tools

# Secure .env file
chmod 600 /opt/prompt-machine/.env
```

---

## Troubleshooting

### Application won't start - "too many unstable restarts"
This usually means dependencies weren't installed correctly:

```bash
# Clear PM2 process
sudo -u promptmachine pm2 delete prompt-machine-api

# Reinstall dependencies
cd /opt/prompt-machine
sudo -u promptmachine npm install --production

# Restart application
sudo -u promptmachine pm2 start ecosystem.config.cjs
sudo -u promptmachine pm2 save

# Check logs for errors
sudo -u promptmachine pm2 logs prompt-machine-api --lines 50
```

### Application won't start (general)
```bash
# Check logs
sudo -u promptmachine pm2 logs prompt-machine-api

# Check if port 3001 is in use
netstat -tulpn | grep 3001

# Restart application
sudo -u promptmachine pm2 restart prompt-machine-api
```

### Database connection failed
```bash
# Test database connection
PGPASSWORD='your-password' psql -h localhost -U promptmachine_user -d promptmachine_db -c "SELECT version();"

# Check PostgreSQL is running
systemctl status postgresql
```

### Nginx errors
```bash
# Test nginx config
nginx -t

# Check error logs
tail -f /var/log/nginx/prompt-machine-*-error.log
```

### SSL certificate issues
```bash
# Check certificate status
certbot certificates

# Renew certificates
certbot renew --dry-run
```

---

## Security Checklist

- [ ] Changed default admin password
- [ ] Configured firewall (UFW enabled)
- [ ] SSL certificates installed
- [ ] Strong database password set
- [ ] .env file has 600 permissions
- [ ] SSH key-only authentication enabled
- [ ] Regular backups configured
- [ ] System updates automated

---

## Backup Recommendations

### Database Backup
```bash
# Create backup script
cat > /opt/prompt-machine/backup-db.sh << 'EOF'
#!/bin/bash
BACKUP_DIR="/opt/prompt-machine-backups/$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
PGPASSWORD='your-password' pg_dump -h localhost -U promptmachine_user promptmachine_db > "$BACKUP_DIR/database.sql"
find /opt/prompt-machine-backups -maxdepth 1 -type d -mtime +7 -exec rm -rf {} \;
EOF

chmod +x /opt/prompt-machine/backup-db.sh

# Add to crontab (daily at 2 AM)
echo "0 2 * * * /opt/prompt-machine/backup-db.sh" | crontab -
```

---

## Next Steps

1. Change admin password in the application
2. Configure SMTP for email notifications
3. Add Anthropic API key for AI features
4. Review `UPGRADE.md` for how to update the application
5. Set up monitoring (optional)

---

## Support

For issues and updates:
- Check logs: `/opt/prompt-machine/logs/`
- PM2 logs: `sudo -u promptmachine pm2 logs`
- Nginx logs: `/var/log/nginx/`

**Installation Complete! 🎉**
