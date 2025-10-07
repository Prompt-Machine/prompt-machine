#!/bin/bash

# Prompt Machine v3.0.0rc - Ubuntu Server Upgrade Script
# Production-grade upgrade script with comprehensive safety measures
# Usage: ./upgrade.sh [--force] [--skip-backup]

set -euo pipefail
IFS=$'\n\t'  # Set secure Internal Field Separator

# Script version for compatibility checking
SCRIPT_VERSION="3.0.0rc"

# Configuration
APP_DIR="/opt/prompt-machine"
APP_USER="promptmachine"
SERVICE_NAME="prompt-machine-api"
BACKUP_DIR="/opt/prompt-machine-backups"
LOG_FILE="/var/log/prompt-machine-upgrade.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Parse command line arguments
FORCE_UPDATE=false
SKIP_BACKUP=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --force)
            FORCE_UPDATE=true
            shift
            ;;
        --skip-backup)
            SKIP_BACKUP=true
            shift
            ;;
        -h|--help)
            echo "Usage: $0 [--force] [--skip-backup]"
            echo "  --force      Force update even if no changes detected"
            echo "  --skip-backup Skip database and file backup"
            exit 0
            ;;
        *)
            echo "Unknown option $1"
            exit 1
            ;;
    esac
done

# Logging functions
log() {
    echo -e "${GREEN}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}" | tee -a "$LOG_FILE"
}

warn() {
    echo -e "${YELLOW}[$(date +'%Y-%m-%d %H:%M:%S')] WARNING: $1${NC}" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[$(date +'%Y-%m-%d %H:%M:%S')] ERROR: $1${NC}" | tee -a "$LOG_FILE"
}

info() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')] $1${NC}" | tee -a "$LOG_FILE"
}

# Check if running with proper privileges
check_privileges() {
    # Allow running as root or with sudo
    if [[ $EUID -eq 0 ]]; then
        info "Running as root user"
    elif sudo -n true 2>/dev/null; then
        info "Running with sudo privileges"
    else
        error "This script requires root or sudo privileges"
        error "Please run as: sudo $0"
        exit 1
    fi
}

# Check if app directory exists
check_app_directory() {
    if [[ ! -d "$APP_DIR" ]]; then
        error "Application directory $APP_DIR does not exist"
        error "Please run the installation script first"
        exit 1
    fi
}

# Check if git repository
check_git_repo() {
    if [[ ! -d "$APP_DIR/.git" ]]; then
        error "Application directory is not a git repository"
        error "The installation may be outdated. Consider reinstalling."
        exit 1
    fi
}

# Get current git commit
get_current_commit() {
    sudo -u "$APP_USER" bash -c "cd $APP_DIR && git rev-parse HEAD"
}

# Check for updates
check_for_updates() {
    log "Fetching latest changes from remote..."
    
    # All git operations as app user
    local git_info=$(sudo -u "$APP_USER" bash -c "
        cd $APP_DIR
        git fetch origin
        echo \"current:\$(git rev-parse HEAD)\"
        echo \"remote:\$(git rev-parse origin/main)\"
    ")
    
    local current_commit=$(echo "$git_info" | grep "current:" | cut -d: -f2)
    local remote_commit=$(echo "$git_info" | grep "remote:" | cut -d: -f2)
    
    if [[ "$current_commit" == "$remote_commit" ]]; then
        if [[ "$FORCE_UPDATE" == false ]]; then
            info "No updates available. Use --force to upgrade anyway."
            exit 0
        else
            warn "No updates available but forcing upgrade..."
        fi
    else
        info "Updates available:"
        info "Current: $current_commit"
        info "Remote:  $remote_commit"
    fi
}

# Create backup
create_backup() {
    if [[ "$SKIP_BACKUP" == true ]]; then
        warn "Skipping backup as requested"
        return
    fi
    
    local backup_timestamp=$(date +%Y%m%d_%H%M%S)
    local backup_path="$BACKUP_DIR/$backup_timestamp"
    
    log "Creating backup at $backup_path..."
    
    # Create backup directory
    sudo mkdir -p "$backup_path"
    
    # Backup application files (excluding node_modules and .git)
    log "Backing up application files..."
    sudo rsync -av --exclude='node_modules' --exclude='.git' --exclude='logs' \
        "$APP_DIR/" "$backup_path/app/" 2>&1 | grep -v "^sending\|^sent\|^total" || true
    
    # Backup database
    if command -v pg_dump >/dev/null 2>&1; then
        log "Backing up database..."
        
        # Securely load database credentials from .env
        if [[ -f "$APP_DIR/.env" ]]; then
            # Use a subshell to prevent credential exposure
            (
                set +x  # Disable command tracing
                # Read credentials without exposing them in process list
                while IFS='=' read -r key value; do
                    case "$key" in
                        DB_HOST) DB_HOST="$value" ;;
                        DB_NAME) DB_NAME="$value" ;;
                        DB_USER) DB_USER="$value" ;;
                        DB_PASSWORD) DB_PASSWORD="$value" ;;
                        DB_PORT) DB_PORT="$value" ;;
                    esac
                done < <(grep -E "^(DB_HOST|DB_NAME|DB_USER|DB_PASSWORD|DB_PORT)=" "$APP_DIR/.env")
                
                # Create .pgpass file for secure authentication
                local pgpass_file=$(mktemp -t pgpass.XXXXXX)
                chmod 600 "$pgpass_file"
                echo "${DB_HOST}:${DB_PORT}:${DB_NAME}:${DB_USER}:${DB_PASSWORD}" > "$pgpass_file"
                
                # Use .pgpass for authentication instead of PGPASSWORD
                PGPASSFILE="$pgpass_file" pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$DB_NAME" > "$backup_path/database.sql" 2>/dev/null || \
                    warn "Database backup failed - continuing anyway"
                
                # Clean up
                rm -f "$pgpass_file"
            )
        else
            warn "Cannot find .env file, skipping database backup"
        fi
    fi
    
    # Backup PM2 configuration
    if sudo -u "$APP_USER" pm2 jlist >/dev/null 2>&1; then
        sudo -u "$APP_USER" pm2 save > /dev/null 2>&1 || warn "PM2 config backup failed"
    fi
    
    # Set proper permissions
    sudo chown -R "$USER:$USER" "$backup_path"
    
    log "Backup completed at $backup_path"
    
    # Keep only last 5 backups
    if [[ -d "$BACKUP_DIR" ]]; then
        local old_backups=$(sudo find "$BACKUP_DIR" -maxdepth 1 -type d -name "*_*" | sort | head -n -5)
        if [[ -n "$old_backups" ]]; then
            echo "$old_backups" | xargs sudo rm -rf
            log "Cleaned up old backups (keeping last 5)"
        fi
    fi
}

# Stop application
stop_application() {
    log "Stopping Prompt Machine application..."
    
    # Stop PM2 process
    if sudo -u "$APP_USER" pm2 list 2>/dev/null | grep -q "$SERVICE_NAME"; then
        sudo -u "$APP_USER" pm2 stop "$SERVICE_NAME" || warn "Failed to stop PM2 process"
        sudo -u "$APP_USER" pm2 delete "$SERVICE_NAME" || warn "Failed to delete PM2 process"
    fi
    
    # Additional cleanup - kill any remaining node processes
    sudo pkill -u "$APP_USER" -f "node.*prompt-machine" || true
    sleep 2
}

# Pull latest changes
pull_changes() {
    log "Pulling latest changes..."
    
    # Handle potential ecosystem.config.cjs conflicts
    if [[ -f "$APP_DIR/ecosystem.config.cjs" ]] && ! sudo -u "$APP_USER" bash -c "cd $APP_DIR && git ls-files --error-unmatch ecosystem.config.cjs" >/dev/null 2>&1; then
        warn "Moving local ecosystem.config.cjs to avoid conflicts..."
        sudo -u "$APP_USER" mv "$APP_DIR/ecosystem.config.cjs" "$APP_DIR/ecosystem.local.cjs"
    fi
    
    # All git operations as app user with error handling
    if ! sudo -u "$APP_USER" bash -c "
        set -e
        cd $APP_DIR
        
        # Create secure temp file for .env backup (prevents symlink attacks)
        SECURE_BACKUP=\"\"
        if [[ -f .env ]]; then
            SECURE_BACKUP=\$(mktemp -p ~ .env.upgrade.XXXXXXXXXX)
            chmod 600 \"\$SECURE_BACKUP\"
            cp .env \"\$SECURE_BACKUP\"
        fi
        
        # Check for uncommitted changes
        if ! git diff --quiet || ! git diff --cached --quiet; then
            echo 'Local changes detected, stashing them...'
            git stash push -m 'Auto-stash before upgrade $(date +%Y%m%d_%H%M%S)' -- ':!.env' ':!.gitignore' || {
                echo 'Failed to stash changes'
                exit 1
            }
        fi
        
        # Fetch and verify remote
        git fetch origin --tags --prune || {
            echo 'Failed to fetch from remote'
            exit 1
        }
        
        # Check if we're on a branch
        if ! git symbolic-ref HEAD >/dev/null 2>&1; then
            echo 'Not on a branch (detached HEAD), checking out main'
            git checkout main || exit 1
        fi
        
        # Pull with rebase to avoid merge commits
        git pull --rebase origin main || {
            echo 'Pull failed, attempting to abort rebase'
            git rebase --abort 2>/dev/null || true
            exit 1
        }
        
        # Restore .env from secure backup and cleanup
        if [[ -n \"\$SECURE_BACKUP\" ]] && [[ -f \"\$SECURE_BACKUP\" ]]; then
            mv \"\$SECURE_BACKUP\" .env
            echo '.env configuration preserved from backup'
        fi
        
        exit 0
    "; then
        error "Failed to pull latest changes"
        return 1
    fi
    
    log "Successfully pulled latest changes"
}

# Install dependencies
install_dependencies() {
    log "Installing/updating dependencies..."
    
    # Check if package.json or package-lock.json changed
    if sudo -u "$APP_USER" bash -c "cd $APP_DIR && git diff --name-only HEAD~1 HEAD 2>/dev/null" | grep -E "package.*\.json"; then
        log "Package files changed, running npm install..."
        sudo -u "$APP_USER" bash -c "cd $APP_DIR && npm install --production"
    else
        log "No package changes detected, skipping npm install"
    fi
}

# Run database migrations
run_migrations() {
    log "Running database migrations..."
    
    # Check if database schema changed
    if sudo -u "$APP_USER" bash -c "cd $APP_DIR && git diff --name-only HEAD~1 HEAD 2>/dev/null" | grep -E "database/schema\.sql"; then
        log "Database schema changes detected"
        
        # Securely load and apply database migrations
        if [[ -f "$APP_DIR/.env" ]]; then
            (
                set +x  # Disable command tracing
                # Read credentials securely
                while IFS='=' read -r key value; do
                    case "$key" in
                        DB_HOST) DB_HOST="$value" ;;
                        DB_NAME) DB_NAME="$value" ;;
                        DB_USER) DB_USER="$value" ;;
                        DB_PASSWORD) DB_PASSWORD="$value" ;;
                        DB_PORT) DB_PORT="$value" ;;
                    esac
                done < <(grep -E "^(DB_HOST|DB_NAME|DB_USER|DB_PASSWORD|DB_PORT)=" "$APP_DIR/.env")
                
                warn "Schema file changed. To apply migrations manually:"
                warn "  Create a .pgpass file and run: psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d $DB_NAME < $APP_DIR/database/schema.sql"
                warn "  For security reasons, password is not displayed"
            )
        else
            warn "Cannot find .env file to run migrations"
        fi
    else
        log "No database schema changes detected"
    fi
}

# Update frontend configuration
update_frontend_config() {
    log "Updating frontend configuration..."
    
    # Load API_URL from .env if exists
    if [[ -f "$APP_DIR/.env" ]]; then
        local api_url=$(grep "^API_URL=" "$APP_DIR/.env" | cut -d= -f2)
        
        if [[ -n "$api_url" ]]; then
            log "Updating frontend-config.js with API_URL: $api_url"
            
            # Create/update frontend-config.js
            cat > "$APP_DIR/frontend/frontend-config.js" << EOF
// Frontend Configuration File
// This file is generated by the upgrade script
// DO NOT EDIT MANUALLY - Your changes will be overwritten
// Generated: $(date)

// API Configuration
const API_URL = '${api_url}'; // Production API URL

// Smart API URL builder function
function getApiUrl(endpoint) {
    if (API_URL && (API_URL.startsWith('http://') || API_URL.startsWith('https://'))) {
        // Production: Direct API domain (no /api prefix)
        return \`\${API_URL}\${endpoint}\`;
    } else {
        // Development: Same domain with /api prefix
        return \`/api\${endpoint}\`;
    }
}

// Export for module environments
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { API_URL, getApiUrl };
}
EOF
            
            # Set proper permissions
            sudo chmod 644 "$APP_DIR/frontend/frontend-config.js"
            sudo chown "$APP_USER:$APP_USER" "$APP_DIR/frontend/frontend-config.js"
            
            log "Frontend configuration updated successfully"
        else
            warn "API_URL not found in .env, skipping frontend config update"
        fi
    else
        warn ".env file not found, skipping frontend config update"
    fi
}

# Update nginx configurations
update_nginx_configs() {
    log "Checking nginx configuration updates..."
    
    # Check if nginx templates changed (using original commit to catch all pulled changes)
    local commit_range="${1:-HEAD~1}..HEAD"
    if sudo -u "$APP_USER" bash -c "cd $APP_DIR && git diff --name-only $commit_range 2>/dev/null" | grep -E "scripts/nginx-templates/"; then
        log "Nginx template changes detected"
        
        # Update app.conf
        if [[ -f "$APP_DIR/scripts/nginx-templates/app.conf" ]]; then
            local app_domain=$(grep "server_name" /etc/nginx/sites-available/prompt-machine-app 2>/dev/null | grep -v "#" | awk '{print $2}' | sed 's/;//' | head -1)
            
            if [[ -n "$app_domain" ]]; then
                log "Updating nginx app configuration for $app_domain..."
                
                # Backup existing config
                sudo cp /etc/nginx/sites-available/prompt-machine-app /etc/nginx/sites-available/prompt-machine-app.bak
                
                # Update config with current values
                sudo sed "s/APP_DOMAIN/$app_domain/g; s|INSTALL_DIR|$APP_DIR|g" \
                    "$APP_DIR/scripts/nginx-templates/app.conf" > /tmp/prompt-machine-app.conf
                
                sudo mv /tmp/prompt-machine-app.conf /etc/nginx/sites-available/prompt-machine-app
                
                log "App nginx configuration updated"
            else
                warn "Could not determine app domain, skipping app nginx config update"
            fi
        fi
        
        # Update api.conf
        if [[ -f "$APP_DIR/scripts/nginx-templates/api.conf" ]]; then
            local api_domain=$(grep "server_name" /etc/nginx/sites-available/prompt-machine-api 2>/dev/null | grep -v "#" | awk '{print $2}' | sed 's/;//' | head -1)
            
            if [[ -n "$api_domain" ]]; then
                log "Updating nginx api configuration for $api_domain..."
                
                # Backup existing config
                sudo cp /etc/nginx/sites-available/prompt-machine-api /etc/nginx/sites-available/prompt-machine-api.bak
                
                # Update config with current values
                sudo sed "s/API_DOMAIN/$api_domain/g" \
                    "$APP_DIR/scripts/nginx-templates/api.conf" > /tmp/prompt-machine-api.conf
                
                sudo mv /tmp/prompt-machine-api.conf /etc/nginx/sites-available/prompt-machine-api
                
                log "API nginx configuration updated"
            else
                warn "Could not determine API domain, skipping API nginx config update"
            fi
        fi
        
        # Test nginx configuration
        log "Testing nginx configuration..."
        if sudo nginx -t 2>&1 | tee -a "$LOG_FILE"; then
            log "Nginx configuration test passed"
            
            # Reload nginx
            log "Reloading nginx..."
            sudo systemctl reload nginx
            log "Nginx reloaded successfully"
        else
            error "Nginx configuration test failed! Restoring backups..."
            
            # Restore backups
            [[ -f /etc/nginx/sites-available/prompt-machine-app.bak ]] && \
                sudo cp /etc/nginx/sites-available/prompt-machine-app.bak /etc/nginx/sites-available/prompt-machine-app
            [[ -f /etc/nginx/sites-available/prompt-machine-api.bak ]] && \
                sudo cp /etc/nginx/sites-available/prompt-machine-api.bak /etc/nginx/sites-available/prompt-machine-api
            
            warn "Nginx configurations restored from backup"
            return 1
        fi
    else
        log "No nginx configuration changes detected"
    fi
}

# Update PM2 configuration
update_pm2_config() {
    log "Updating PM2 configuration..."
    
    # Create ecosystem config if it doesn't exist
    if [[ ! -f "$APP_DIR/ecosystem.config.cjs" ]]; then
        log "Creating ecosystem.config.cjs..."
        sudo -u "$APP_USER" bash -c "cat > $APP_DIR/ecosystem.config.cjs << 'EOFPM2'
module.exports = {
  apps: [{
    name: 'prompt-machine-api',
    script: './api/src/index.js',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3001
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_file: './logs/pm2-combined.log',
    time: true,
    merge_logs: true
  }]
};
EOFPM2
"
    fi
    
    # Create logs directory
    sudo -u "$APP_USER" mkdir -p "$APP_DIR/logs"
    
    log "PM2 configuration ready"
}

# Start application
start_application() {
    log "Starting Prompt Machine application..."
    
    sudo -u "$APP_USER" bash -c "
        cd $APP_DIR
        
        # Start with PM2
        pm2 start ecosystem.config.cjs
        
        # Save PM2 configuration
        pm2 save
    "
    
    log "Application started successfully"
}

# Verify deployment with improved health checks
verify_deployment() {
    log "Verifying deployment..."
    
    # Wait for application to start with progress indicator
    local wait_time=15
    log "Waiting $wait_time seconds for application to stabilize..."
    for i in $(seq 1 $wait_time); do
        echo -n "."
        sleep 1
    done
    echo ""
    
    # Check if process is running
    if ! sudo -u "$APP_USER" pm2 list | grep -q "online.*$SERVICE_NAME"; then
        error "Application is not running!"
        sudo -u "$APP_USER" pm2 logs "$SERVICE_NAME" --lines 50 --nostream 2>/dev/null || true
        return 1
    fi
    log "PM2 process is online"
    
    # Check if port is listening (API runs on 3001)
    local port_check_retries=3
    local port_listening=false
    for i in $(seq 1 $port_check_retries); do
        if nc -z localhost 3001 2>/dev/null; then
            port_listening=true
            log "Application listening on port 3001"
            break
        else
            if [[ $i -lt $port_check_retries ]]; then
                log "Port check attempt $i/$port_check_retries failed, retrying..."
                sleep 5
            fi
        fi
    done
    
    if [[ "$port_listening" == false ]]; then
        warn "Application not listening on port 3001"
        warn "This might be normal if nginx is handling connections"
    fi
    
    # Test HTTP response with retries
    if command -v curl >/dev/null 2>&1; then
        local health_check_passed=false
        local max_retries=5
        
        for i in $(seq 1 $max_retries); do
            if curl -f -s --connect-timeout 5 --max-time 10 http://localhost:3001/api/health >/dev/null 2>&1; then
                log "Health check endpoint responding (attempt $i/$max_retries)"
                health_check_passed=true
                break
            else
                if [[ $i -lt $max_retries ]]; then
                    log "Health check attempt $i/$max_retries failed, retrying in 5 seconds..."
                    sleep 5
                fi
            fi
        done
        
        if [[ "$health_check_passed" == false ]]; then
            warn "Health check endpoint not responding after $max_retries attempts"
            warn "Application may need more time to initialize"
        fi
    fi
    
    # Check nginx status
    if systemctl is-active --quiet nginx; then
        log "Nginx is active and running"
    else
        warn "Nginx is not running - web interface may not be accessible"
    fi
    
    log "Deployment verification completed"
}

# Cleanup function
cleanup() {
    log "Performing cleanup..."
    
    # Remove old log files (keep last 7 days)
    find /var/log -name "prompt-machine-upgrade*.log" -mtime +7 -delete 2>/dev/null || true
    
    # Clean npm cache
    sudo -u "$APP_USER" npm cache clean --force 2>/dev/null || true
    
    log "Cleanup completed"
}

# Rollback function with improved error handling
rollback() {
    error "Upgrade failed! Starting rollback procedure..."
    
    # Find latest backup
    local latest_backup=""
    if [[ -d "$BACKUP_DIR" ]]; then
        latest_backup=$(find "$BACKUP_DIR" -maxdepth 1 -type d -name "*_*" 2>/dev/null | sort -r | head -1)
    fi
    
    if [[ -z "$latest_backup" ]]; then
        error "No backup found for rollback!"
        error "Manual intervention required"
        return 1
    fi
    
    warn "Rolling back to backup: $latest_backup"
    
    # Stop current application
    stop_application || warn "Failed to stop application cleanly"
    
    # Restore application files
    log "Restoring application files..."
    if [[ -d "$latest_backup/app" ]]; then
        # Create temporary directory for safe restoration
        local temp_restore="/tmp/prompt-machine-restore-$$"
        mkdir -p "$temp_restore"
        
        # Copy backup to temp location first
        if cp -a "$latest_backup/app/." "$temp_restore/"; then
            # Sync from temp to actual location
            sudo rsync -av --delete "$temp_restore/" "$APP_DIR/" 2>&1 | grep -v "^sending\|^sent\|^total" || true
            sudo chown -R "$APP_USER:$APP_USER" "$APP_DIR"
            rm -rf "$temp_restore"
            log "Application files restored"
        else
            error "Failed to restore application files"
            rm -rf "$temp_restore"
            return 1
        fi
    else
        error "Backup directory structure invalid"
        return 1
    fi
    
    # Restore database if backup exists
    if [[ -f "$latest_backup/database.sql" ]]; then
        warn "Restoring database from backup..."
        
        # Securely load credentials and restore
        if [[ -f "$APP_DIR/.env" ]]; then
            (
                set +x  # Disable command tracing
                # Read credentials without exposing them
                while IFS='=' read -r key value; do
                    case "$key" in
                        DB_HOST) DB_HOST="$value" ;;
                        DB_NAME) DB_NAME="$value" ;;
                        DB_USER) DB_USER="$value" ;;
                        DB_PASSWORD) DB_PASSWORD="$value" ;;
                        DB_PORT) DB_PORT="$value" ;;
                    esac
                done < <(grep -E "^(DB_HOST|DB_NAME|DB_USER|DB_PASSWORD|DB_PORT)=" "$APP_DIR/.env")
                
                # Create .pgpass for secure authentication
                local pgpass_file=$(mktemp -t pgpass.XXXXXX)
                chmod 600 "$pgpass_file"
                echo "${DB_HOST}:${DB_PORT}:${DB_NAME}:${DB_USER}:${DB_PASSWORD}" > "$pgpass_file"
                
                # Restore database
                PGPASSFILE="$pgpass_file" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" < "$latest_backup/database.sql" 2>/dev/null || \
                    error "Database rollback failed - manual intervention may be required"
                
                rm -f "$pgpass_file"
            )
        else
            warn "Cannot restore database - .env file not found"
        fi
    fi
    
    # Reinstall dependencies
    log "Reinstalling dependencies..."
    if ! sudo -u "$APP_USER" bash -c "cd $APP_DIR && npm install --production --loglevel=error"; then
        error "Failed to reinstall dependencies"
    fi
    
    # Start application
    if start_application; then
        log "Application restarted successfully"
    else
        error "Failed to restart application after rollback"
    fi
    
    warn "Rollback completed. Please verify application status manually."
    warn "Backup restored from: $latest_backup"
}

# Main upgrade function
main() {
    log "Starting Prompt Machine application upgrade..."
    log "Command: $0 $*"
    
    # Pre-flight checks
    check_privileges
    check_app_directory
    check_git_repo
    
    # Store original commit for rollback
    local original_commit=$(get_current_commit)
    log "Current version: $original_commit"
    
    # Check for updates
    check_for_updates
    
    # Create backup
    create_backup
    
    # Set trap for rollback on failure
    trap 'rollback' ERR
    
    # Perform upgrade
    stop_application
    pull_changes
    install_dependencies
    run_migrations
    update_frontend_config
    update_nginx_configs "$original_commit"
    update_pm2_config
    start_application
    verify_deployment
    cleanup
    
    # Clear trap
    trap - ERR
    
    log "✅ Prompt Machine application upgrade completed successfully!"
    log "Previous version: $original_commit"
    log "Current version:  $(get_current_commit)"
    
    # Show status
    info "Application status:"
    sudo -u "$APP_USER" pm2 list
    
    info ""
    info "To view logs: sudo -u $APP_USER pm2 logs $SERVICE_NAME"
    info "To monitor: sudo -u $APP_USER pm2 monit"
}

# Create log file with proper permissions
sudo mkdir -p "$(dirname "$LOG_FILE")"
sudo touch "$LOG_FILE"
sudo chmod 644 "$LOG_FILE"

# Log upgrade start
echo "========================================" >> "$LOG_FILE"
echo "Upgrade started at $(date)" >> "$LOG_FILE"
echo "Script version: $SCRIPT_VERSION" >> "$LOG_FILE"

# Run main function
main "$@"
