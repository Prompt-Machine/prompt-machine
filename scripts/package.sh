#!/bin/bash

# ================================================================
# Prompt Machine SAAS v3.0.0rc - Package Builder
# ================================================================
# This script packages the complete system into a deployable ZIP
# ================================================================

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuration
PROJECT_DIR="/home/claude/prompt-machine-v2"
OUTPUT_DIR="/mnt/user-data/outputs"
PACKAGE_NAME="prompt-machine-v3.0.0rc-complete"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo -e "${BLUE}================================================${NC}"
echo -e "${BLUE}Prompt Machine SAAS v3.0.0rc - Package Builder${NC}"
echo -e "${BLUE}================================================${NC}"
echo ""

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Check if project directory exists
if [ ! -d "$PROJECT_DIR" ]; then
    print_error "Project directory not found: $PROJECT_DIR"
    exit 1
fi

# Create output directory if it doesn't exist
mkdir -p "$OUTPUT_DIR"

# Change to project directory
cd "$PROJECT_DIR"

print_status "Starting package build process..."

# Create temporary package directory
TEMP_DIR="/tmp/${PACKAGE_NAME}_${TIMESTAMP}"
mkdir -p "$TEMP_DIR"

print_status "Copying project files..."

# Copy all project files
cp -r . "$TEMP_DIR/"

# Remove unnecessary files
print_status "Cleaning up unnecessary files..."
cd "$TEMP_DIR"
rm -rf node_modules 2>/dev/null || true
rm -rf .git 2>/dev/null || true
rm -rf logs/* 2>/dev/null || true
rm -rf uploads/* 2>/dev/null || true
rm -f .env 2>/dev/null || true
find . -name "*.log" -delete 2>/dev/null || true
find . -name ".DS_Store" -delete 2>/dev/null || true
find . -name "Thumbs.db" -delete 2>/dev/null || true

# Create necessary directories
print_status "Creating directory structure..."
mkdir -p logs
mkdir -p uploads/avatars
mkdir -p uploads/tools

# Create README for deployment
print_status "Creating deployment documentation..."
cat > README.md << 'EOF'
# Prompt Machine SAAS v3.0.0rc - Complete Package

## 🚀 Quick Installation

1. **Extract the package:**
   ```bash
   unzip prompt-machine-v3.0.0rc-complete.zip
   cd prompt-machine-v2
   ```

2. **Run the installer:**
   ```bash
   sudo bash scripts/install.sh
   ```

3. **Configure environment:**
   - Edit `.env` file with your settings
   - Add payment processor keys
   - Configure SMTP for emails
   - Add Anthropic API key

4. **Start the application:**
   ```bash
   pm2 start ecosystem.config.js
   ```

5. **Access the platform:**
   - Admin Panel: https://app.prompt-machine.ca/admin
   - User Dashboard: https://app.prompt-machine.ca
   - API: https://api.prompt-machine.ca

## 📋 Default Credentials

- **Admin Email:** admin@prompt-machine.com
- **Admin Password:** Uhr4ryPWey

⚠️ **IMPORTANT:** Change these immediately after first login!

## 📚 Documentation

- Installation Guide: `docs/INSTALLATION.md`
- Configuration: `docs/CONFIGURATION.md`
- API Documentation: `docs/API.md`
- Troubleshooting: `docs/TROUBLESHOOTING.md`

## 🔧 System Requirements

- Ubuntu 22.04 LTS
- Node.js 18+
- PostgreSQL 14+
- Nginx
- 2GB RAM minimum
- 20GB disk space

## 📧 Support

For issues or questions, contact: support@prompt-machine.ca

## 📄 License

Copyright 2025 Prompt Machine. All rights reserved.
EOF

# Create deployment checklist
cat > DEPLOYMENT_CHECKLIST.md << 'EOF'
# Deployment Checklist

## Pre-Deployment
- [ ] Server meets minimum requirements (Ubuntu 22.04, 2GB RAM)
- [ ] Domain DNS configured (A records for app, api, *.tool)
- [ ] PostgreSQL database accessible
- [ ] Ports 80, 443, 3001 available

## Installation
- [ ] Run install.sh script
- [ ] Configure .env file
- [ ] Add payment processor keys
- [ ] Configure email settings
- [ ] Add Anthropic API key

## Post-Installation
- [ ] Change admin password
- [ ] Configure SSL certificates
- [ ] Test user registration
- [ ] Test tool creation
- [ ] Test deployment to subdomain
- [ ] Test payment processing
- [ ] Set up backups
- [ ] Configure monitoring

## Security
- [ ] Enable firewall (UFW)
- [ ] Configure fail2ban
- [ ] Enable 2FA for admin accounts
- [ ] Review security settings
- [ ] Set up log rotation
- [ ] Configure rate limiting

## Testing
- [ ] Admin login works
- [ ] User registration works
- [ ] Email sending works
- [ ] Tool creation works
- [ ] Deployment works
- [ ] Payment processing works
- [ ] Analytics tracking works
EOF

# Create version file
echo "3.0.0rc" > VERSION

# Create package info
cat > package-info.json << EOF
{
  "name": "prompt-machine-saas",
  "version": "3.0.0rc",
  "build": "${TIMESTAMP}",
  "date": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "files": $(find . -type f | wc -l),
  "size": "$(du -sh . | cut -f1)"
}
EOF

print_success "Package preparation complete"

# Create ZIP archive
print_status "Creating ZIP archive..."
cd /tmp
zip -r "${PACKAGE_NAME}.zip" "${PACKAGE_NAME}_${TIMESTAMP}" -q

# Move to output directory
mv "${PACKAGE_NAME}.zip" "$OUTPUT_DIR/"

# Clean up temp directory
rm -rf "$TEMP_DIR"

# Calculate package size
PACKAGE_SIZE=$(du -h "$OUTPUT_DIR/${PACKAGE_NAME}.zip" | cut -f1)

# Create package summary
cat > "$OUTPUT_DIR/${PACKAGE_NAME}-summary.txt" << EOF
================================================
Prompt Machine SAAS v3.0.0rc - Package Summary
================================================

Package: ${PACKAGE_NAME}.zip
Size: ${PACKAGE_SIZE}
Created: $(date)
Location: $OUTPUT_DIR/${PACKAGE_NAME}.zip

Contents:
- Complete source code
- Database schema and seeds
- Installation scripts
- Configuration templates
- Documentation
- Frontend (HTML/CSS/JS)
- Backend API (Node.js/Express)
- Admin panel
- User dashboard
- Tool deployment system

Features Included:
✅ User authentication & authorization
✅ Admin dashboard with real statistics
✅ AI-powered tool creation
✅ Tool deployment to subdomains
✅ Three payment processors (Stripe, Square, PayPal)
✅ B2B client management
✅ Subscription management
✅ Analytics & reporting
✅ Support ticket system
✅ Email notifications
✅ Two-factor authentication
✅ Rate limiting & security

Ready for deployment!
================================================
EOF

print_success "Package created successfully!"
echo ""
echo -e "${GREEN}================================================${NC}"
echo -e "${GREEN}PACKAGE READY FOR DEPLOYMENT${NC}"
echo -e "${GREEN}================================================${NC}"
echo ""
echo "📦 Package: $OUTPUT_DIR/${PACKAGE_NAME}.zip"
echo "📊 Size: ${PACKAGE_SIZE}"
echo "📝 Summary: $OUTPUT_DIR/${PACKAGE_NAME}-summary.txt"
echo ""
echo "Next steps:"
echo "1. Download the package"
echo "2. Upload to your server"
echo "3. Extract and run install.sh"
echo "4. Configure and launch!"
echo ""
echo -e "${GREEN}================================================${NC}"
