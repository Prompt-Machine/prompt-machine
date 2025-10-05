# Prompt Machine Install Script - Critical Improvements

## Overview
This document outlines the critical issues found in `scripts/install.sh` and provides solutions. All necessary template files have been created in this repository.

## Files Created
- ✅ `scripts/upgrade.sh` - Production-ready upgrade script
- ✅ `ecosystem.config.cjs` - PM2 configuration template
- ✅ `scripts/nginx-templates/app.conf` - Frontend nginx config
- ✅ `scripts/nginx-templates/api.conf` - API nginx config  
- ✅ `scripts/nginx-templates/tools-wildcard.conf` - Wildcard subdomain config

---

## Critical Issues Found

### 1. ❌ Bash Error Handling (Line 14)
**Problem:**
```bash
set -e  # Exit on error
```

**Solution:**
```bash
set -euo pipefail  # Exit on error, undefined vars, and pipe failures
```

**Why:** Prevents silent failures from undefined variables and failed pipe commands.

---

### 2. ❌ No Git Repository Initialization
**Problem:** Install script doesn't set up git repository, making upgrades impossible.

**Solution:** Add after `copy_application_files()`:
```bash
initialize_git_repo() {
    CURRENT_STEP="initialize_git_repo"
    if is_step_completed "initialize_git_repo"; then
        print_status "Git repository already initialized, skipping..."
        return
    fi
    
    print_status "Initializing git repository..."
    
    cd "$INSTALL_DIR"
    
    # Initialize git if not already done
    if [ ! -d "$INSTALL_DIR/.git" ]; then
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
        
        # Initial commit
        git add .
        git commit -m "Initial deployment - Prompt Machine SAAS v2.0.0"
        
        print_success "Git repository initialized"
    else
        print_status "Git repository already exists"
    fi
    
    mark_step_completed "initialize_git_repo"
}
```

**Add to main():** After `copy_application_files`
```bash
initialize_git_repo
```

---

### 3. ❌ Hardcoded www-data User
**Problem:** Uses system user `www-data` instead of dedicated application user.

**Solution:** Add this function before `copy_application_files()`:
```bash
create_app_user() {
    CURRENT_STEP="create_app_user"
    if is_step_completed "create_app_user"; then
        print_status "Application user already created, skipping..."
        return
    fi
    
    print_status "Creating application user 'promptmachine'..."
    
    # Create user if doesn't exist
    if ! id "promptmachine" &>/dev/null; then
        useradd -r -s /bin/bash -d "$INSTALL_DIR" -m promptmachine
        print_success "User 'promptmachine' created"
    else
        print_status "User 'promptmachine' already exists"
    fi
    
    # Add to www-data group for nginx compatibility
    usermod -a -G www-data promptmachine
    
    mark_step_completed "create_app_user"
}
```

**Update all references:**
- Line 881: `chown -R www-data:www-data "$INSTALL_DIR"` → `chown -R promptmachine:promptmachine "$INSTALL_DIR"`
- Line 883: `chown -R www-data:www-data "/var/www/tools"` → `chown -R promptmachine:promptmachine "/var/www/tools"`
- Line 952: `chown www-data:www-data "$INSTALL_DIR/.env"` → `chown promptmachine:promptmachine "$INSTALL_DIR/.env"`
- Line 992-993: Replace `www-data` with `promptmachine`
- Line 996: Replace `www-data` with `promptmachine`

**Add to main():** After `install_redis`
```bash
create_app_user
```

---

### 4. ❌ PM2 Direct File Start (Line 992)
**Problem:**
```bash
sudo -u www-data pm2 start api/src/index.js --name prompt-machine-api
```

**Solution:** Use the ecosystem.config.cjs file (already created):
```bash
configure_pm2() {
    CURRENT_STEP="configure_pm2"
    if is_step_completed "configure_pm2"; then
        print_status "PM2 already configured, skipping..."
        return
    fi
    
    print_status "Configuring PM2..."
    
    cd "$INSTALL_DIR"
    
    # Copy ecosystem config if it doesn't exist
    if [ ! -f "ecosystem.config.cjs" ]; then
        print_error "ecosystem.config.cjs not found in installation"
        exit 1
    fi
    
    # Create logs directory
    mkdir -p "$INSTALL_DIR/logs"
    chown -R promptmachine:promptmachine "$INSTALL_DIR/logs"
    
    # Start with PM2 as app user
    print_status "Starting application with PM2..."
    sudo -u promptmachine pm2 start ecosystem.config.cjs
    sudo -u promptmachine pm2 save
    
    # Setup startup script
    env PATH=$PATH:/usr/bin pm2 startup systemd -u promptmachine --hp "$INSTALL_DIR"
    
    # Wait for app to start
    sleep 5
    
    mark_step_completed "configure_pm2"
    print_success "Application started with PM2"
}
```

---

### 5. ❌ Incomplete Nginx Configuration (Line 970)
**Problem:**
```bash
# Note: Full nginx configuration would go here
# Keeping it brief for space
```

**Solution:** Replace `configure_nginx()` function with:
```bash
configure_nginx() {
    CURRENT_STEP="configure_nginx"
    if is_step_completed "configure_nginx"; then
        print_status "Nginx already configured, skipping..."
        return
    fi
    
    print_status "Configuring Nginx sites..."
    
    # Remove default site
    rm -f /etc/nginx/sites-enabled/default
    
    # Check if we have nginx templates
    if [ ! -d "$EXTRACTION_DIR/scripts/nginx-templates" ]; then
        print_error "Nginx templates not found in $EXTRACTION_DIR/scripts/nginx-templates"
        exit 1
    fi
    
    # Configure APP domain
    print_status "Configuring app domain: $APP_DOMAIN"
    sed -e "s|APP_DOMAIN|$APP_DOMAIN|g" \
        -e "s|INSTALL_DIR|$INSTALL_DIR|g" \
        "$EXTRACTION_DIR/scripts/nginx-templates/app.conf" > /etc/nginx/sites-available/prompt-machine-app.conf
    ln -sf /etc/nginx/sites-available/prompt-machine-app.conf /etc/nginx/sites-enabled/
    
    # Configure API domain
    print_status "Configuring API domain: $API_DOMAIN"
    sed "s|API_DOMAIN|$API_DOMAIN|g" \
        "$EXTRACTION_DIR/scripts/nginx-templates/api.conf" > /etc/nginx/sites-available/prompt-machine-api.conf
    ln -sf /etc/nginx/sites-available/prompt-machine-api.conf /etc/nginx/sites-enabled/
    
    # Configure tool subdomains (wildcard)
    print_status "Configuring tool subdomains: *.tool.${TOOL_SUBDOMAIN#*.}"
    TOOL_BASE_DOMAIN="${TOOL_SUBDOMAIN#*.}"
    sed "s|TOOL_DOMAIN|$TOOL_BASE_DOMAIN|g" \
        "$EXTRACTION_DIR/scripts/nginx-templates/tools-wildcard.conf" > /etc/nginx/sites-available/prompt-machine-tools.conf
    ln -sf /etc/nginx/sites-available/prompt-machine-tools.conf /etc/nginx/sites-enabled/
    
    # Test configuration
    print_status "Testing Nginx configuration..."
    if nginx -t > /dev/null 2>&1; then
        print_success "Nginx configuration valid"
    else
        print_error "Nginx configuration test failed"
        nginx -t
        exit 1
    fi
    
    # Reload Nginx
    systemctl reload nginx
    
    mark_step_completed "configure_nginx"
    print_success "Nginx configured for all domains"
}
```

---

### 6. ❌ No Health Check/Verification
**Problem:** Script doesn't verify the application actually started.

**Solution:** Add after `configure_pm2()`:
```bash
verify_installation() {
    print_status "Verifying installation..."
    
    # Check if PM2 process is running
    if ! sudo -u promptmachine pm2 list | grep -q "online.*prompt-machine-api"; then
        print_error "Application is not running!"
        sudo -u promptmachine pm2 list
        exit 1
    fi
    print_success "PM2 process running"
    
    # Check if API port is listening
    sleep 5
    if nc -z localhost 3001 2>/dev/null; then
        print_success "API listening on port 3001"
    else
        print_warning "API not listening on port 3001 (may be normal if nginx handles it)"
    fi
    
    # Check if Nginx is serving sites
    if systemctl is-active --quiet nginx; then
        print_success "Nginx is active"
    else
        print_error "Nginx is not running!"
        systemctl status nginx
        exit 1
    fi
    
    # Test health endpoint
    if command -v curl >/dev/null 2>&1; then
        if curl -f -s http://localhost:3001/api/health >/dev/null 2>&1; then
            print_success "Health endpoint responding"
        else
            print_warning "Health endpoint not responding (may need warmup time)"
        fi
    fi
    
    print_success "Installation verification complete"
}
```

**Add to main():** After `configure_pm2`
```bash
verify_installation
```

---

### 7. ❌ Missing SSL/Let's Encrypt Setup
**Problem:** Asks about SSL but doesn't configure it.

**Solution:** Add this function:
```bash
configure_ssl() {
    if [[ "$USE_SSL" != "yes" ]] && [[ "$USE_SSL" != "y" ]]; then
        print_status "SSL not requested, skipping..."
        return
    fi
    
    CURRENT_STEP="configure_ssl"
    if is_step_completed "configure_ssl"; then
        print_status "SSL already configured, skipping..."
        return
    fi
    
    print_status "Configuring SSL with Let's Encrypt..."
    
    # Install certbot if not installed
    if ! command -v certbot >/dev/null 2>&1; then
        print_status "Installing certbot..."
        apt-get install -y certbot python3-certbot-nginx
    fi
    
    # Get certificates for each domain
    print_status "Obtaining SSL certificate for $APP_DOMAIN"
    certbot --nginx -d "$APP_DOMAIN" --non-interactive --agree-tos --email "$ADMIN_EMAIL" --redirect || {
        print_warning "Failed to get SSL for $APP_DOMAIN"
    }
    
    print_status "Obtaining SSL certificate for $API_DOMAIN"
    certbot --nginx -d "$API_DOMAIN" --non-interactive --agree-tos --email "$ADMIN_EMAIL" --redirect || {
        print_warning "Failed to get SSL for $API_DOMAIN"
    }
    
    # For wildcard, need DNS validation
    TOOL_BASE_DOMAIN="${TOOL_SUBDOMAIN#*.}"
    print_status "For wildcard SSL (*.tool.$TOOL_BASE_DOMAIN), run manually:"
    echo "  certbot certonly --manual --preferred-challenges dns -d \"*.tool.$TOOL_BASE_DOMAIN\" -d \"$TOOL_BASE_DOMAIN\""
    
    # Setup auto-renewal
    systemctl enable certbot.timer
    systemctl start certbot.timer
    
    mark_step_completed "configure_ssl"
    print_success "SSL configuration complete"
}
```

**Add to main():** After `configure_nginx`
```bash
configure_ssl
```

---

### 8. ❌ Missing Firewall Configuration
**Problem:** UFW installed but not configured.

**Solution:** Add this function:
```bash
configure_firewall() {
    CURRENT_STEP="configure_firewall"
    if is_step_completed "configure_firewall"; then
        print_status "Firewall already configured, skipping..."
        return
    fi
    
    print_status "Configuring firewall..."
    
    # Allow SSH first (important!)
    ufw allow 22/tcp
    
    # Allow HTTP and HTTPS
    ufw allow 80/tcp
    ufw allow 443/tcp
    
    # Enable firewall
    echo "y" | ufw enable
    
    # Show status
    ufw status
    
    mark_step_completed "configure_firewall"
    print_success "Firewall configured"
}
```

**Add to main():** After `install_nginx`
```bash
configure_firewall
```

---

## Summary of Changes Needed in main()

Replace the Phase 1 and Phase 2 sections with:

```bash
# Phase 1: System Setup
update_system
install_dependencies
install_nodejs
install_nginx
configure_firewall          # NEW
install_postgresql
install_redis
create_app_user            # NEW

# Phase 2: Application Setup
copy_application_files
initialize_git_repo        # NEW
setup_database
install_application
configure_environment
configure_nginx            # IMPROVED
configure_ssl              # NEW
configure_pm2              # IMPROVED
verify_installation        # NEW
```

---

## Testing the Improvements

1. **Backup current install.sh:**
   ```bash
   cp scripts/install.sh scripts/install.sh.backup
   ```

2. **Apply changes incrementally** - Test after each major change

3. **Test the upgrade script:**
   ```bash
   chmod +x scripts/upgrade.sh
   ./scripts/upgrade.sh --help
   ```

4. **Verify files are in place:**
   ```bash
   ls -la ecosystem.config.cjs
   ls -la scripts/nginx-templates/
   ```

---

## How to Use the Upgrade Script

Once installed with git repository:

```bash
# Normal upgrade (with backup)
sudo -u promptmachine ./scripts/upgrade.sh

# Force upgrade even if no changes
sudo -u promptmachine ./scripts/upgrade.sh --force

# Skip backup (faster, but risky)
sudo -u promptmachine ./scripts/upgrade.sh --skip-backup

# View help
./scripts/upgrade.sh --help
```

The upgrade script will:
1. ✅ Check for git updates
2. ✅ Create automatic backups
3. ✅ Stop the application safely
4. ✅ Pull latest code
5. ✅ Install dependencies (if package.json changed)
6. ✅ Run database migrations (if schema changed)
7. ✅ Restart the application
8. ✅ Verify deployment
9. ✅ Automatic rollback on failure

---

## Environment Variable for NGINX

The install script should also set `CONFIGURE_NGINX=true` in the .env file for production:

Add to line 945 in `configure_environment()`:
```bash
# Nginx Configuration
CONFIGURE_NGINX=true
```

This enables the application to manage nginx configs for deployed tools.

---

## Final Checklist

- [ ] Update `set -e` to `set -euo pipefail`
- [ ] Add `create_app_user()` function
- [ ] Add `initialize_git_repo()` function  
- [ ] Replace all `www-data` with `promptmachine`
- [ ] Update `configure_pm2()` to use ecosystem.config.cjs
- [ ] Replace `configure_nginx()` with complete version
- [ ] Add `configure_ssl()` function
- [ ] Add `configure_firewall()` function
- [ ] Add `verify_installation()` function
- [ ] Update `main()` function call order
- [ ] Set `CONFIGURE_NGINX=true` in .env
- [ ] Ensure nginx templates are included in package
- [ ] Ensure ecosystem.config.cjs is included in package
- [ ] Test on fresh Ubuntu 22.04/24.04 server
