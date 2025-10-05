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
