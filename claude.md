# Claude AI Assistant Guide for Prompt Machine v3.5.0rc

## 🎯 Project Overview

**Prompt Machine** is an enterprise-grade AI SaaS platform for creating, deploying, and monetizing custom AI tools. It features a complete ecosystem with AI-powered tool generation, multi-tier user management, subscription billing, and dynamic subdomain deployment.

### Core Value Proposition
- **For Individuals**: Create and monetize AI tools without coding
- **For Enterprises**: Deploy custom AI solutions with complete white-label support
- **For Developers**: API-first architecture for programmatic tool creation

## 🏗️ System Architecture

### Technology Stack
```
Frontend:    Static HTML/CSS/JavaScript + Tailwind CSS
Backend:     Node.js + Express.js
Database:    PostgreSQL (Remote: mtlsql.llnet-inc.ca)
AI Engine:   Anthropic Claude API
Auth:        JWT + bcrypt
Deployment:  Ubuntu + Nginx + PM2
SSL:         Let's Encrypt (Certbot)
```

### Directory Structure
```
prompt-machine/
├── api/
│   └── src/
│       ├── config/         # Database, auth configuration
│       ├── controllers/    # Business logic controllers
│       ├── middleware/     # Auth, CORS, rate limiting
│       ├── models/         # Database models
│       ├── routes/         # API endpoints
│       ├── services/       # AI, email, payment services
│       └── utils/          # Helper functions
├── frontend/
│   ├── admin/             # Admin dashboard pages
│   ├── user/              # User dashboard pages
│   ├── assets/            # Images, CSS, JS
│   ├── components/        # Reusable components
│   └── landing/           # Public landing pages
├── database/
│   ├── schema.sql         # Database structure
│   └── seed.sql           # Initial data
├── uploads/               # User uploads directory
│   └── avatars/          # Profile pictures
└── deploy-ubuntu.sh       # Production deployment script
```

## 🔑 Critical Credentials & Configuration

### Production Database
```javascript
// NEVER CHANGE - Production credentials
DB_HOST: "mtlsql.llnet-inc.ca"
DB_PORT: 5432
DB_NAME: "promptmachine_dbbeta"
DB_USER: "postgres"  // Use superuser due to permission issues
DB_PASSWORD: "UHr4ryPWey94oE1q7K"
```

### Admin Access
```
Email: admin@prompt-machine.com
Password: UHr4ryPWey@
Role: superadmin (100% unrestricted access)
```

### Domain Configuration
```
Main:     prompt-machine.com
App:      app.prompt-machine.com
API:      api.prompt-machine.com
Tools:    *.tool.prompt-machine.com (dynamic subdomains)
```

### Environment Variables Required
```bash
# Database (auto-configured in deployment)
DATABASE_URL
DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD

# Authentication
JWT_SECRET  # Auto-generated during deployment

# AI Service
ANTHROPIC_API_KEY  # Required for AI tool execution

# Email (optional)
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS

# Payment Processing (optional)
STRIPE_SECRET_KEY
SQUARE_ACCESS_TOKEN
PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET
```

## 👥 User Hierarchy System

### 5-Tier Permission Structure
1. **Superadmin** - Platform owner, bypasses ALL restrictions
2. **Enterprise Clients** - B2B customers with custom domains (future)
3. **Paid Users** - Individual subscribers (Pro plan)
4. **Free Users** - Registered users with limited features
5. **Anonymous Public** - Can use published tools without login

### Permission Rules
```javascript
// Superadmin bypass in auth middleware
if (user.role === 'superadmin') {
    return next(); // Skip ALL permission checks
}

// Role-based routing
Admins:    /admin/* pages only
Users:     /user/* pages based on subscription
Public:    Can use deployed tools at *.tool.prompt-machine.com
```

## 🚀 Key Features & Implementation

### 1. Prompt Engineer v2 - Universal Generator
**AI that optimizes itself** - Revolutionary multi-layered prompt architecture

#### Components:
- **UniversalGeneratorService**: AI analysis with self-optimization
- **CalculationEngineService**: Complex calculations (weighted, probability, scoring)
- **FieldPermissionService**: Granular monetization control
- **6 Database Tables**: Templates, permissions, analytics, optimization

#### User Workflow:
1. Describe tool need → AI analyzes REAL requirements
2. Customize fields → Visual editor with validation
3. Deploy → Automatic subdomain generation

### 2. Modular Monetization System
**Three-state granular pricing model**

```
Hierarchy: Modules → Sub-Modules → Features

States:
- Included: Base package feature
- Upgradable: Available for additional fee
- Unavailable: Not accessible in tier
```

### 3. Navigation Architecture (Hub & Spoke)
**No sidebars** - Clean, modern, mobile-friendly

```
Dashboard (Hub) → Module Cards → Detail Pages → Features
                ↑ Breadcrumb navigation always shows path
```

## 💻 Development Guidelines

### Code Standards
```javascript
// Always check existing patterns first
// Example: Before adding a library, check package.json
// Mimic existing code style and conventions

// Security is paramount
- Never log secrets or API keys
- Always validate input
- Use parameterized queries
- Implement rate limiting
```

### Database Operations
```sql
-- CRITICAL: Never change ID column types
-- If serial, keep serial. If varchar UUID, keep varchar
-- This prevents migration disasters

-- Safe schema changes:
-- 1. Update Drizzle schema to match existing
-- 2. Run: npm run db:push
-- 3. If data loss warning: npm run db:push --force
```

### Frontend Patterns
```html
<!-- All pages follow this structure -->
<!DOCTYPE html>
<html lang="en">
<head>
    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>
    <!-- Purple gradient theme -->
</head>
<body class="bg-gradient-to-br from-purple-50 to-indigo-100">
    <!-- Header component loads here -->
    <div id="header-container"></div>
    
    <!-- Main content -->
    <main>
        <!-- Breadcrumb component loads here -->
        <!-- Page content -->
    </main>
    
    <!-- Components -->
    <script src="/components/header.js"></script>
    <script src="/components/breadcrumb.js"></script>
</body>
</html>
```

### API Patterns
```javascript
// Standard controller pattern
async function controllerName(req, res) {
    try {
        // Input validation
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }
        
        // Business logic
        const result = await service.method();
        
        // Success response
        res.json({ success: true, data: result });
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ 
            success: false, 
            error: 'Internal server error' 
        });
    }
}
```

## 🚢 Deployment Instructions

### Prerequisites
```bash
# Ubuntu 20.04+ server
# Root access
# Domain DNS configured (see DNS-SETUP.md)
```

### Deployment Process
```bash
# 1. Transfer files to server
scp -r ./* root@YOUR_SERVER_IP:/root/prompt-machine/

# 2. SSH to server
ssh root@YOUR_SERVER_IP

# 3. Navigate to directory
cd /root/prompt-machine

# 4. Run deployment
chmod +x deploy-ubuntu.sh
sudo ./deploy-ubuntu.sh

# 5. Follow prompts for SSL setup
# 6. Manual wildcard SSL (after main deployment)
certbot certonly --manual --preferred-challenges dns \
    -d '*.tool.prompt-machine.com'
```

### Post-Deployment
```bash
# Check services
pm2 status
pm2 logs

# Monitor Nginx
tail -f /var/log/nginx/error.log
tail -f /var/log/nginx/prompt-machine-error.log

# Database connectivity
psql -h mtlsql.llnet-inc.ca -U postgres -d promptmachine_dbbeta
```

## 🔧 Common Tasks

### Adding New Features
1. Create database schema in `database/schema.sql`
2. Add API routes in `api/src/routes/`
3. Create controller in `api/src/controllers/`
4. Build frontend pages in `frontend/user/` or `frontend/admin/`
5. Update navigation in module cards

### Updating User Permissions
```javascript
// In api/src/middleware/auth.js
if (user.role === 'superadmin') {
    return next(); // Bypass all checks
}

// Add custom permission logic
if (requiredPermission) {
    // Check user subscription/features
}
```

### Managing AI Experts
```sql
-- View current AI experts
SELECT * FROM ai_expert_options;

-- Add new expert (via admin panel or SQL)
INSERT INTO ai_expert_options (name, type, description, category)
VALUES ('Expert Name', 'basic|advanced', 'Description', 'Category');
```

## ⚠️ Critical Warnings

### Never Do These:
1. **DON'T** change ID column types (serial ↔ varchar)
2. **DON'T** manually write SQL migrations
3. **DON'T** expose API keys in frontend code
4. **DON'T** modify production database without backups
5. **DON'T** use www subdomain (not configured)

### Always Do These:
1. **DO** validate all user input
2. **DO** use environment variables for secrets
3. **DO** test locally before deploying
4. **DO** maintain backward compatibility
5. **DO** follow existing code patterns

## 🐛 Troubleshooting

### SSL Certificate Issues
```bash
# Check DNS propagation
dig prompt-machine.com +short
dig api.prompt-machine.com +short
dig app.prompt-machine.com +short

# Regenerate certificates
certbot --nginx -d prompt-machine.com \
    -d api.prompt-machine.com \
    -d app.prompt-machine.com
```

### Database Connection Failed
```bash
# Test connection
psql -h mtlsql.llnet-inc.ca -U postgres -d promptmachine_dbbeta

# Check credentials in .env
cat /root/prompt-machine/.env | grep DB_

# Use postgres superuser if promptmachine_userbeta fails
```

### Frontend Not Loading
```bash
# Check PM2 status
pm2 status
pm2 restart prompt-machine-frontend

# Check logs
pm2 logs prompt-machine-frontend

# Verify Nginx
nginx -t
systemctl reload nginx
```

### API Errors
```bash
# Check backend logs
pm2 logs prompt-machine-api

# Test API directly
curl http://localhost:3001/api/health

# Check CORS settings
# Ensure frontend URL is in allowed origins
```

## 📊 Database Schema Overview

### Core Tables (33 total)
```sql
-- User Management
users                 -- User accounts and authentication
user_subscriptions   -- Active subscriptions
user_settings        -- Preferences and configuration

-- AI Tools
ai_tools             -- Created tools
ai_tool_fields       -- Dynamic form fields
ai_tool_deployments  -- Subdomain deployments
ai_expert_options    -- Available AI experts

-- Prompt Engineer v2
prompt_templates     -- Reusable templates
prompt_permissions   -- Field-level access control
prompt_analytics    -- Usage tracking
prompt_calculations -- Complex calculation rules
prompt_optimizations -- AI self-improvement data
prompt_field_mappings -- Template field relationships

-- Monetization
modules              -- Platform features
packages            -- Subscription tiers
package_modules     -- Module availability per package
module_features     -- Granular feature control
user_purchased_modules -- Add-on purchases

-- Business
b2b_clients         -- Enterprise customers
invoices            -- Billing records
payments            -- Transaction history
payment_methods     -- Stored payment options

-- Analytics & Support
analytics_events    -- User behavior tracking
support_tickets    -- Customer support
email_logs         -- Email history
audit_logs         -- Security audit trail

-- System
system_settings    -- Global configuration
api_keys          -- External service keys
cron_jobs         -- Scheduled tasks
webhooks          -- Event notifications
waitlist          -- Beta signups
```

## 🎨 UI/UX Standards

### Design System
- **Primary Colors**: Purple gradient (purple-600 to indigo-600)
- **Typography**: System fonts with Tailwind classes
- **Spacing**: Consistent padding/margins (p-4, m-6, etc.)
- **Components**: Reusable via `/components/*.js`
- **Animations**: Subtle transitions on hover/click
- **Responsive**: Mobile-first design approach

### Component Guidelines
```javascript
// Module cards show status
const statusColors = {
    active: 'bg-green-100 text-green-800',
    beta: 'bg-yellow-100 text-yellow-800',
    coming_soon: 'bg-gray-100 text-gray-800',
    locked: 'bg-red-100 text-red-800'
};

// Consistent button styles
const buttonClasses = {
    primary: 'bg-purple-600 hover:bg-purple-700 text-white',
    secondary: 'bg-gray-200 hover:bg-gray-300 text-gray-800',
    danger: 'bg-red-600 hover:bg-red-700 text-white'
};
```

## 📝 Version History

### v3.5.0rc (Current - October 2025)
- Prompt Engineer v2 with AI self-optimization
- 5-tier user hierarchy system
- Hub & Spoke navigation architecture
- Complete SSL and deployment automation
- 33 database tables with full schema

### Previous Versions
- v3.0.0: Initial modular architecture
- v2.5.0: Added B2B multi-tenancy
- v2.0.0: Marketplace and monetization
- v1.5.0: Basic AI tool creation
- v1.0.0: MVP launch

## 🤝 Contributing Guidelines

### For AI Assistants
1. **Read this entire document first**
2. **Check existing code patterns**
3. **Maintain consistency with current architecture**
4. **Test thoroughly before marking complete**
5. **Update this documentation when making significant changes**

### Code Review Checklist
- [ ] Follows existing patterns
- [ ] Includes error handling
- [ ] Has input validation
- [ ] Maintains security best practices
- [ ] Updates relevant documentation
- [ ] Tested on local environment
- [ ] Compatible with production setup

## 📞 Support & Resources

### Documentation Files
- `README.md` - User-facing documentation
- `DEPLOYMENT.md` - Deployment guide
- `DNS-SETUP.md` - DNS configuration
- `claude.md` - This AI assistant guide
- `replit.md` - Project context and memory

### External Resources
- [Anthropic API Docs](https://docs.anthropic.com)
- [Express.js Guide](https://expressjs.com/en/guide/routing.html)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [PM2 Process Manager](https://pm2.keymetrics.io/docs/)
- [Nginx Configuration](https://nginx.org/en/docs/)

## 🔮 Future Roadmap

### Planned Features
1. **OAuth Integration** - Google, GitHub, Microsoft login
2. **AI Model Expansion** - OpenAI, Google, Llama support
3. **Team Collaboration** - Shared workspaces and permissions
4. **Advanced Analytics** - Real-time dashboards with WebSocket
5. **Mobile Apps** - iOS/Android companion apps
6. **Webhook System** - Event-driven integrations
7. **Plugin Architecture** - Third-party extensions
8. **Multi-language Support** - i18n implementation

### Technical Debt
- Migrate to TypeScript for type safety
- Implement comprehensive test suite
- Add Redis caching layer
- Optimize database queries with indexes
- Implement GraphQL API option
- Add containerization support (when infrastructure allows)

---

**Last Updated**: October 2025
**Maintained By**: AI Development Team
**Critical Contact**: admin@prompt-machine.com