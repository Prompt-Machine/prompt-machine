# Prompt Machine v3.5.0rc - Production Deployment Guide

## 🚀 Quick Start

Your system is ready for deployment! The database at `mtlsql.llnet-inc.ca` is fully configured with:
- ✅ All 33 tables with correct schema (including bio column)
- ✅ 3 subscription plans (Free, Pro, Enterprise)
- ✅ Superadmin account configured
- ✅ 16 AI expert options pre-loaded

## 📦 What's Included

1. **deploy-ubuntu.sh** - Complete bare metal Ubuntu installation script
2. **Database** - Fully configured at mtlsql.llnet-inc.ca
3. **Application** - Complete codebase ready for deployment

## 🔧 Deployment Steps

### 1. Prepare Your Server
- Fresh Ubuntu 22.04 or 24.04 LTS
- Minimum 2GB RAM, 20GB disk
- Root or sudo access
- Domain pointing to server IP

### 2. Transfer Files to Server
```bash
# From your local machine
scp -r * root@your-server-ip:/root/prompt-machine/
```

### 3. Configure Script
Edit the configuration section in `deploy-ubuntu.sh`:
```bash
DOMAIN="your-domain.com"
ADMIN_EMAIL="your-email@domain.com"
```

### 4. Run Deployment
```bash
cd /root/prompt-machine
chmod +x deploy-ubuntu.sh
sudo ./deploy-ubuntu.sh
```

### 5. Enter Database Password
When prompted, enter your database password for mtlsql.llnet-inc.ca

## 🔑 Important Credentials

### Database Connection
- **Host:** mtlsql.llnet-inc.ca
- **Port:** 5432
- **Database:** promptmachine_dbbeta
- **User:** postgres
- **Password:** UHr4ryPWey94oE1q7K

**Note:** The deployment script is configured to use the `postgres` superuser for maximum compatibility.

### Admin Account
- **Email:** admin@prompt-machine.com
- **Password:** UHr4ryPWey@ (CHANGE THIS IMMEDIATELY!)
- **Role:** Superadmin

## 📊 Database Status

| Component | Status | Count |
|-----------|--------|-------|
| Users | ✅ Ready | 1 (superadmin) |
| Tables | ✅ Complete | 33 |
| Subscription Plans | ✅ Configured | 3 (Free, Pro, Enterprise) |
| AI Expert Options | ✅ Loaded | 16 |
| Bio Column | ✅ Added | Yes |

## 🛠️ Post-Deployment Tasks

### 1. Immediate Security Actions
```bash
# Change admin password via UI or database
# Update .env with API keys
nano /opt/prompt-machine/.env
```

### 2. Add API Keys
Add these to your `.env` file:
- `ANTHROPIC_API_KEY`
- `OPENAI_API_KEY` (optional)
- Email configuration

### 3. SSL Certificate Setup
The deployment script uses a **two-phase approach** for SSL:

**Phase 1:** HTTP-only Nginx configuration (initial setup)
- Allows certbot to verify domain ownership
- No SSL errors during initial deployment

**Phase 2:** SSL certificates and HTTPS configuration
- Certbot generates certificates for main domain
- Nginx updated to use HTTPS with proper certificates
- Wildcard subdomains require manual DNS challenge

**Important:** Ensure your domain AND wildcard (*.tool.your-domain.com) point to the server before SSL setup.

For wildcard SSL (manual step after deployment):
```bash
certbot certonly --manual --preferred-challenges dns -d '*.tool.your-domain.com'
# Follow prompts to add DNS TXT record
```

### 4. Test Everything
- Login: https://your-domain.com/login.html
- Profile updates
- Avatar uploads
- Tool creation
- Deployment to subdomains

## 🔍 Monitoring Commands

```bash
# View application status
sudo -u promptmachine pm2 status

# View logs
sudo -u promptmachine pm2 logs

# Restart application
sudo -u promptmachine pm2 restart all

# Check Nginx
systemctl status nginx

# Database backup (runs daily automatically)
/etc/cron.daily/prompt-machine-backup
```

## 📁 Directory Structure

```
/opt/prompt-machine/
├── api/              # Backend API
├── frontend/         # Frontend files
├── database/         # Schema files
├── uploads/          # User uploads
│   └── avatars/      # Profile pictures
├── deployed-tools/   # Deployed AI tools
├── logs/             # Application logs
└── backups/          # Database backups
```

## 🚨 Troubleshooting

### Profile Updates Fail
- ✅ Already fixed - bio column added
- ✅ Avatar directory created
- ✅ Validation allows empty optional fields

### Account Type Shows "Free"
- ✅ Already fixed - Superadmin shows correct badge
- Regular users need subscriptions assigned

### Database Connection Issues
- Verify credentials in .env
- Check firewall allows outbound 5432
- Test: `psql -h mtlsql.llnet-inc.ca -U promptmachine -d prompt_machine`

### PM2 Not Starting
```bash
# Check logs
sudo -u promptmachine pm2 logs --lines 100

# Restart
sudo -u promptmachine pm2 restart all
```

## 💡 Working Features

✅ User authentication & profiles
✅ Password changes
✅ Avatar uploads (directory created)
✅ Superadmin role display
✅ AI tool creation with Anthropic
✅ Tool deployment to subdomains
✅ Admin dashboard
✅ User management
✅ Settings persistence

## 📞 Support Notes

The deployment script handles:
- System updates
- Node.js installation
- PM2 process management
- Nginx configuration
- SSL certificates
- Firewall setup
- Automatic backups
- Security hardening

Your database at mtlsql.llnet-inc.ca is production-ready with all schema updates applied.

---

**Ready for Opus 4.1!** Your system is fully prepared for continued development. Good luck with the deployment! 🚀