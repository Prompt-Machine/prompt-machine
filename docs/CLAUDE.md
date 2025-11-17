# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## ⛔ CRITICAL: NO ADMIN/USER DIRECTORIES - PERMISSION-BASED ONLY

**THIS IS NON-NEGOTIABLE AND MUST BE FOLLOWED BY ALL AGENTS AND CODE**

### 🚫 NEVER DO THIS (Old System - DEPRECATED):
- ❌ **NEVER create `/admin/` or `/user/` directories**
- ❌ **NEVER use paths like `/admin/dashboard.html` or `/user/tools.html`**
- ❌ **NEVER check `if (role === 'admin')` for routing decisions**
- ❌ **NEVER create separate versions of pages for admin vs user**
- ❌ **NEVER hardcode role-based URL paths**

### ✅ ALWAYS DO THIS (v4.0.0 Permission System):
- ✅ **Use single unified pages for all users** (e.g., `/dashboard.html`, `/settings.html`)
- ✅ **Check permissions, NOT roles**: `requirePermission('view:tools')` NOT `if (role === 'admin')`
- ✅ **Dynamic UI rendering**: Show/hide elements based on permissions
- ✅ **Module-based routing**: `/pe2/`, `/instavibe/`, `/ai-prompt-engineer/`
- ✅ **Database-driven access**: All permissions stored in database, not in code

### Why This Matters:
The old admin/user directory system is **permanently deprecated**. The v4.0.0 RBAC system with 23 granular permissions provides:
- Better security (granular control)
- Easier maintenance (single codebase)
- Multi-tenancy support (client-scoped permissions)
- Scalability (dynamic permission assignment)
- **This is critical for all future versions**

**If you find yourself creating or referencing `/admin/` or `/user/` paths, STOP IMMEDIATELY and use the permission-based approach instead.**

---

## Server Environment & Directory Structure

**Production Installation Directory**: `/opt/prompt-machine`
- This is the live application installation (current directory)
- User: `root` or `promptmachine`
- All production commands should be run from this directory

**Staging/Development Directory**: `~/prompt-machine` (when logged in as root via `sudo -i`)
- This is the staging local repository
- Used for testing changes before deploying to production
- Located at `/root/prompt-machine`

**Important**: Always verify which directory you're in before running commands:
```bash
pwd  # Check current directory
# /opt/prompt-machine = production
# /root/prompt-machine = staging
```

## Project Overview

**Prompt Machine** is an enterprise-grade AI SaaS platform (v4.0.0) for creating, deploying, and monetizing custom AI tools without coding. It features AI-powered tool generation, comprehensive RBAC (Role-Based Access Control) with granular permissions, multi-tier user management, subscription billing, and dynamic subdomain deployment.

### What's New in v4.0.0
- **Comprehensive RBAC System**: Granular permission-based access control replacing hardcoded role checks
- **23 Core Permissions**: Resources mapped to actions (view:tools, create:tools, manage:users, etc.)
- **Dynamic Routing**: Permission-based routing eliminates hardcoded /admin/ and /user/ paths
- **Audit Trail**: Complete logging of all permission checks and access attempts
- **Multi-tenant Ready**: Client-scoped permissions for true multi-tenancy
- **Performance Optimized**: Permission caching with 5-minute TTL reduces database queries

### Core Value Proposition
- **For Individuals**: Create and monetize AI tools without coding
- **For Enterprises**: Deploy custom AI solutions with white-label support
- **For Developers**: API-first architecture for programmatic tool creation

**Stack:**
- Backend: Node.js + Express (api/src/)
- Frontend: Vanilla HTML/CSS/JS + Tailwind CSS (frontend/)
- Database: PostgreSQL with comprehensive schema
- AI: Anthropic Claude (via @anthropic-ai/sdk)
- Caching: Redis (optional)
- Process Manager: PM2 (ecosystem.config.js)
- SSL: Let's Encrypt (Certbot)

## ⚠️ CRITICAL: CSRF Protection Requirement

**EVERY frontend page that performs mutations (POST, PUT, DELETE) MUST include the CSRF helper script.**

### Quick Checklist for New Pages:
Before creating any new frontend page, verify:
- [ ] Does page have forms? → Include CSRF helper
- [ ] Does page have buttons that modify data? → Include CSRF helper
- [ ] Does page call POST/PUT/DELETE APIs? → Include CSRF helper
- [ ] Is it a tool builder/manager/editor? → Include CSRF helper
- [ ] Is it purely read-only/display? → CSRF helper optional

### Rule:
```html
<!-- REQUIRED for pages with forms, buttons that modify data, or API mutations -->
<script src="/js/csrf-helper.js"></script>
```

### When to Include:
✅ **ALWAYS include** if page has:
- Forms that submit data
- Buttons that create/update/delete resources
- Any fetch() calls with POST, PUT, DELETE, or PATCH methods
- Tool builders, managers, editors, settings pages
- Deployment pages, admin panels, user dashboards with actions

❌ **Optional** for:
- Pure display/read-only pages
- Landing pages with no mutations
- Documentation pages

### How It Works:
The CSRF helper (`/frontend/js/csrf-helper.js`):
1. Automatically wraps the global `fetch()` function
2. Detects POST/PUT/DELETE/PATCH requests to `/api/` endpoints
3. Fetches CSRF token from `/api/auth/csrf-token` or cookie
4. Adds `x-csrf-token` header to all protected requests
5. Ensures credentials are included

### Common Mistake:
**DO NOT** forget to include this script when creating new pages. Without it:
- All mutations will fail with "CSRF token missing" error
- Enable/disable, deploy, edit, delete operations won't work
- Users will see errors despite correct implementation

### Verification:
Check browser console for: `"CSRF protection enabled globally"`

## Development Commands

### Starting the Application
```bash
# Development (with auto-reload)
npm run dev

# Production
npm start

# Production with PM2
pm2 start ecosystem.config.js

# Check PM2 status
pm2 status
pm2 logs
```

### Database Setup
```bash
# CRITICAL: ALL database configuration MUST come from /opt/prompt-machine/.env
# NEVER use hardcoded database names or connection strings
# Load environment variables first
source .env  # Or: export $(cat .env | grep -v '^#' | xargs)

# Run schema and seed data (PostgreSQL must be configured in .env)
psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f database/schema.sql
psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f database/seed.sql

# Test connection (always use variables from .env)
psql -h $DB_HOST -U $DB_USER -d $DB_NAME
```

### Testing
```bash
npm test
```

## Architecture

### Directory Structure
```
prompt-machine/
├── api/
│   └── src/
│       ├── config/         # Database, Redis configuration
│       ├── middleware/     # Auth, CORS, CSRF, rate limiting, file upload
│       ├── routes/         # API endpoints (33+ route files)
│       ├── services/       # AI, email, payment, deployment services
│       ├── utils/          # Logger (Winston) and helpers
│       └── index.js        # Express app entry point
├── frontend/
│   ├── admin/             # Admin dashboard pages
│   ├── user/              # User dashboard and tool builder
│   ├── components/        # Reusable JS components (header, breadcrumb)
│   ├── marketplace/       # Tool marketplace
│   ├── public/            # Static assets
│   └── frontend-config.js # API URL configuration
├── database/
│   ├── schema.sql         # Full database schema (33 tables)
│   ├── seed.sql           # Initial data
│   └── migration-v2.sql   # Upgrade migrations
├── uploads/               # User-uploaded files
│   └── avatars/          # Profile pictures
├── logs/                  # PM2 application logs
├── backups/              # Database backup directory
└── ecosystem.config.js    # PM2 configuration
```

### Backend Structure (api/src/)

**Entry Point:** `index.js` - Configures Express with security middleware (helmet, CORS, CSRF, rate limiting), sets up routes, and initializes database/Redis connections. Server listens on localhost:3001 (proxied by Nginx in production).

**Key Directories:**
- `config/` - Database (PostgreSQL) and Redis connection configuration
- `middleware/` - auth.js (JWT authentication), validation.js, csrf.js, errorHandler.js, fileUpload.js
- `routes/` - RESTful API routes organized by domain (auth, tools, deployments, billing, etc.)
  - 20+ route files including webhooks for Stripe, Square, PayPal
  - `prompt-engineer-v2.js` - Advanced AI tool generation endpoints
- `services/` - Core business logic:
  - `aiService.js` - Claude API integration for tool generation, prompt optimization, field suggestions
  - `universalGenerator.js` - Prompt Engineer v2 universal tool generation engine
  - `calculationEngine.js` - Assessment tool scoring and calculations
  - `fieldPermission.js` - Premium field access control and monetization
  - `deploymentService.js` - Tool deployment to subdomains
  - `emailService.js` - Nodemailer integration
- `utils/` - Logger (Winston) and shared utilities

**Critical Services:**

1. **aiService.js** - Handles all Claude API interactions:
   - `generateToolFromAI()` - Creates complete tool configurations from descriptions
   - `executeTool()` - Runs tools with user inputs against Claude
   - `optimizePrompt()` - Improves existing prompts
   - `suggestFields()` - AI-generated field suggestions
   - Uses DEFAULT_MODEL (claude-3-opus-20240229) and tracks token usage/costs
   - Logs to `ai_generation_logs` table with cost estimation

2. **universalGenerator.js** (Prompt Engineer v2) - Advanced tool creation with self-optimization:
   - `analyzeToolRequest()` - AI analysis of user requirements
   - `determineOptimalStrategy()` - Selects best approach for tool type
   - `constructToolArchitecture()` - Builds complete tool structure
   - `generateMultiLayeredPrompts()` - Creates system/synthesis prompts
   - `validateAndOptimize()` - Quality checks and improvements
   - Stores optimization metrics in `ai_optimization_metrics` table

3. **calculationEngine.js** - Assessment/scoring tools:
   - `calculate()` - Runs weighted scoring algorithms
   - `generateRules()` - Creates calculation configurations
   - Supports weighted, percentage, and custom calculation types
   - Stores rules in `calculation_rules` table

### Database Architecture (database/schema.sql)

**Core Tables (37 total, including 4 new RBAC tables in v4.0.0):**

**User Management:**
- `users` - Authentication, roles (user/admin/superadmin), 2FA, email verification
- `clients` - B2B organizations with custom branding
- `client_team_members` - Team access and permissions

**RBAC Permission System (NEW in v4.0.0):**
- `permissions` - All available permissions (23 core permissions: view:tools, create:tools, etc.)
- `role_permissions` - Default permissions for each role (superadmin, admin, user)
- `user_permissions` - User-specific permission overrides with expiration
- `permission_audit_log` - Complete audit trail of permission checks and access attempts

**AI Tools:**
- `projects` - AI tools with prompts, settings, metadata, versioning
- `project_fields` - Form inputs (text, textarea, select, etc.) with validation
- `project_choices` - Options for select/checkbox fields
- `project_expertise` - Many-to-many relationship with AI expertise types
- `ai_expertise` - Categories of AI expertise (replaceable, user-defined)

**Deployments:**
- `deployments` - Live tool deployments with subdomains/custom domains, SSL certificates

**Monetization System (Three-level hierarchy):**
- `subscription_plans` - Traditional subscription tiers with Stripe/Square/PayPal IDs
- `modules` - Platform features (Prompt Engineer, Marketplace, Analytics)
- `module_features` - Individual monetizable capabilities (boolean, numeric, list types)
- `monetization_packages` - Bundled module/feature access
- `package_modules` - Which modules are in each package
- `package_features` - Feature limits per package (JSONB values: included/upgradable/unavailable)
- `client_package_subscriptions` - Client access tracking with trial periods

**Premium Field System:**
- Fields have `is_premium` flag in metadata
- Field access controlled via `fieldPermission.js` service
- Generates upgrade prompts for monetization

**Payment Processing (Multi-processor):**
- `payment_processor_customers` - Customer IDs per processor (Stripe/Square/PayPal)
- `payment_methods` - Stored payment options
- `invoices` - Billing records
- `payment_logs` - Transaction history
- Webhook routes in `routes/webhooks/` for each processor

**Analytics:**
- `analytics_events` - Event tracking with metadata
- `analytics_sessions` - Session duration and behavior
- `tool_analytics_v2` - Prompt Engineer v2 specific metrics with upgrade tracking

**Support & System:**
- `support_tickets`, `ticket_messages` - Customer support system
- `notifications` - User notifications
- `audit_logs` - Security audit trail
- `system_settings` - Global configuration (key-value with types)
- `email_templates` - Reusable email templates
- `api_keys` - API access for future integrations

### Frontend Structure (frontend/)

Static frontend with component-based architecture:
- `index.html` - Main dashboard with module cards (Hub & Spoke navigation)
- `login.html`, `register.html`, `forgot-password.html`, `reset-password.html` - Authentication
- `user/` - User dashboard and tool builder
- `admin/` - Admin panel
- `marketplace/` - Tool marketplace
- `components/` - Reusable components:
  - `header.js` - Dynamic header with user info
  - `breadcrumb.js` - Navigation breadcrumbs
- `frontend-config.js` - API URL configuration (proxies to localhost:3001 in dev)

**Design System:**
- Purple gradient theme (purple-600 to indigo-600)
- Tailwind CSS via CDN
- Mobile-first responsive design
- No sidebars - Hub & Spoke navigation pattern
- Module cards show status (active/beta/coming_soon/locked)

### Route Organization

Routes follow RESTful conventions:

**Public Routes (No authentication):**
- `POST /api/tools/execute` - Execute deployed tools
- `GET /api/public/tools/:slug` - Get public tool info
- `POST /api/auth/login|register` - Authentication
- `POST /api/auth/forgot-password` - Password reset
- `/api/webhooks/*` - Payment processor webhooks (signature validated)

**Authenticated Routes:** (require `authenticate` middleware)
- `/api/tools/*` - CRUD operations on AI tools
- `/api/deployments/*` - Deploy tools to subdomains
- `/api/billing/*` - Payment processing
- `/api/subscriptions/*` - Subscription management
- `/api/users/*` - User profile management
- `/api/prompt-engineer/v2/*` - Advanced tool generation
- `/api/analytics/*` - Usage analytics
- `/api/support/*` - Support tickets

**Admin Routes:** (require `authorize('admin', 'superadmin')`)
- `/api/settings/*` - System configuration
- `/api/packages/*` - Package management (admin endpoints)

**Prompt Engineer v2 Endpoints:**
- `POST /analyze` - AI analysis of tool requirements
- `POST /generate` - Complete tool generation with architecture
- `POST /calculate` - Run assessment tool calculations
- `GET /field-permissions` - Check field access
- `POST /field-permissions/check` - Verify specific field access
- `GET /projects/:id` - Get project with access control
- `PUT /projects/:id/optimize` - AI-powered optimization
- `GET /templates` - List available tool templates
- `GET /analytics` - System analytics (admin only)
- `GET /analytics/:projectId` - Project-specific analytics

## Important Patterns

### RBAC Permission System (v4.0.0)

**IMPORTANT**: Prompt Machine now uses a comprehensive RBAC (Role-Based Access Control) system with granular permissions.

**Core Architecture**:
```javascript
// 23 Core Permissions (resource:action format):
// Tools: view:tools, create:tools, edit:tools, delete:tools, deploy:tools
// Users: view:users, create:users, edit:users, delete:users, manage:permissions
// Analytics: view:analytics, export:analytics
// Settings: view:settings, edit:settings
// Billing: view:billing, manage:billing, view:subscriptions, manage:subscriptions
// Marketplace: view:marketplace, publish:marketplace
// Support: view:support, create:support, manage:support

// Permission Hierarchy:
1. permissions - All available permissions in the system
2. role_permissions - Default permissions for each role (superadmin, admin, user)
3. user_permissions - User-specific overrides (grant or revoke)
4. permission_audit_log - Complete audit trail of all access attempts

// Superadmin bypass (unchanged for backward compatibility)
if (req.user.role === 'superadmin') {
    return next(); // Has ALL permissions automatically
}
```

**Permission Checking**:
```javascript
// Middleware usage examples:
const { requirePermission, requireAnyPermission, requireAllPermissions } = require('./middleware/permissions');

// Single permission
app.get('/api/tools', requirePermission('view:tools'), handler);

// Any of multiple permissions (OR logic)
app.post('/api/tools/:id', requireAnyPermission(['edit:tools', 'manage:tools']), handler);

// All permissions required (AND logic)
app.post('/api/deploy', requireAllPermissions(['deploy:tools', 'manage:billing']), handler);

// In-route permission check
const canEdit = await checkPermission(req.user.id, 'edit:tools', clientId);
```

**Dynamic Routing**:
- **No more hardcoded /admin/ or /user/ paths!**
- All routes are now permission-based at `/dashboard/*`
- Navigation dynamically renders based on user permissions
- UI components use PermissionGate for conditional rendering

**Multi-Tenancy**:
- Permissions can be client-scoped via `client_id`
- Supports hierarchical permission inheritance
- User-specific overrides with expiration dates
- Complete data isolation per client organization

**Performance**:
- 5-minute permission cache (in-memory + Redis)
- Database function `user_has_permission(user_id, permission_name, client_id)`
- Batch permission resolution via `get_user_permissions(user_id, client_id)`

### Authentication Flow

JWT tokens in Authorization header or cookies. Middleware attaches `req.user` with id, email, role, subscription data.

Rate limiting:
- All `/api/` routes: 100 requests/15min
- Auth routes: 5 attempts/15min in production, 100 in dev
- Custom IP extraction with spoofing prevention via `getClientIp()`

Trust proxy configuration:
- Production: trusts 1 hop (nginx reverse proxy)
- Replit environment (detected via REPL_ID): trusts 1 hop
- Local development: doesn't trust proxy headers (prevents spoofing)

### Database Connection Configuration

**CRITICAL: Database connection information comes from ONE SOURCE ONLY: `/opt/prompt-machine/.env`**

The database configuration parameters are:
- `DB_HOST` - Database server hostname
- `DB_NAME` - Database name (e.g., `promptmachine_dbbeta`)
- `DB_USER` - Database username
- `DB_PASSWORD` - Database password
- `DB_PORT` - Database port (default 5432)
- `DB_SSL` - Enable SSL connection (true/false)

**Rules for Database Connections:**
1. **ALWAYS** read database configuration from `.env` file
2. **NEVER** use hardcoded database names anywhere in code
3. **NEVER** create fallback database names (like `|| 'promptmachine'`)
4. **ALWAYS** throw an error if `DB_NAME` is not set in environment
5. **NEVER** connect to databases not specified in `.env`
6. When running manual SQL commands, **ALWAYS** source variables from `.env` first

**Example: Correct way to run manual database commands:**
```bash
# Load environment variables
cd /opt/prompt-machine
source .env  # Or: export $(cat .env | grep -v '^#' | xargs)

# Now use the variables
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -c "SELECT COUNT(*) FROM users;"
```

**Example: WRONG way (never do this):**
```bash
# WRONG - hardcoded database name
psql -h localhost -U postgres -d promptmachine

# WRONG - using wrong database name
psql -h mtlsql.llnet-inc.ca -U postgres -d prompt_machine
```

### Database Queries

Use `query()` from config/database.js for automatic connection handling and logging. Use `transaction()` for multi-step operations. The `db` object provides common operations like `findUserByEmail()`, `createProject()`, `getDashboardStats()`, etc.

**CRITICAL Database Rules:**
- **ALWAYS** use database configuration from `.env` file ONLY
- NEVER change ID column types (serial ↔ varchar UUID)
- Always use parameterized queries to prevent SQL injection
- Use transactions for operations that modify multiple tables
- Back up database before schema changes
- NEVER hardcode database names in any code or configuration

```javascript
// Standard query pattern
const result = await query(
    'SELECT * FROM users WHERE email = $1',
    [email.toLowerCase()]
);

// Transaction pattern
await transaction(async (client) => {
    await client.query('INSERT INTO projects...');
    await client.query('INSERT INTO project_fields...');
    // Automatically commits or rolls back
});
```

### AI Service Integration

All Claude API calls go through aiService.js. Results are logged to `ai_generation_logs` or `analytics_events` with token usage and cost tracking. System prompts are defined in SYSTEM_PROMPTS constant.

```javascript
// Cost calculation (Claude 3 Opus pricing)
const inputCostPer1k = 0.015;  // $15 per 1M tokens
const outputCostPer1k = 0.075; // $75 per 1M tokens
```

### Error Handling

Global error handler in middleware/errorHandler.js catches all errors. Always return structured JSON: `{ success: true/false, error: 'Type', message: 'User message' }`. Use logger.error() for server-side logging.

```javascript
// Standard controller pattern
async function controllerName(req, res) {
    try {
        // Input validation
        if (!requiredField) {
            return res.status(400).json({
                error: 'Validation error',
                message: 'Required field is missing'
            });
        }

        // Business logic
        const result = await service.method();

        // Success response
        res.json({ success: true, data: result });
    } catch (error) {
        logger.error('Operation failed:', error);
        res.status(500).json({
            error: 'Internal server error',
            message: 'Operation failed'
        });
    }
}
```

### Security Best Practices

- CSRF protection in production (disabled in dev)
- Helmet for security headers (CSP, XSS protection)
- Rate limiting with IP spoofing prevention
- Input validation using express-validator
- Password hashing with bcrypt
- JWT token expiration and refresh
- File upload restrictions (size, type validation)
- Sanitization of HTML content with sanitize-html
- Environment variables for all secrets

### Prompt Template System

Tools have `prompt_template` with `{{placeholder}}` syntax. User inputs replace placeholders before sending to Claude. Fields define the available placeholders and their validation.

```javascript
// Template example
const template = "Write a {{content_type}} about {{topic}} for {{audience}}";

// Replacement logic
Object.keys(inputs).forEach(key => {
    const regex = new RegExp(`{{${key}}}`, 'g');
    prompt = prompt.replace(regex, inputs[key]);
});
```

### Modular Monetization (Three-state Model)

The new system (v2) separates modules, features, and packages:

```
Hierarchy: Modules → Features → Packages

States in package_features.feature_value:
- "included": Base package feature (boolean true or numeric limit)
- "upgradable": Available for additional fee (requires upgrade)
- "unavailable": Not accessible in tier (boolean false or 0)
```

Workflow:
1. Define modules (e.g., "Prompt Engineer")
2. Add features to modules (e.g., "Advanced AI Generation")
3. Create packages bundling module access
4. Set feature limits per package in `package_features.feature_value` (JSONB)
5. Check access via `client_package_subscriptions` status
6. Generate upgrade prompts for locked features

### Field Permission System

Premium fields require package access:

```javascript
// 1. Mark field with premium flag
field.metadata = { isPremium: true, weight: 50 };

// 2. Filter responses by permission
const { accessible, blocked } = await fieldPermission.filterResponsesByPermission({
    responses,
    userId,
    projectId
});

// 3. Generate upgrade prompts
const upgradePrompts = await fieldPermission.generateUpgradePrompts(
    projectId,
    userId
);

// 4. Include blocked field info in response
if (blocked.length > 0) {
    result.restrictedAccess = {
        blockedFields: blocked,
        message: 'Some premium fields were not included',
        upgradeUrl: '/pricing'
    };
}
```

## Environment Variables

Required in `.env`:
- `DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_PORT` - PostgreSQL connection
- `ANTHROPIC_API_KEY` - Claude API access (required for AI features)
- `SESSION_SECRET` - Session encryption key
- `JWT_SECRET` - JWT token signing key
- `PORT` - API server port (default 3001)
- `NODE_ENV` - development|production
- `API_URL` - Public API URL (e.g., https://api.prompt-machine.com)
- `APP_URL` - Public app URL (e.g., https://app.prompt-machine.com)

Optional:
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` - Caching (app works without Redis)
- `STRIPE_SECRET_KEY` - Stripe payment processing
- `SQUARE_ACCESS_TOKEN` - Square payment processing
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` - PayPal payment processing
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` - Email configuration
- `LOG_QUERIES` - Enable database query logging (true/false)
- `DEBUG_RATE_LIMIT` - Enable rate limit debugging (true/false)
- `TRUST_PROXY_HOPS` - Override trust proxy setting (0 for none, 1+ for hops)

## Tool Deployment

Tools can be deployed to:
1. Subdomains: `toolname.tool.prompt-machine.ca` or `.com`
2. Custom domains with SSL certificates

Deployment process:
1. Creates entry in `deployments` table with status='pending'
2. `deploymentService.js` handles subdomain setup or custom domain verification
3. Status transitions: pending → deploying → active (or failed)
4. SSL enabled by default with Let's Encrypt

Wildcard SSL setup for tool subdomains:
```bash
certbot certonly --manual --preferred-challenges dns \
    -d '*.tool.prompt-machine.com'
```

## PM2 Configuration

`ecosystem.config.js` defines two apps:
- `prompt-machine-api` - Backend (cluster mode, max instances, 1GB memory limit)
- `prompt-machine-frontend` - Frontend server (single instance)

Logs stored in `logs/` directory:
- `api-error.log`, `api-out.log`
- `frontend-error.log`, `frontend-out.log`

```bash
# Common PM2 commands
pm2 start ecosystem.config.js
pm2 status
pm2 logs [app-name]
pm2 restart [app-name]
pm2 stop [app-name]
pm2 delete [app-name]
```

## Database Migrations

Schema: `database/schema.sql` (full schema with all 33 tables)
Seeds: `database/seed.sql` (initial data including default subscription plans)
Migrations: `database/migration-v2.sql` (upgrade path from v3.0.0 to v3.5.0)

**Always back up before running migrations.** The `backups/` directory is available for database dumps.

```bash
# Backup database
pg_dump -h $DB_HOST -U $DB_USER $DB_NAME > backups/backup-$(date +%Y%m%d).sql

# Restore database
psql -h $DB_HOST -U $DB_USER -d $DB_NAME < backups/backup-YYYYMMDD.sql
```

## Common Development Tasks

### Adding a New API Route

1. Create route file in `api/src/routes/` (e.g., `newFeature.js`)
2. Define endpoints following RESTful conventions
3. Add authentication middleware if needed
4. Import and mount in `api/src/index.js`:
   ```javascript
   const newFeatureRoutes = require('./routes/newFeature');
   app.use('/api/new-feature', authenticate, newFeatureRoutes);
   ```

### Adding a New Frontend Page

1. Create HTML file in appropriate directory (`frontend/user/` or `frontend/admin/`)
2. Include Tailwind CSS via CDN
3. Load reusable components (header, breadcrumb)
4. Follow existing design patterns (purple gradient, card-based layout)
5. Use `frontend-config.js` for API calls via `getApiUrl()`

### Updating User Permissions

Permissions are checked in `api/src/middleware/auth.js`:

```javascript
// Superadmin always bypasses
if (req.user.role === 'superadmin') {
    return next();
}

// Check subscription/package access
const hasAccess = await checkFeatureAccess(
    req.user.id,
    'feature-slug'
);
```

### Managing AI Experts

AI experts are stored in `ai_expertise` table and can be managed via admin panel or SQL:

```sql
-- View current experts
SELECT * FROM ai_expertise WHERE is_active = TRUE;

-- Add new expert
INSERT INTO ai_expertise (name, slug, description, icon, is_default)
VALUES ('Expert Name', 'expert-slug', 'Description', 'icon-name', false);
```

## Critical Warnings

### NEVER Do These:
1. Use hardcoded database names or create fallback database values - ALWAYS read from `.env` file
2. Connect to any database not specified in `/opt/prompt-machine/.env`
3. Change ID column types (serial ↔ varchar UUID) - causes migration disasters
4. Expose API keys or secrets in frontend code
5. Modify production database without backups
6. Skip input validation on user-provided data
7. Use www subdomain (not configured in DNS)
8. Manually write SQL migrations (use Drizzle or schema.sql patterns)
9. Log sensitive data (passwords, tokens, API keys)
10. **Create pages with mutations without CSRF helper** - causes "CSRF token missing" errors

### ALWAYS Do These:
1. Read database configuration ONLY from `/opt/prompt-machine/.env` file
2. Validate all user input with express-validator
3. Use environment variables for secrets and configuration
4. Test locally before deploying to production
5. Maintain backward compatibility in API changes
6. Follow existing code patterns and conventions
7. Use parameterized queries for database operations
8. Check superadmin bypass in new permission checks
9. Source `.env` variables before running manual database commands
10. **Use dynamic, role-aware routing** - NEVER hardcode `/user/` or `/admin/` paths in links
11. **Include CSRF helper** (`<script src="/js/csrf-helper.js"></script>`) on pages with forms or mutations

## Troubleshooting

### Database Connection Failed
```bash
# FIRST: Load environment variables from .env
cd /opt/prompt-machine
source .env

# Test connection using variables from .env
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME

# Check credentials in .env (verify DB_NAME is correct)
cat .env | grep DB_

# Verify database name matches .env
echo "Database name from .env: $DB_NAME"

# Verify firewall allows PostgreSQL port 5432
```

### Frontend Not Loading
```bash
# Check PM2 status
pm2 status
pm2 logs prompt-machine-frontend

# Restart frontend
pm2 restart prompt-machine-frontend

# Verify Nginx configuration (production)
nginx -t
systemctl reload nginx
```

### API Errors
```bash
# Check backend logs
pm2 logs prompt-machine-api

# Test API health endpoint
curl http://localhost:3001/api/health

# Check CORS settings in index.js
# Ensure frontend URL is in allowed origins
```

### SSL Certificate Issues
```bash
# Check DNS propagation
dig prompt-machine.com +short
dig api.prompt-machine.com +short

# Regenerate certificates
certbot --nginx -d prompt-machine.com \
    -d api.prompt-machine.com \
    -d app.prompt-machine.com

# Check certificate expiration
certbot certificates
```

## UI/UX Standards

### Design System
- **Primary Colors**: Purple gradient (purple-600 to indigo-600)
- **Typography**: System fonts with Tailwind classes
- **Spacing**: Consistent 4px scale (p-4, m-6, gap-8, etc.)
- **Components**: Reusable via `/components/*.js`
- **Animations**: Subtle transitions on hover/click (transition-colors duration-200)
- **Responsive**: Mobile-first design approach

### Component Patterns
```javascript
// Module card status colors
const statusColors = {
    active: 'bg-green-100 text-green-800',
    beta: 'bg-yellow-100 text-yellow-800',
    coming_soon: 'bg-gray-100 text-gray-800',
    locked: 'bg-red-100 text-red-800'
};

// Button styles
const buttonClasses = {
    primary: 'bg-purple-600 hover:bg-purple-700 text-white',
    secondary: 'bg-gray-200 hover:bg-gray-300 text-gray-800',
    danger: 'bg-red-600 hover:bg-red-700 text-white'
};
```

### HTML Page Template
```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Page Title - Prompt Machine</title>

    <!-- Tailwind CSS -->
    <script src="https://cdn.tailwindcss.com"></script>

    <!-- Font Awesome -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
</head>
<body class="bg-gradient-to-br from-purple-50 to-indigo-100 min-h-screen">
    <!-- Header component loads here -->
    <div id="header-container"></div>

    <main class="container mx-auto px-4 py-8">
        <!-- Breadcrumb component -->
        <div id="breadcrumb-container"></div>

        <!-- Page content -->
        <div class="bg-white rounded-lg shadow-md p-6">
            <!-- Content here -->
        </div>
    </main>

    <!-- Load components -->
    <script src="/components/header.js"></script>
    <script src="/components/breadcrumb.js"></script>
    <script src="/components/router.js"></script>
    <script src="/frontend-config.js"></script>

    <!-- ⚠️ CRITICAL: Include CSRF helper if page has forms or mutations -->
    <script src="/js/csrf-helper.js"></script>

    <script>
        // Page-specific JavaScript
        // CSRF protection is now enabled globally
        // All fetch() calls to /api/ with POST/PUT/DELETE will automatically include CSRF token
    </script>
</body>
</html>
```

**Note**: The CSRF helper is included by default in this template. Remove it ONLY if:
- Page is purely read-only (no forms, buttons, or mutations)
- Page doesn't call any POST/PUT/DELETE API endpoints

## Testing Strategy

Currently, the system has basic test coverage via `npm test`. Future improvements should include:

1. **Unit Tests**: Individual function testing with Jest
2. **Integration Tests**: API endpoint testing with Supertest
3. **E2E Tests**: Full user flow testing with Playwright
4. **Load Tests**: Performance testing with Apache Bench or k6

## Performance Optimization

- Database indexes on frequently queried columns (see schema.sql)
- Redis caching for session data and frequently accessed records
- PM2 cluster mode for API (utilizes all CPU cores)
- Nginx gzip compression and static file caching
- Claude API response caching for identical prompts
- Pagination for large result sets (default 50 items)

## Security Checklist

- [x] JWT authentication with expiration
- [x] bcrypt password hashing
- [x] CSRF protection in production
- [x] Helmet security headers
- [x] Rate limiting (general + auth-specific)
- [x] Input validation with express-validator
- [x] Parameterized SQL queries
- [x] IP spoofing prevention
- [x] File upload restrictions
- [x] HTML sanitization
- [x] Environment variable secrets
- [x] Audit logging for admin actions

---

**Version**: 3.5.0rc
**Last Updated**: October 2025
**For Issues**: Refer to project documentation or contact admin@prompt-machine.com
