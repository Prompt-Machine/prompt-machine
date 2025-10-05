# Prompt Machine SAAS v2.0.0 - Fresh Server Installation Guide

Complete step-by-step guide for deploying Prompt Machine on a fresh Ubuntu 22.04/24.04 server (AWS EC2).

---

## Prerequisites

- Fresh Ubuntu 22.04 or 24.04 server on AWS EC2
- SSH access as root or sudo user
- Domain names configured:
  - `app.yourdomain.com` (Frontend)
  - `api.yourdomain.com` (Backend API)
  - `*.tool.yourdomain.com` (Wildcard for deployed tools)
- DNS A records pointing to your server IP

---

## Part 1: Initial Server Setup

### Step 1: Connect to Your Server

```bash
ssh ubuntu@your-server-ip
```

Or if using root:
```bash
ssh root@your-server-ip
```

### Step 2: Update System (First Time)

```bash
sudo apt update && sudo apt upgrade -y
```

### Step 3: Configure DNS (Before Installation)

Make sure these DNS records are set up:
- `app.yourdomain.com` → A record → Your server IP
- `api.yourdomain.com` → A record → Your server IP
- `*.tool.yourdomain.com` → Wildcard A record → Your server IP

Verify DNS propagation:
```bash
dig app.yourdomain.com
dig api.yourdomain.com
```

---

## Part 2: GitHub Repository Setup

### Step 1: Create GitHub Repository

1. Go to https://github.com/new
2. Create a new **private** repository: `prompt-machine-saas`
3. Do **NOT** initialize with README (we'll push existing code)

### Step 2: Install Git on Server

```bash
sudo apt install -y git
```

### Step 3: Configure Git

```bash
git config --global user.name "Your Name"
git config --global user.email "your-email@example.com"
```

### Step 4: Generate SSH Key for GitHub

```bash
# Generate SSH key
ssh-keygen -t ed25519 -C "your-email@example.com"

# Press Enter to accept default location
# Press Enter twice for no passphrase (or set one if you prefer)

# Display your public key
cat ~/.ssh/id_ed25519.pub
```

### Step 5: Add SSH Key to GitHub

1. Copy the public key output from above
2. Go to https://github.com/settings/keys
3. Click "New SSH key"
4. Paste your public key
5. Click "Add SSH key"

### Step 6: Test GitHub Connection

```bash
ssh -T git@github.com
# Should see: "Hi username! You've successfully authenticated..."
```

---

## Part 3: Prepare Installation Package

### Option A: Clone from Your Development/Replit

On your **development machine** (where you have the code):

```bash
# Navigate to your project
cd /path/to/prompt-machine

# Initialize git if not already done
git init
git add .
git commit -m "Initial commit - Prompt Machine SAAS v2.0.0"

# Add your GitHub remote
git remote add origin git@github.com:yourusername/prompt-machine-saas.git

# Push to GitHub
git branch -M main
git push -u origin main
```

### Option B: Create Deployment Package

If you prefer to upload files directly:

```bash
# On your development machine, create a zip
cd /path/to/prompt-machine
zip -r prompt-machine-deploy.zip . -x "node_modules/*" ".git/*" "logs/*"

# Upload to server
scp prompt-machine-deploy.zip ubuntu@your-server-ip:~/

# On server, extract
cd ~
unzip prompt-machine-deploy.zip -d prompt-machine-source
```

---

## Part 4: Install Prompt Machine

### Step 1: Clone Repository on Server

```bash
# On your server
cd ~
git clone git@github.com:yourusername/prompt-machine-saas.git
cd prompt-machine-saas
```

### Step 2: Make Install Script Executable

```bash
chmod +x scripts/install.sh
```

### Step 3: Run Installation Script

**⚠️ IMPORTANT:** The current install.sh needs improvements documented in `scripts/INSTALL_IMPROVEMENTS.md`. 

For now, you'll need to apply the critical fixes first, OR use this manual installation process:

#### Manual Installation Process (Recommended)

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
cp -R ~/prompt-machine-saas/* /opt/prompt-machine/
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
git init
git config user.email "deploy@prompt-machine.local"
git config user.name "Prompt Machine Deployment"

# Create .gitignore
cat > .gitignore << 'EOF'
node_modules/
.env
logs/
*.log
uploads/
.DS_Store
EOF

git add .
git commit -m "Initial deployment - Prompt Machine SAAS v2.0.0"

# Link to your GitHub repo
git remote add origin git@github.com:yourusername/prompt-machine-saas.git
git branch -M main
```

### Step 8: Configure Nginx

```bash
# Remove default site
rm -f /etc/nginx/sites-enabled/default

# Create app domain config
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

# Create API domain config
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

# Create wildcard tools config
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

```bash
# Install certbot
apt install -y certbot python3-certbot-nginx

# Get certificates (interactive)
certbot --nginx -d app.yourdomain.com
certbot --nginx -d api.yourdomain.com

# For wildcard certificate (requires DNS validation)
certbot certonly --manual --preferred-challenges dns \
  -d "*.tool.yourdomain.com" -d "yourdomain.com"

# Follow the prompts to add TXT records to your DNS
# Then update nginx config to use the wildcard cert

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

## Troubleshooting

### Application won't start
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
