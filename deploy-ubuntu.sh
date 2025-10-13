#!/bin/bash

# ================================================================
# Prompt Machine v3.5.0rc - Bare Metal Ubuntu Deployment Script
# ================================================================
# This script sets up Prompt Machine on a bare metal Ubuntu server
# Tested on: Ubuntu 22.04 LTS and 24.04 LTS
# 
# Prerequisites:
# - Fresh Ubuntu installation
# - Root or sudo access
# - Domain pointing to server (for SSL)
# - PostgreSQL database at mtlsql.llnet-inc.com
# ================================================================

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ================================================================
# CONFIGURATION - MODIFY THESE BEFORE RUNNING
# ================================================================

# Application Settings
APP_DIR="/opt/prompt-machine"
APP_USER="promptmachine"
APP_PORT=3001
FRONTEND_PORT=5000

# Domain Settings (CHANGE THESE!)
DOMAIN="prompt-machine.com"
SUBDOMAIN_WILDCARD="*.tool.prompt-machine.com"
ADMIN_EMAIL="admin@prompt-machine.com"

# Database Connection (DO NOT MODIFY - Uses mtlsql.llnet-inc.com)
DB_HOST="mtlsql.llnet-inc.com"
DB_PORT="5432"
DB_NAME="promptmachine_db061619"
DB_USER="postgres"
# DB_PASSWORD will be prompted during setup

# Node.js Version
NODE_VERSION="20"

# ================================================================
# FUNCTIONS
# ================================================================

log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
    exit 1
}

# ================================================================
# PRE-FLIGHT CHECKS
# ================================================================

log_info "Starting Prompt Machine deployment..."

# Check if running as root or with sudo
if [ "$EUID" -ne 0 ]; then 
    log_error "Please run as root or with sudo"
fi

# Check Ubuntu version
if ! grep -q "Ubuntu" /etc/os-release; then
    log_warning "This script is designed for Ubuntu. Proceed with caution."
fi

# ================================================================
# SYSTEM UPDATES
# ================================================================

log_info "Updating system packages..."
apt-get update
apt-get upgrade -y
apt-get install -y \
    curl \
    wget \
    git \
    build-essential \
    nginx \
    certbot \
    python3-certbot-nginx \
    postgresql-client \
    ufw \
    fail2ban \
    htop \
    unzip

log_success "System packages updated"

# ================================================================
# CREATE APPLICATION USER
# ================================================================

log_info "Creating application user..."
if ! id "$APP_USER" &>/dev/null; then
    useradd -m -s /bin/bash "$APP_USER"
    log_success "User $APP_USER created"
else
    log_info "User $APP_USER already exists"
fi

# ================================================================
# INSTALL NODE.JS
# ================================================================

log_info "Installing Node.js v$NODE_VERSION..."
curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
apt-get install -y nodejs

# Verify installation
node_version=$(node -v)
npm_version=$(npm -v)
log_success "Node.js $node_version and npm $npm_version installed"

# ================================================================
# INSTALL PM2
# ================================================================

log_info "Installing PM2 process manager..."
npm install -g pm2
pm2 startup systemd -u $APP_USER --hp /home/$APP_USER
log_success "PM2 installed"

# ================================================================
# CREATE APPLICATION DIRECTORY
# ================================================================

log_info "Setting up application directory..."
mkdir -p $APP_DIR
mkdir -p $APP_DIR/uploads/avatars
mkdir -p $APP_DIR/deployed-tools
mkdir -p $APP_DIR/logs
mkdir -p $APP_DIR/backups

# Set permissions
chown -R $APP_USER:$APP_USER $APP_DIR
chmod -R 755 $APP_DIR

log_success "Application directories created"

# ================================================================
# CLONE/COPY APPLICATION CODE
# ================================================================

log_info "Deploying application code..."

# If you have a git repository:
# cd $APP_DIR
# git clone https://github.com/yourusername/prompt-machine.git .

# Otherwise, copy from current directory:
# IMPORTANT: Run this script from the root of your Prompt Machine project
cp -r api $APP_DIR/
cp -r frontend $APP_DIR/
cp -r database $APP_DIR/
cp package*.json $APP_DIR/
cp .env.example $APP_DIR/.env 2>/dev/null || true

# Create .gitignore if not exists
cat > $APP_DIR/.gitignore << 'EOF'
node_modules/
.env
.env.local
uploads/
deployed-tools/
logs/
*.log
.DS_Store
*.swp
*.swo
*~
EOF

chown -R $APP_USER:$APP_USER $APP_DIR
log_success "Application code deployed"

# ================================================================
# INSTALL DEPENDENCIES
# ================================================================

log_info "Installing application dependencies..."
cd $APP_DIR
sudo -u $APP_USER npm install --production

log_success "Dependencies installed"

# ================================================================
# CONFIGURE ENVIRONMENT
# ================================================================

log_info "Configuring environment variables..."

# Prompt for database password if not set
if [ -z "$DB_PASSWORD" ]; then
    read -sp "Enter database password for $DB_USER@$DB_HOST: " DB_PASSWORD
    echo
fi

# Prompt for JWT secret
JWT_SECRET=$(openssl rand -hex 32)

# Create .env file
cat > $APP_DIR/.env << EOF
# Environment
NODE_ENV=production

# Application
PORT=$APP_PORT
FRONTEND_PORT=$FRONTEND_PORT
API_URL=http://localhost:$APP_PORT

# Database (PostgreSQL at mtlsql.llnet-inc.com)
DB_HOST=$DB_HOST
DB_PORT=$DB_PORT
DB_NAME=$DB_NAME
DB_USER=$DB_USER
DB_PASSWORD=$DB_PASSWORD

# Security
JWT_SECRET=$JWT_SECRET
CORS_ORIGINS=https://$DOMAIN,https://www.$DOMAIN

# Domain Configuration
DOMAIN=$DOMAIN
SUBDOMAIN_BASE=tool.$DOMAIN

# File Uploads
MAX_FILE_SIZE=10485760
UPLOAD_DIR=$APP_DIR/uploads

# Logging
LOG_LEVEL=info
LOG_DIR=$APP_DIR/logs

# Redis (optional - disable if not using)
REDIS_ENABLED=false

# Email (configure later if needed)
EMAIL_ENABLED=false

# AI Services (add your keys here)
# ANTHROPIC_API_KEY=
# OPENAI_API_KEY=
EOF

chown $APP_USER:$APP_USER $APP_DIR/.env
chmod 600 $APP_DIR/.env

log_success "Environment configured"

# ================================================================
# TEST DATABASE CONNECTION
# ================================================================

log_info "Testing database connection..."
export PGPASSWORD=$DB_PASSWORD
if psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME -c "SELECT 1" > /dev/null 2>&1; then
    log_success "Database connection successful"
else
    log_error "Failed to connect to database at $DB_HOST"
fi
unset PGPASSWORD

# ================================================================
# CREATE PM2 CONFIGURATION
# ================================================================

log_info "Creating PM2 configuration..."

cat > $APP_DIR/ecosystem.config.js << 'EOF'
module.exports = {
  apps: [
    {
      name: 'prompt-machine-api',
      script: './api/src/index.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      max_memory_restart: '1G'
    },
    {
      name: 'prompt-machine-frontend',
      script: './frontend/frontend-server.js',
      instances: 1,
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/frontend-error.log',
      out_file: './logs/frontend-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z'
    }
  ]
};
EOF

chown $APP_USER:$APP_USER $APP_DIR/ecosystem.config.js
log_success "PM2 configuration created"

# ================================================================
# CONFIGURE NGINX (PHASE 1 - HTTP ONLY)
# ================================================================

log_info "Configuring Nginx (HTTP only for initial setup)..."

# Remove default site
rm -f /etc/nginx/sites-enabled/default

# Create HTTP-only configuration for initial setup
cat > /etc/nginx/sites-available/prompt-machine << EOF
# Main application (HTTP only - will be updated with SSL)
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN app.$DOMAIN;

    # Logging
    access_log /var/log/nginx/prompt-machine-access.log;
    error_log /var/log/nginx/prompt-machine-error.log;

    # Max upload size
    client_max_body_size 10M;

    # Frontend
    location / {
        proxy_pass http://localhost:$FRONTEND_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # API
    location /api {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Static uploads
    location /uploads {
        alias $APP_DIR/uploads;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}

# API subdomain (HTTP only)
server {
    listen 80;
    listen [::]:80;
    server_name api.$DOMAIN;

    # Logging
    access_log /var/log/nginx/api-access.log;
    error_log /var/log/nginx/api-error.log;

    # Max upload size
    client_max_body_size 10M;

    # Proxy all requests to API
    location / {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# Create HTTP-only configuration for tools
cat > /etc/nginx/sites-available/prompt-machine-tools << EOF
server {
    listen 80;
    listen [::]:80;
    server_name $SUBDOMAIN_WILDCARD;

    # Extract subdomain
    set \$subdomain "";
    if (\$host ~* ^([^.]+)\.tool\.$DOMAIN\$) {
        set \$subdomain \$1;
    }

    # Serve deployed tool
    root $APP_DIR/deployed-tools/\$subdomain;
    index index.html;

    location / {
        try_files \$uri \$uri/ =404;
    }

    # API proxy for tools
    location /api {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# Enable sites
ln -sf /etc/nginx/sites-available/prompt-machine /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/prompt-machine-tools /etc/nginx/sites-enabled/

# Test configuration and start Nginx
nginx -t
systemctl reload nginx

log_success "Nginx configured (HTTP only)"

# ================================================================
# CONFIGURE FIREWALL
# ================================================================

log_info "Configuring firewall..."
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

log_success "Firewall configured"

# ================================================================
# SETUP SSL CERTIFICATES (PHASE 2)
# ================================================================

log_info "Setting up SSL certificates..."
log_warning "Make sure these domains point to this server:"
log_warning "  - $DOMAIN"
log_warning "  - api.$DOMAIN"
log_warning "  - app.$DOMAIN"
log_warning "  - *.tool.$DOMAIN (wildcard - requires DNS challenge)"
read -p "Press Enter to continue with SSL setup, or Ctrl+C to skip..."

# Request SSL certificates for main domain and subdomains
log_info "Requesting SSL certificate for main domain and subdomains..."
certbot --nginx \
    -d $DOMAIN \
    -d api.$DOMAIN \
    -d app.$DOMAIN \
    --non-interactive --agree-tos --email $ADMIN_EMAIL

log_success "SSL certificates configured for main domain"

# For wildcard, use DNS challenge (note: requires manual DNS TXT record)
log_info ""
log_info "================================================"
log_info "WILDCARD SSL SETUP (Manual DNS Challenge)"
log_info "================================================"
log_info "For *.tool.$DOMAIN, run this command manually:"
log_info ""
log_info "  certbot certonly --manual --preferred-challenges dns -d '*.tool.$DOMAIN'"
log_info ""
log_info "Then follow the prompts to add the DNS TXT record."
log_info "================================================"

# ================================================================
# UPDATE NGINX WITH SSL (PHASE 2)
# ================================================================

log_info "Updating Nginx configuration with SSL..."

# Update main site with SSL
cat > /etc/nginx/sites-available/prompt-machine << EOF
# Redirect HTTP to HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN api.$DOMAIN app.$DOMAIN;
    return 301 https://\$host\$request_uri;
}

# Main application with SSL (prompt-machine.com and app.prompt-machine.com)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name $DOMAIN app.$DOMAIN;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    
    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    # Logging
    access_log /var/log/nginx/prompt-machine-access.log;
    error_log /var/log/nginx/prompt-machine-error.log;

    # Max upload size
    client_max_body_size 10M;

    # Frontend
    location / {
        proxy_pass http://localhost:$FRONTEND_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # API
    location /api {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    # Static uploads
    location /uploads {
        alias $APP_DIR/uploads;
        expires 30d;
        add_header Cache-Control "public, immutable";
    }
}

# API subdomain (api.prompt-machine.com)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name api.$DOMAIN;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    
    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Logging
    access_log /var/log/nginx/api-access.log;
    error_log /var/log/nginx/api-error.log;

    # Max upload size
    client_max_body_size 10M;

    # Proxy all requests to API
    location / {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

# Note: Wildcard SSL will need manual DNS challenge setup
# Update tools config only if wildcard cert exists
if [ -f "/etc/letsencrypt/live/$SUBDOMAIN_WILDCARD/fullchain.pem" ]; then
    cat > /etc/nginx/sites-available/prompt-machine-tools << EOF
server {
    listen 80;
    listen [::]:80;
    server_name $SUBDOMAIN_WILDCARD;
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name $SUBDOMAIN_WILDCARD;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/$SUBDOMAIN_WILDCARD/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$SUBDOMAIN_WILDCARD/privkey.pem;
    
    # SSL configuration
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;

    # Extract subdomain
    set \$subdomain "";
    if (\$host ~* ^([^.]+)\.tool\.$DOMAIN\$) {
        set \$subdomain \$1;
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;

    # Serve deployed tool
    root $APP_DIR/deployed-tools/\$subdomain;
    index index.html;

    location / {
        try_files \$uri \$uri/ =404;
    }

    # API proxy for tools
    location /api {
        proxy_pass http://localhost:$APP_PORT;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF
fi

# Test and reload Nginx
nginx -t && systemctl reload nginx

log_success "Nginx updated with SSL configuration"

# ================================================================
# START APPLICATION
# ================================================================

log_info "Starting application with PM2..."
cd $APP_DIR
sudo -u $APP_USER pm2 start ecosystem.config.js
sudo -u $APP_USER pm2 save

log_success "Application started"

# ================================================================
# SETUP AUTOMATIC BACKUPS
# ================================================================

log_info "Setting up automatic database backups..."

cat > /etc/cron.daily/prompt-machine-backup << EOF
#!/bin/bash
# Daily backup of Prompt Machine database
export PGPASSWORD='$DB_PASSWORD'
BACKUP_FILE="$APP_DIR/backups/db-\$(date +%Y%m%d-%H%M%S).sql"
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME > \$BACKUP_FILE
gzip \$BACKUP_FILE
# Keep only last 30 days of backups
find $APP_DIR/backups -name "*.gz" -mtime +30 -delete
unset PGPASSWORD
EOF

chmod +x /etc/cron.daily/prompt-machine-backup
log_success "Automatic backups configured"

# ================================================================
# FINAL STATUS CHECK
# ================================================================

log_info "Running final status checks..."

# Check PM2 status
sudo -u $APP_USER pm2 status

# Check Nginx
systemctl status nginx --no-pager

# Check API health
sleep 5
if curl -f http://localhost:$APP_PORT/api/health > /dev/null 2>&1; then
    log_success "API is responding"
else
    log_warning "API health check failed - check PM2 logs"
fi

# ================================================================
# COMPLETION
# ================================================================

echo ""
log_success "=================================="
log_success "Prompt Machine deployment complete!"
log_success "=================================="
echo ""
echo "Next steps:"
echo "1. Update DNS records to point to this server"
echo "2. Add API keys to $APP_DIR/.env"
echo "3. Access your application at https://$DOMAIN"
echo "4. Login with: admin@prompt-machine.com"
echo ""
echo "Useful commands:"
echo "- View logs: sudo -u $APP_USER pm2 logs"
echo "- Restart app: sudo -u $APP_USER pm2 restart all"
echo "- Monitor: sudo -u $APP_USER pm2 monit"
echo ""
echo "Security notes:"
echo "- Change the admin password immediately"
echo "- Configure email settings in .env"
echo "- Set up monitoring and alerting"
echo "- Review and adjust firewall rules as needed"
echo ""
log_success "Deployment script completed successfully!"
