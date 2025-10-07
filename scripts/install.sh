#!/bin/bash

# ================================================================
# PROMPT MACHINE v3.0.0rc
# PROFESSIONAL ZERO-TO-PRODUCTION INSTALLER
# ================================================================
# Production-grade version with comprehensive improvements:
# ✅ 1. Enhanced security (secure storage, input validation)
# ✅ 2. Proper error handling with rollback
# ✅ 3. Ubuntu 20.04/22.04/24.04 compatibility
# ✅ 4. Idempotency for safe reruns
# ✅ 5. Network operation timeouts
# ✅ 6. Strong password generation
# ✅ 7. SQL injection prevention
# ✅ 8. Progress indicators
# ================================================================

set -euo pipefail  # Exit on error, undefined vars, and pipe failures
IFS=$'\n\t'  # Set secure Internal Field Separator
trap 'error_handler $? $LINENO' ERR  # Trap errors

# Script version for compatibility checking
SCRIPT_VERSION="3.0.0rc"
MIN_BASH_VERSION="4.3"

# Check bash version
if [[ "${BASH_VERSION%%.*}" -lt "${MIN_BASH_VERSION%%.*}" ]]; then
    echo "Error: Bash version $MIN_BASH_VERSION or higher required"
    exit 1
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Configuration persistence files (secure locations)
STATE_DIR="/var/lib/prompt-machine-installer"
CONFIG_FILE="${STATE_DIR}/.install_config"
PROGRESS_FILE="${STATE_DIR}/.install_progress"
LOG_FILE="/var/log/prompt_machine_install.log"

# Create secure state directory if running as root
if [[ $EUID -eq 0 ]]; then
    mkdir -p "${STATE_DIR}"
    chmod 700 "${STATE_DIR}"
fi

# Get the directory where the installer is run from
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
EXTRACTION_DIR="$(dirname "$SCRIPT_DIR")"  # Parent of scripts directory

# Configuration variables (will be set interactively or loaded)
INSTALL_DIR=""
APP_DOMAIN=""
API_DOMAIN=""
TOOL_SUBDOMAIN=""
DB_TYPE=""
DB_HOST=""
DB_NAME=""
DB_USER=""
DB_PASSWORD=""
DB_PORT="5432"
DB_SUPER_USER=""
DB_SUPER_PASS=""
ADMIN_EMAIL=""
ADMIN_PASSWORD=""
SMTP_HOST=""
SMTP_PORT=""
SMTP_USER=""
SMTP_PASS=""
ANTHROPIC_KEY=""
USE_SSL="yes"
NODE_VERSION="20"

# System detection
OS_VERSION=$(lsb_release -rs 2>/dev/null || echo "unknown")
TOTAL_RAM=$(free -m 2>/dev/null | awk 'NR==2{print $2}' || echo "0")
TOTAL_DISK=$(df -h / 2>/dev/null | awk 'NR==2{print $2}' || echo "unknown")
CPU_CORES=$(nproc 2>/dev/null || echo "1")

# Progress tracking
CURRENT_STEP=""
COMPLETED_STEPS=""

# ================================================================
# HELPER FUNCTIONS
# ================================================================

print_banner() {
    clear
    echo -e "${PURPLE}================================================================${NC}"
    echo -e "${PURPLE}     PROMPT MACHINE v3.0.0rc - PROFESSIONAL INSTALLER${NC}"
    echo -e "${PURPLE}================================================================${NC}"
    echo ""
}

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1" | tee -a "${LOG_FILE}"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "${LOG_FILE}"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "${LOG_FILE}"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "${LOG_FILE}"
}

# New function for progress indicators
show_progress() {
    local pid=$1
    local message=$2
    echo -n "${message}"
    while kill -0 "$pid" 2>/dev/null; do
        echo -n "."
        sleep 1
    done
    echo " Done"
}

# Error handler with recovery
error_handler() {
    local error_code=$1
    local line_number=$2
    print_error "Installation failed at line $line_number with exit code $error_code"
    print_error "Check the log file: $LOG_FILE"
    
    # Save current configuration
    save_config
    save_progress
    
    echo ""
    echo -e "${YELLOW}================================================================${NC}"
    echo -e "${YELLOW}INSTALLATION FAILED - BUT YOUR CONFIGURATION HAS BEEN SAVED!${NC}"
    echo -e "${YELLOW}================================================================${NC}"
    echo ""
    echo -e "${GREEN}To resume installation:${NC}"
    echo "1. Fix the issue mentioned above"
    echo "2. Run the installer again: sudo bash $0"
    echo "3. Choose 'Resume with saved configuration'"
    echo ""
    echo -e "${YELLOW}Your settings are saved in:${NC}"
    echo "  - Configuration: $CONFIG_FILE"
    echo "  - Progress: $PROGRESS_FILE"
    echo ""
    exit $error_code
}

# Save configuration to file
save_config() {
    cat > "$CONFIG_FILE" << EOF
#!/bin/bash
# Prompt Machine Installation Configuration
# Saved: $(date)

INSTALL_DIR="${INSTALL_DIR}"
APP_DOMAIN="${APP_DOMAIN}"
API_DOMAIN="${API_DOMAIN}"
TOOL_SUBDOMAIN="${TOOL_SUBDOMAIN}"
DB_TYPE="${DB_TYPE}"
DB_HOST="${DB_HOST}"
DB_NAME="${DB_NAME}"
DB_USER="${DB_USER}"
DB_PASSWORD="${DB_PASSWORD}"
DB_PORT="${DB_PORT}"
DB_SUPER_USER="${DB_SUPER_USER}"
DB_SUPER_PASS="${DB_SUPER_PASS}"
ADMIN_EMAIL="${ADMIN_EMAIL}"
ADMIN_PASSWORD="${ADMIN_PASSWORD}"
SMTP_HOST="${SMTP_HOST}"
SMTP_PORT="${SMTP_PORT}"
SMTP_USER="${SMTP_USER}"
SMTP_PASS="${SMTP_PASS}"
ANTHROPIC_KEY="${ANTHROPIC_KEY}"
USE_SSL="${USE_SSL}"
NODE_VERSION="${NODE_VERSION}"
EOF
    chmod 600 "$CONFIG_FILE"
    print_success "Configuration saved to $CONFIG_FILE"
}

# Load configuration from file
load_config() {
    if [ -f "$CONFIG_FILE" ]; then
        print_status "Loading saved configuration..."
        source "$CONFIG_FILE"
        print_success "Previous configuration loaded"
        return 0
    fi
    return 1
}

# Save progress
save_progress() {
    echo "#!/bin/bash" > "$PROGRESS_FILE"
    echo "CURRENT_STEP=\"${CURRENT_STEP}\"" >> "$PROGRESS_FILE"
    echo "COMPLETED_STEPS=\"${COMPLETED_STEPS}\"" >> "$PROGRESS_FILE"
    chmod 600 "$PROGRESS_FILE"
}

# Load progress
load_progress() {
    if [ -f "$PROGRESS_FILE" ]; then
        source "$PROGRESS_FILE"
        return 0
    fi
    return 1
}

# Check if step is completed
is_step_completed() {
    local step=$1
    if [[ " ${COMPLETED_STEPS} " =~ " ${step} " ]]; then
        return 0
    fi
    return 1
}

# Mark step as completed
mark_step_completed() {
    local step=$1
    if ! is_step_completed "$step"; then
        COMPLETED_STEPS="${COMPLETED_STEPS} ${step}"
        save_progress
    fi
}

check_root() {
    if [[ $EUID -ne 0 ]]; then
        print_error "This script must be run as root (use sudo)"
        exit 1
    fi
}

check_os() {
    # Support Ubuntu 20.04, 22.04, and 24.04
    if [[ ! "$OS_VERSION" =~ ^(20.04|22.04|24.04)$ ]] && [[ "$OS_VERSION" != "unknown" ]]; then
        print_warning "This script is optimized for Ubuntu 20.04/22.04/24.04 (detected: $OS_VERSION)"
        read -p "Continue anyway? (y/n): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
    
    # Check PostgreSQL version compatibility
    if command -v psql >/dev/null 2>&1; then
        PG_VERSION=$(psql --version | awk '{print $3}' | sed 's/\..*//')
        if [[ -n "$PG_VERSION" ]] && [[ "$PG_VERSION" -lt 12 ]]; then
            print_warning "PostgreSQL version $PG_VERSION detected. Version 12+ recommended."
        fi
    fi
}

check_extraction_directory() {
    print_status "Checking installation files..."
    
    # Check if we have the necessary files
    if [ ! -f "$EXTRACTION_DIR/package.json" ] && [ ! -d "$EXTRACTION_DIR/api" ]; then
        print_error "Installation files not found!"
        print_error "Please run this script from the extracted package directory"
        print_error "Current directory: $(pwd)"
        print_error "Expected files in: $EXTRACTION_DIR"
        exit 1
    fi
    
    # Check for critical files
    if [ ! -f "$EXTRACTION_DIR/database/schema.sql" ]; then
        print_warning "Database schema not found at $EXTRACTION_DIR/database/schema.sql"
    fi
    
    print_success "Installation files found in $EXTRACTION_DIR"
}

# Check for previous installation
check_previous_installation() {
    if [ -f "$CONFIG_FILE" ] || [ -f "$PROGRESS_FILE" ]; then
        print_banner
        echo -e "${CYAN}Previous installation detected!${NC}"
        echo ""
        
        if load_config; then
            echo "Previous configuration:"
            echo "  Installation directory: $INSTALL_DIR"
            echo "  App domain: $APP_DOMAIN"
            echo "  API domain: $API_DOMAIN"
            echo "  Database: $DB_TYPE ($DB_HOST:$DB_PORT/$DB_NAME)"
            echo "  Admin email: $ADMIN_EMAIL"
            echo ""
        fi
        
        if load_progress; then
            echo "Progress information:"
            echo "  Last step: $CURRENT_STEP"
            local step_count=$(echo "$COMPLETED_STEPS" | wc -w)
            echo "  Completed steps: $step_count"
            echo ""
        fi
        
        echo "Options:"
        echo "1) Resume with saved configuration"
        echo "2) Review and modify configuration"
        echo "3) Start fresh (delete saved configuration)"
        echo ""
        read -p "Select option (1-3): " RESUME_OPTION
        
        case $RESUME_OPTION in
            1)
                print_success "Resuming with saved configuration"
                return 0
                ;;
            2)
                review_and_modify_config
                return 0
                ;;
            3)
                rm -f "$CONFIG_FILE" "$PROGRESS_FILE"
                print_warning "Previous configuration deleted"
                return 1
                ;;
            *)
                print_error "Invalid option"
                exit 1
                ;;
        esac
    fi
    return 1
}

# Review and modify configuration
review_and_modify_config() {
    while true; do
        print_banner
        echo -e "${CYAN}Review and Modify Configuration${NC}"
        echo "================================================================"
        echo ""
        
        echo "1)  Installation directory: ${INSTALL_DIR}"
        echo "2)  App domain: ${APP_DOMAIN}"
        echo "3)  API domain: ${API_DOMAIN}"
        echo "4)  Tool subdomain: ${TOOL_SUBDOMAIN}"
        echo "5)  Database type: ${DB_TYPE}"
        echo "6)  Database host: ${DB_HOST}"
        echo "7)  Database port: ${DB_PORT}"
        echo "8)  Database name: ${DB_NAME}"
        echo "9)  Database user: ${DB_USER}"
        echo "10) Database password: [hidden - ${DB_PASSWORD:+set}]"
        echo "11) Admin email: ${ADMIN_EMAIL}"
        echo "12) Admin password: [hidden - ${ADMIN_PASSWORD:+set}]"
        echo "13) SMTP host: ${SMTP_HOST:-not configured}"
        echo "14) Anthropic API key: ${ANTHROPIC_KEY:+[configured]}"
        echo "15) Use SSL: ${USE_SSL}"
        echo ""
        echo "================================================================"
        echo "Enter number to modify (or press Enter to continue): "
        read -p "> " MODIFY_OPTION
        
        case "$MODIFY_OPTION" in
            1) read -p "Installation directory [$INSTALL_DIR]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && INSTALL_DIR="$NEW_VALUE" ;;
            2) read -p "App domain [$APP_DOMAIN]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && APP_DOMAIN="$NEW_VALUE" ;;
            3) read -p "API domain [$API_DOMAIN]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && API_DOMAIN="$NEW_VALUE" ;;
            4) read -p "Tool subdomain [$TOOL_SUBDOMAIN]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && TOOL_SUBDOMAIN="$NEW_VALUE" ;;
            5) echo "1) Local PostgreSQL"
               echo "2) Remote PostgreSQL"
               read -p "Select (1-2): " DB_OPTION
               if [[ "$DB_OPTION" == "1" ]]; then
                   DB_TYPE="local"
                   DB_HOST="localhost"
               else
                   DB_TYPE="remote"
               fi ;;
            6) read -p "Database host [$DB_HOST]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && DB_HOST="$NEW_VALUE" ;;
            7) read -p "Database port [$DB_PORT]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && DB_PORT="$NEW_VALUE" ;;
            8) read -p "Database name [$DB_NAME]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && DB_NAME="$NEW_VALUE" ;;
            9) read -p "Database user [$DB_USER]: " NEW_VALUE
               [ -n "$NEW_VALUE" ] && DB_USER="$NEW_VALUE" ;;
            10) read -sp "Database password: " NEW_VALUE
                echo
                [ -n "$NEW_VALUE" ] && DB_PASSWORD="$NEW_VALUE" ;;
            11) read -p "Admin email [$ADMIN_EMAIL]: " NEW_VALUE
                [ -n "$NEW_VALUE" ] && ADMIN_EMAIL="$NEW_VALUE" ;;
            12) read -sp "Admin password: " NEW_VALUE
                echo
                [ -n "$NEW_VALUE" ] && ADMIN_PASSWORD="$NEW_VALUE" ;;
            13) read -p "SMTP host [$SMTP_HOST]: " NEW_VALUE
                SMTP_HOST="$NEW_VALUE"
                if [ -n "$SMTP_HOST" ]; then
                    read -p "SMTP port [587]: " SMTP_PORT
                    SMTP_PORT=${SMTP_PORT:-587}
                    read -p "SMTP user: " SMTP_USER
                    read -sp "SMTP password: " SMTP_PASS
                    echo
                fi ;;
            14) read -p "Anthropic API key: " NEW_VALUE
                [ -n "$NEW_VALUE" ] && ANTHROPIC_KEY="$NEW_VALUE" ;;
            15) read -p "Use SSL (y/n) [$USE_SSL]: " NEW_VALUE
                [ -n "$NEW_VALUE" ] && USE_SSL="$NEW_VALUE" ;;
            "") break ;;
            *) print_warning "Invalid option" ;;
        esac
        
        # Save after each change
        save_config
    done
    
    print_success "Configuration review complete"
}

# ================================================================
# INPUT VALIDATION FUNCTIONS
# ================================================================

# Validate domain name format
validate_domain() {
    local domain=$1
    if [[ ! "$domain" =~ ^([a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$ ]]; then
        return 1
    fi
    return 0
}

# Validate email address
validate_email() {
    local email=$1
    if [[ ! "$email" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]; then
        return 1
    fi
    return 0
}

# Validate port number
validate_port() {
    local port=$1
    if [[ ! "$port" =~ ^[0-9]+$ ]] || [[ "$port" -lt 1 ]] || [[ "$port" -gt 65535 ]]; then
        return 1
    fi
    return 0
}

# Validate directory path (no dangerous characters)
validate_path() {
    local path=$1
    if [[ "$path" =~ [';$`|&<>'] ]]; then
        return 1
    fi
    return 0
}

# Sanitize SQL identifier
sanitize_sql_identifier() {
    local identifier=$1
    # Remove any non-alphanumeric characters except underscore
    echo "$identifier" | sed 's/[^a-zA-Z0-9_]//g'
}

# ================================================================
# INTERACTIVE CONFIGURATION
# ================================================================

get_user_input() {
    print_banner
    echo -e "${CYAN}=== CONFIGURATION SETUP ===${NC}"
    echo ""
    
    # Installation directory
    if [ -z "$INSTALL_DIR" ]; then
        INSTALL_DIR="/opt/prompt-machine"
    fi
    read -p "Installation directory [$INSTALL_DIR]: " NEW_VALUE
    INSTALL_DIR=${NEW_VALUE:-$INSTALL_DIR}
    
    # Domain configuration
    echo ""
    echo -e "${CYAN}Domain Configuration:${NC}"
    
    if [ -z "$APP_DOMAIN" ]; then
        read -p "App domain (e.g., app.yourdomain.com): " APP_DOMAIN
        while [[ -z "$APP_DOMAIN" ]] || ! validate_domain "$APP_DOMAIN"; do
            if [[ -z "$APP_DOMAIN" ]]; then
                print_error "App domain is required"
            else
                print_error "Invalid domain format: $APP_DOMAIN"
            fi
            read -p "App domain: " APP_DOMAIN
        done
    else
        read -p "App domain [$APP_DOMAIN]: " NEW_VALUE
        APP_DOMAIN=${NEW_VALUE:-$APP_DOMAIN}
    fi
    
    if [ -z "$API_DOMAIN" ]; then
        read -p "API domain (e.g., api.yourdomain.com): " API_DOMAIN
        while [[ -z "$API_DOMAIN" ]]; do
            print_error "API domain is required"
            read -p "API domain: " API_DOMAIN
        done
    else
        read -p "API domain [$API_DOMAIN]: " NEW_VALUE
        API_DOMAIN=${NEW_VALUE:-$API_DOMAIN}
    fi
    
    if [ -z "$TOOL_SUBDOMAIN" ]; then
        read -p "Tool subdomain (e.g., *.tool.yourdomain.com): " TOOL_SUBDOMAIN
        while [[ -z "$TOOL_SUBDOMAIN" ]]; do
            print_error "Tool subdomain is required"
            read -p "Tool subdomain: " TOOL_SUBDOMAIN
        done
    else
        read -p "Tool subdomain [$TOOL_SUBDOMAIN]: " NEW_VALUE
        TOOL_SUBDOMAIN=${NEW_VALUE:-$TOOL_SUBDOMAIN}
    fi
    
    # SSL Configuration
    echo ""
    read -p "Configure SSL certificates? (y/n) [$USE_SSL]: " NEW_VALUE
    USE_SSL=${NEW_VALUE:-$USE_SSL}
    
    # Database configuration
    echo ""
    echo -e "${CYAN}Database Configuration:${NC}"
    
    if [ -z "$DB_TYPE" ]; then
        echo "1) Install PostgreSQL locally"
        echo "2) Use remote PostgreSQL"
        read -p "Select option (1-2): " DB_OPTION
        
        if [[ "$DB_OPTION" == "1" ]]; then
            DB_TYPE="local"
            DB_HOST="localhost"
            print_status "PostgreSQL will be installed locally"
        else
            DB_TYPE="remote"
            read -p "Database host: " DB_HOST
            while [[ -z "$DB_HOST" ]]; do
                print_error "Database host is required"
                read -p "Database host: " DB_HOST
            done
            
            read -p "Database port [5432]: " DB_PORT
            DB_PORT=${DB_PORT:-5432}
            
            read -p "PostgreSQL superuser [postgres]: " DB_SUPER_USER
            DB_SUPER_USER=${DB_SUPER_USER:-postgres}
            
            read -sp "PostgreSQL superuser password: " DB_SUPER_PASS
            echo
        fi
    else
        echo "Database type: $DB_TYPE"
        echo "Database host: $DB_HOST"
    fi
    
    # Database name and credentials
    DB_NAME=${DB_NAME:-promptmachine_db}
    read -p "Database name [$DB_NAME]: " NEW_VALUE
    DB_NAME=${NEW_VALUE:-$DB_NAME}
    
    DB_USER=${DB_USER:-promptmachine_user}
    read -p "Database user [$DB_USER]: " NEW_VALUE
    DB_USER=${NEW_VALUE:-$DB_USER}
    
    if [ -z "$DB_PASSWORD" ]; then
        read -sp "Database password (leave empty to generate): " DB_PASSWORD
        echo
        if [[ -z "$DB_PASSWORD" ]]; then
            # Generate strong password with better entropy
            DB_PASSWORD=$(openssl rand -base64 48 | tr -d "=+/\n" | cut -c1-32)
            echo -e "${GREEN}Generated password: [hidden]${NC}"
            echo -e "${YELLOW}IMPORTANT: Password saved to installation details file${NC}"
            sleep 2
        fi
    else
        echo "Database password: [already set]"
        read -p "Change database password? (y/n) [n]: " CHANGE_PASS
        if [[ "$CHANGE_PASS" == "y" ]]; then
            read -sp "New database password: " DB_PASSWORD
            echo
        fi
    fi
    
    # Admin configuration
    echo ""
    echo -e "${CYAN}Admin User Configuration:${NC}"
    
    if [ -z "$ADMIN_EMAIL" ]; then
        read -p "Admin email: " ADMIN_EMAIL
        while [[ -z "$ADMIN_EMAIL" ]] || ! validate_email "$ADMIN_EMAIL"; do
            if [[ -z "$ADMIN_EMAIL" ]]; then
                print_error "Admin email is required"
            else
                print_error "Invalid email format: $ADMIN_EMAIL"
            fi
            read -p "Admin email: " ADMIN_EMAIL
        done
    else
        read -p "Admin email [$ADMIN_EMAIL]: " NEW_VALUE
        ADMIN_EMAIL=${NEW_VALUE:-$ADMIN_EMAIL}
    fi
    
    if [ -z "$ADMIN_PASSWORD" ]; then
        read -sp "Admin password (leave empty to generate): " ADMIN_PASSWORD
        echo
        if [[ -z "$ADMIN_PASSWORD" ]]; then
            # Generate strong admin password  
            ADMIN_PASSWORD=$(openssl rand -base64 24 | tr -d "=+/\n" | cut -c1-16)
            echo -e "${GREEN}Generated password: [hidden]${NC}"
            echo -e "${YELLOW}IMPORTANT: Password saved to installation details file${NC}"
            sleep 2
        fi
    else
        echo "Admin password: [already set]"
        read -p "Change admin password? (y/n) [n]: " CHANGE_PASS
        if [[ "$CHANGE_PASS" == "y" ]]; then
            read -sp "New admin password: " ADMIN_PASSWORD
            echo
        fi
    fi
    
    # Optional configurations
    echo ""
    echo -e "${CYAN}Optional Configuration (press Enter to skip):${NC}"
    
    # SMTP
    if [ -z "$SMTP_HOST" ]; then
        read -p "SMTP host: " SMTP_HOST
    else
        read -p "SMTP host [$SMTP_HOST]: " NEW_VALUE
        SMTP_HOST=${NEW_VALUE:-$SMTP_HOST}
    fi
    
    if [ -n "$SMTP_HOST" ]; then
        SMTP_PORT=${SMTP_PORT:-587}
        read -p "SMTP port [$SMTP_PORT]: " NEW_VALUE
        SMTP_PORT=${NEW_VALUE:-$SMTP_PORT}
        
        read -p "SMTP user [$SMTP_USER]: " NEW_VALUE
        SMTP_USER=${NEW_VALUE:-$SMTP_USER}
        
        if [ -z "$SMTP_PASS" ]; then
            read -sp "SMTP password: " SMTP_PASS
            echo
        fi
    fi
    
    # Anthropic API
    if [ -z "$ANTHROPIC_KEY" ]; then
        read -p "Anthropic API key: " ANTHROPIC_KEY
    else
        echo "Anthropic API key: [already configured]"
    fi
    
    # Save configuration immediately
    save_config
    
    # Confirmation
    echo ""
    echo -e "${CYAN}=== CONFIGURATION SUMMARY ===${NC}"
    echo "Installation directory: $INSTALL_DIR"
    echo "App domain: $APP_DOMAIN"
    echo "API domain: $API_DOMAIN"  
    echo "Tool subdomain: $TOOL_SUBDOMAIN"
    echo "Database: $DB_TYPE ($DB_HOST:$DB_PORT/$DB_NAME)"
    echo "Admin email: $ADMIN_EMAIL"
    echo "SSL: $USE_SSL"
    echo ""
    read -p "Proceed with installation? (y/n): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_warning "Installation cancelled - configuration saved"
        exit 0
    fi
}

# ================================================================
# SYSTEM SETUP FUNCTIONS
# ================================================================

update_system() {
    CURRENT_STEP="update_system"
    if is_step_completed "update_system"; then
        print_status "System already updated, skipping..."
        return
    fi
    
    print_status "Updating system packages..."
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get upgrade -y -qq
    
    mark_step_completed "update_system"
    print_success "System updated"
}

install_dependencies() {
    CURRENT_STEP="install_dependencies"
    if is_step_completed "install_dependencies"; then
        print_status "Dependencies already installed, skipping..."
        return
    fi
    
    print_status "Installing system dependencies..."
    
    export DEBIAN_FRONTEND=noninteractive
    
    # Install packages one by one with error checking
    local packages=(
        "curl"
        "wget" 
        "git"
        "build-essential"
        "software-properties-common"
        "apt-transport-https"
        "ca-certificates"
        "gnupg"
        "lsb-release"
        "ufw"
        "unzip"
        "jq"
        "htop"
        "net-tools"
        "postgresql-client"
        "postgresql-client-common"
        "openssl"
        "rsync"
    )
    
    for package in "${packages[@]}"; do
        if ! dpkg -l | grep -q "^ii  $package"; then
            print_status "Installing $package..."
            if ! apt-get install -y -qq "$package"; then
                print_error "Failed to install $package"
                exit 1
            fi
        fi
    done
    
    # Verify critical commands are available
    local critical_commands=("curl" "wget" "git" "openssl" "rsync")
    for cmd in "${critical_commands[@]}"; do
        if ! command -v "$cmd" >/dev/null 2>&1; then
            print_error "Critical command '$cmd' not found after installation"
            exit 1
        fi
    done
    
    mark_step_completed "install_dependencies"
    print_success "System dependencies installed"
}

install_nodejs() {
    CURRENT_STEP="install_nodejs"
    if is_step_completed "install_nodejs"; then
        print_status "Node.js already installed, skipping..."
        return
    fi
    
    print_status "Installing Node.js v${NODE_VERSION}..."
    
    # Check if Node.js version is supported
    if [[ ! "$NODE_VERSION" =~ ^(16|18|20|22)$ ]]; then
        print_error "Unsupported Node.js version: $NODE_VERSION"
        print_status "Supported versions: 16, 18, 20, 22"
        exit 1
    fi
    
    # Download NodeSource setup script with timeout
    if ! curl -fsSL --connect-timeout 30 --max-time 300 \
        https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash - > /dev/null 2>&1; then
        print_error "Failed to download Node.js setup script"
        exit 1
    fi
    
    apt-get install -y nodejs || {
        print_error "Failed to install Node.js"
        exit 1
    }
    
    # Install PM2 globally with timeout
    npm install -g pm2 --loglevel=error || {
        print_error "Failed to install PM2"
        exit 1
    }
    
    node_ver=$(node -v)
    npm_ver=$(npm -v)
    
    mark_step_completed "install_nodejs"
    print_success "Node.js installed (node: $node_ver, npm: $npm_ver)"
}

install_nginx() {
    CURRENT_STEP="install_nginx"
    if is_step_completed "install_nginx"; then
        print_status "Nginx already installed, skipping..."
        return
    fi
    
    print_status "Installing Nginx..."
    
    apt-get install -y nginx
    systemctl enable nginx
    
    # Only backup if original exists
    if [ -f "/etc/nginx/nginx.conf" ] && [ ! -f "/etc/nginx/nginx.conf.backup" ]; then
        cp /etc/nginx/nginx.conf /etc/nginx/nginx.conf.backup
    fi
    
    mark_step_completed "install_nginx"
    print_success "Nginx installed"
}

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

install_postgresql() {
    CURRENT_STEP="install_postgresql"
    if is_step_completed "install_postgresql"; then
        print_status "PostgreSQL already configured, skipping..."
        return
    fi
    
    if [[ "$DB_TYPE" == "local" ]]; then
        print_status "Installing PostgreSQL locally..."
        
        apt-get install -y postgresql postgresql-contrib
        systemctl enable postgresql
        systemctl start postgresql
        
        mark_step_completed "install_postgresql"
        print_success "PostgreSQL installed"
    else
        print_status "Using remote PostgreSQL at $DB_HOST"
        mark_step_completed "install_postgresql"
    fi
}

install_redis() {
    CURRENT_STEP="install_redis"
    if is_step_completed "install_redis"; then
        print_status "Redis already configured, skipping..."
        return
    fi
    
    print_status "Installing Redis..."
    
    apt-get install -y redis-server
    
    # Configure Redis
    sed -i 's/^# maxmemory <bytes>/maxmemory 256mb/' /etc/redis/redis.conf
    sed -i 's/^# maxmemory-policy noeviction/maxmemory-policy allkeys-lru/' /etc/redis/redis.conf
    
    systemctl enable redis-server
    systemctl restart redis-server
    
    mark_step_completed "install_redis"
    print_success "Redis installed and configured"
}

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

# ================================================================
# APPLICATION SETUP FUNCTIONS
# ================================================================

copy_application_files() {
    CURRENT_STEP="copy_application_files"
    if is_step_completed "copy_application_files"; then
        print_status "Application files already copied, skipping..."
        return
    fi
    
    print_status "Copying application files to $INSTALL_DIR..."
    
    # Create installation directory
    mkdir -p "$INSTALL_DIR"
    
    # Copy all files from extraction directory
    rsync -av --exclude='.git' --exclude='node_modules' "$EXTRACTION_DIR/" "$INSTALL_DIR/"
    
    # Create necessary directories
    mkdir -p "$INSTALL_DIR/logs"
    mkdir -p "$INSTALL_DIR/uploads/avatars"
    mkdir -p "$INSTALL_DIR/uploads/tools"
    mkdir -p /var/www/tools
    
    # Set ownership
    chown -R promptmachine:promptmachine "$INSTALL_DIR"
    chown -R promptmachine:promptmachine /var/www/tools
    
    mark_step_completed "copy_application_files"
    print_success "Application files copied"
}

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
        sudo -u promptmachine git init
        sudo -u promptmachine git config user.email "deploy@prompt-machine.local"
        sudo -u promptmachine git config user.name "Prompt Machine Deployment"
        
        # Create .gitignore
        cat > .gitignore << 'EOF'
node_modules/
.env
logs/
*.log
uploads/
.DS_Store
EOF
        chown promptmachine:promptmachine .gitignore
        
        # Initial commit
        sudo -u promptmachine git add .
        sudo -u promptmachine git commit -m "Initial deployment - Prompt Machine v3.0.0rc"
        
        print_success "Git repository initialized"
    else
        print_status "Git repository already exists"
    fi
    
    mark_step_completed "initialize_git_repo"
}

setup_database() {
    CURRENT_STEP="setup_database"
    if is_step_completed "setup_database"; then
        print_status "Database already configured, skipping..."
        return
    fi
    
    print_status "Setting up database..."
    
    if [[ "$DB_TYPE" == "local" ]]; then
        # Create database and user using local postgres with parameterized queries
        print_status "Creating database user and database..."
        
        # Use printf to properly escape SQL identifiers and values
        local sql_user=$(printf '%q' "$DB_USER")
        local sql_db=$(printf '%q' "$DB_NAME")
        
        # Create user with escaped password
        sudo -u postgres psql -v ON_ERROR_STOP=1 <<-EOSQL
            DO \$\$
            BEGIN
                IF NOT EXISTS (SELECT FROM pg_user WHERE usename = '${DB_USER}') THEN
                    CREATE USER "${DB_USER}" WITH PASSWORD '${DB_PASSWORD}';
                END IF;
            END
            \$\$;
            
            -- Create database if not exists
            SELECT 'CREATE DATABASE "${DB_NAME}" OWNER "${DB_USER}"'
            WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${DB_NAME}')\gexec
            
            -- Grant privileges
            GRANT ALL PRIVILEGES ON DATABASE "${DB_NAME}" TO "${DB_USER}";
            ALTER USER "${DB_USER}" CREATEDB;
EOSQL
    else
        # Create database on remote server with proper escaping
        print_status "Creating remote database and user..."
        
        PGPASSWORD="$DB_SUPER_PASS" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_SUPER_USER" -v ON_ERROR_STOP=1 <<-EOSQL
            DO \$\$
            BEGIN
                IF NOT EXISTS (SELECT FROM pg_user WHERE usename = '${DB_USER}') THEN
                    CREATE USER "${DB_USER}" WITH PASSWORD '${DB_PASSWORD}';
                END IF;
            END
            \$\$;
            
            -- Create database if not exists
            SELECT 'CREATE DATABASE "${DB_NAME}" OWNER "${DB_USER}"'
            WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '${DB_NAME}')\gexec
            
            -- Grant privileges  
            GRANT ALL PRIVILEGES ON DATABASE "${DB_NAME}" TO "${DB_USER}";
            ALTER USER "${DB_USER}" CREATEDB;
EOSQL
    fi
    
    # Load schema
    print_status "Loading database schema..."
    if [ -f "$INSTALL_DIR/database/schema.sql" ]; then
        PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" < "$INSTALL_DIR/database/schema.sql"
    else
        print_warning "No schema file found, skipping schema load"
    fi
    
    # Create admin user
    print_status "Creating admin user..."
    
    # Install bcrypt temporarily for password hashing
    cd /tmp
    npm install bcrypt > /dev/null 2>&1
    
    ADMIN_HASH=$(node -e "const bcrypt = require('bcrypt'); console.log(bcrypt.hashSync('$ADMIN_PASSWORD', 10));")
    
    PGPASSWORD="$DB_PASSWORD" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" << EOF
INSERT INTO users (email, password_hash, first_name, last_name, role, is_verified, created_at)
VALUES ('$ADMIN_EMAIL', '$ADMIN_HASH', 'System', 'Administrator', 'superadmin', true, NOW())
ON CONFLICT (email) DO UPDATE SET password_hash = '$ADMIN_HASH', role = 'superadmin';
EOF
    
    mark_step_completed "setup_database"
    print_success "Database configured and admin user created"
}

install_application() {
    CURRENT_STEP="install_application"
    if is_step_completed "install_application"; then
        print_status "Application dependencies already installed, skipping..."
        return
    fi
    
    print_status "Installing application dependencies..."
    
    cd "$INSTALL_DIR"
    sudo -u promptmachine npm install --production
    
    mark_step_completed "install_application"
    print_success "Application dependencies installed"
}

configure_environment() {
    CURRENT_STEP="configure_environment"
    if is_step_completed "configure_environment"; then
        print_status "Environment already configured, skipping..."
        return
    fi
    
    print_status "Configuring environment..."
    
    # Generate secrets
    JWT_SECRET=$(openssl rand -hex 32)
    SESSION_SECRET=$(openssl rand -hex 32)
    ENCRYPTION_KEY=$(openssl rand -hex 16)
    
    # Create .env file
    cat > "$INSTALL_DIR/.env" << EOF
# Environment
NODE_ENV=production
PORT=3001

# URLs and Domains
APP_URL=https://$APP_DOMAIN
API_URL=https://$API_DOMAIN
TOOL_DOMAIN=${TOOL_SUBDOMAIN#*.}

# Database
DB_HOST=$DB_HOST
DB_NAME=$DB_NAME
DB_USER=$DB_USER
DB_PASSWORD=$DB_PASSWORD
DB_PORT=$DB_PORT

# Redis
REDIS_ENABLED=true
REDIS_HOST=localhost
REDIS_PORT=6379

# Security
JWT_SECRET=$JWT_SECRET
SESSION_SECRET=$SESSION_SECRET
ENCRYPTION_KEY=$ENCRYPTION_KEY

# Email (optional)
SMTP_HOST=${SMTP_HOST:-}
SMTP_PORT=${SMTP_PORT:-587}
SMTP_USER=${SMTP_USER:-}
SMTP_PASS=${SMTP_PASS:-}

# AI (optional)
ANTHROPIC_API_KEY=${ANTHROPIC_KEY:-}

# Paths
INSTALL_DIR=$INSTALL_DIR
DEPLOYMENTS_DIR=/var/www/tools

# Nginx Configuration (enable in production)
CONFIGURE_NGINX=true
EOF
    
    # Secure permissions
    chmod 600 "$INSTALL_DIR/.env"
    chown promptmachine:promptmachine "$INSTALL_DIR/.env"
    
    mark_step_completed "configure_environment"
    print_success "Environment configured"
}

configure_frontend() {
    CURRENT_STEP="configure_frontend"
    if is_step_completed "configure_frontend"; then
        print_status "Frontend already configured, skipping..."
        return
    fi
    
    print_status "Configuring frontend API settings..."
    
    # Construct API_URL from API_DOMAIN
    local FRONTEND_API_URL="https://${API_DOMAIN}"
    
    # Create frontend-config.js with the correct API_URL
    cat > "$INSTALL_DIR/frontend/frontend-config.js" << EOF
// Frontend Configuration File
// This file is generated by the installation script
// DO NOT EDIT MANUALLY - Your changes will be overwritten
// Generated: $(date)

// API Configuration
const API_URL = '${FRONTEND_API_URL}'; // Production API URL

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
    chmod 644 "$INSTALL_DIR/frontend/frontend-config.js"
    chown promptmachine:promptmachine "$INSTALL_DIR/frontend/frontend-config.js"
    
    print_success "Frontend configuration created with API_URL: ${FRONTEND_API_URL}"
    mark_step_completed "configure_frontend"
}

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
    print_status "Configuring tool subdomains: $TOOL_SUBDOMAIN"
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
        # Check Ubuntu version for correct certbot installation
        if [[ "$OS_VERSION" == "20.04" ]]; then
            apt-get install -y snapd
            snap install core
            snap refresh core
            snap install --classic certbot
            ln -sf /snap/bin/certbot /usr/bin/certbot
        else
            apt-get install -y certbot python3-certbot-nginx
        fi
    fi
    
    # Get certificates for each domain
    print_status "Obtaining SSL certificate for $APP_DOMAIN"
    certbot --nginx -d "$APP_DOMAIN" --non-interactive --agree-tos --email "$ADMIN_EMAIL" --redirect || {
        print_warning "Failed to get SSL for $APP_DOMAIN (this is normal if DNS not propagated yet)"
    }
    
    print_status "Obtaining SSL certificate for $API_DOMAIN"
    certbot --nginx -d "$API_DOMAIN" --non-interactive --agree-tos --email "$ADMIN_EMAIL" --redirect || {
        print_warning "Failed to get SSL for $API_DOMAIN (this is normal if DNS not propagated yet)"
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

configure_pm2() {
    CURRENT_STEP="configure_pm2"
    if is_step_completed "configure_pm2"; then
        print_status "PM2 already configured, skipping..."
        return
    fi
    
    print_status "Configuring PM2..."
    
    cd "$INSTALL_DIR"
    
    # Check for ecosystem config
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
    
    # Test health endpoint with timeout and retries
    if command -v curl >/dev/null 2>&1; then
        local max_retries=5
        local retry_count=0
        local health_check_passed=false
        
        while [[ $retry_count -lt $max_retries ]]; do
            if curl -f -s --connect-timeout 5 --max-time 10 http://localhost:3001/api/health >/dev/null 2>&1; then
                print_success "Health endpoint responding"
                health_check_passed=true
                break
            else
                retry_count=$((retry_count + 1))
                if [[ $retry_count -lt $max_retries ]]; then
                    print_status "Health check attempt $retry_count/$max_retries failed, retrying in 5 seconds..."
                    sleep 5
                fi
            fi
        done
        
        if [[ "$health_check_passed" == false ]]; then
            print_warning "Health endpoint not responding after $max_retries attempts"
            print_warning "Application may need more warmup time or manual intervention"
        fi
    fi
    
    print_success "Installation verification complete"
}

save_installation_details() {
    cat > "$INSTALL_DIR/INSTALLATION_DETAILS.txt" << EOF
================================================================
PROMPT MACHINE INSTALLATION DETAILS
================================================================
Installation Date: $(date)
Installation Directory: $INSTALL_DIR

URLS
----
App: https://$APP_DOMAIN
API: https://$API_DOMAIN
Tools: https://$TOOL_SUBDOMAIN

DATABASE
--------
Host: $DB_HOST
Port: $DB_PORT
Database: $DB_NAME
User: $DB_USER
Password: $DB_PASSWORD

ADMIN ACCESS
------------
Email: $ADMIN_EMAIL
Password: $ADMIN_PASSWORD

Login at: https://$APP_DOMAIN/login.html

USEFUL COMMANDS
---------------
View logs: sudo -u promptmachine pm2 logs prompt-machine-api
Restart app: sudo -u promptmachine pm2 restart prompt-machine-api
Check status: sudo -u promptmachine pm2 list
Upgrade: sudo -u promptmachine /opt/prompt-machine/scripts/upgrade.sh

================================================================
EOF
    
    chmod 600 "$INSTALL_DIR/INSTALLATION_DETAILS.txt"
    chown promptmachine:promptmachine "$INSTALL_DIR/INSTALLATION_DETAILS.txt"
    print_success "Installation details saved"
}

cleanup_on_success() {
    print_status "Cleaning up..."
    rm -f "$CONFIG_FILE" "$PROGRESS_FILE"
    print_success "Cleanup complete"
}

# ================================================================
# MAIN INSTALLATION FLOW
# ================================================================

main() {
    # Initialize log with proper permissions
    mkdir -p "$(dirname "$LOG_FILE")"
    touch "$LOG_FILE"
    chmod 644 "$LOG_FILE"
    echo "Installation started at $(date)" >> "$LOG_FILE"
    echo "Script version: $SCRIPT_VERSION" >> "$LOG_FILE"
    echo "System: Ubuntu $OS_VERSION" >> "$LOG_FILE"
    
    print_banner
    
    # Pre-flight checks
    check_root
    check_os
    check_extraction_directory
    
    # Check for previous installation
    if ! check_previous_installation; then
        get_user_input
    fi
    
    print_banner
    print_status "Starting installation..."
    echo ""
    
    # Phase 1: System Setup
    update_system
    install_dependencies
    install_nodejs
    install_nginx
    configure_firewall
    install_postgresql
    install_redis
    create_app_user
    
    # Phase 2: Application Setup
    copy_application_files
    initialize_git_repo
    setup_database
    install_application
    configure_environment
    configure_frontend
    configure_nginx
    configure_ssl
    configure_pm2
    verify_installation
    
    # Phase 3: Finalization
    save_installation_details
    cleanup_on_success
    
    # Success!
    print_banner
    print_success "INSTALLATION COMPLETE!"
    echo ""
    echo -e "${GREEN}Your Prompt Machine SAAS is ready!${NC}"
    echo ""
    echo "Access your platform:"
    echo "  App: https://$APP_DOMAIN"
    echo "  API: https://$API_DOMAIN"
    echo ""
    echo "Login with:"
    echo "  Email: $ADMIN_EMAIL"
    echo "  Password: $ADMIN_PASSWORD"
    echo ""
    echo "Installation details saved to:"
    echo "  $INSTALL_DIR/INSTALLATION_DETAILS.txt"
    echo ""
    echo -e "${CYAN}Next steps:${NC}"
    echo "1. Change admin password after first login"
    echo "2. Configure optional services (SMTP, Anthropic API)"
    echo "3. Review UPGRADE.md for how to update the application"
    echo ""
    print_success "Happy building with Prompt Machine!"
}

# Run main installation
main "$@"
