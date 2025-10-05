# Prompt Machine SAAS v2.0.0 - Complete Package

## 🚀 Quick Installation

1. **Extract the package:**
   ```bash
   unzip prompt-machine-v2.0.0-complete.zip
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

Copyright 2024 Prompt Machine. All rights reserved.
