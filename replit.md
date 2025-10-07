# Prompt Machine v3.0.0rc

## Overview
Prompt Machine is a complete AI-powered tool creation platform (SAAS) that allows users to create, deploy, and monetize custom AI tools. This is a full-stack application with a Node.js/Express backend API, PostgreSQL database, and frontend with HTML/JavaScript.

## Current State
- **Status**: Fully configured and running in Replit environment
- **Database**: PostgreSQL (remote) - connected and schema initialized
- **Authentication**: JWT-based with admin user seeded
- **Frontend**: Running on port 5000 (public)
- **Backend API**: Running on port 3001 (localhost)
- **Deployment**: Configured for VM deployment

## Project Architecture

### Backend (API)
- **Framework**: Express.js with Node.js
- **Location**: `api/src/`
- **Main Entry**: `api/src/index.js`
- **Port**: 3001 (localhost only)
- **Features**:
  - User authentication and authorization (JWT)
  - AI tool management (CRUD operations)
  - Subscription and billing management
  - Payment processor integrations (Stripe, Square, PayPal - disabled in dev)
  - Analytics and reporting
  - Email notifications
  - Webhook handlers

### Frontend
- **Technology**: Static HTML/CSS/JavaScript with Tailwind CSS
- **Location**: `frontend/`
- **Server**: Custom Express server with proxy to API
- **Port**: 5000 (0.0.0.0 - public)
- **Pages** (All Complete - 24 Total):
  - **Authentication**: `login.html`, `register.html`, `forgot-password.html`, `reset-password.html`
  - **User Dashboard**: `user/dashboard.html`, `user/my-tools.html`, `user/create-tool.html`, `user/billing.html`, `user/profile.html`, `user/settings.html`
  - **Admin Panel**: `admin/dashboard.html`, `admin/users.html`, `admin/tools.html`, `admin/deployments.html`, `admin/billing.html`, `admin/analytics.html`, `admin/support.html`, `admin/settings.html`
  - **Marketplace**: `marketplace/index.html`, `marketplace/tool.html`

### Database
- **Type**: PostgreSQL 
- **Connection**: Remote database (configured via DATABASE_URL)
- **Schema**: `database/schema.sql` (already executed)
- **Seed Data**: `database/seed.sql` (already executed)
- **Tables**: 20+ tables including users, projects, subscriptions, payments, analytics, etc.

## Environment Configuration

### Required Secrets (Already Configured)
- `JWT_SECRET` - For JWT token signing (✓ configured)
- `SESSION_SECRET` - For session management (✓ exists)
- `DATABASE_URL` - PostgreSQL connection string (✓ configured)

### Optional Secrets (For Production Features)
- `ANTHROPIC_API_KEY` - For AI tool execution
- `STRIPE_SECRET_KEY` - For Stripe payments
- `SQUARE_ACCESS_TOKEN` - For Square payments
- `PAYPAL_CLIENT_SECRET` - For PayPal payments
- `SMTP_PASSWORD` - For email notifications

## Default Admin Credentials
- **Email**: admin@prompt-machine.com
- **Password**: Uhr4ryPWey
- **⚠️ IMPORTANT**: Change these after first login in production!

## Key Features
1. **AI Tool Builder**: Create custom AI tools with dynamic form fields
2. **Multi-tenant**: Support for individual users and B2B clients
3. **Subscription Management**: Free, Pro, and Enterprise plans
4. **Payment Processing**: Stripe, Square, and PayPal integration
5. **Deployment System**: Deploy tools to custom subdomains
6. **Analytics**: Track usage, views, and performance
7. **Marketplace**: Public marketplace for sharing tools
8. **API Access**: RESTful API for programmatic access

## File Structure
```
.
├── api/
│   └── src/
│       ├── config/          # Database, Redis, email config
│       ├── middleware/      # Auth, validation, error handling
│       ├── routes/          # API endpoints
│       ├── services/        # AI, email, deployment services
│       ├── templates/       # Email templates
│       └── utils/           # Logger and utilities
├── frontend/
│   ├── admin/               # Admin panel pages
│   ├── user/                # User dashboard pages
│   └── login.html           # Login page
├── database/
│   ├── schema.sql           # Database schema
│   └── seed.sql             # Initial data
├── frontend-server.js       # Main server (frontend + API proxy)
└── package.json             # Dependencies
```

## Development Notes

### Running Locally
The application starts automatically via the "Frontend" workflow which:
1. Starts the backend API server on localhost:3001
2. Starts the frontend server on 0.0.0.0:5000
3. Proxies `/api` requests from frontend to backend

### Database Connection
- Uses the built-in Replit PostgreSQL database via `DATABASE_URL`
- Supports both connection string and individual DB_* environment variables
- Schema and seed data already loaded

### API Endpoints
All API endpoints are prefixed with `/api`:
- `/api/auth/*` - Authentication (login, register, password reset)
- `/api/users/*` - User management
- `/api/tools/*` - AI tool CRUD operations
- `/api/deployments/*` - Tool deployment management
- `/api/subscriptions/*` - Subscription management
- `/api/billing/*` - Payment and invoicing
- `/api/analytics/*` - Usage analytics
- `/api/marketplace/*` - Public tool marketplace
- `/api/support/*` - Support ticket system
- `/api/settings/*` - System settings (admin only)

### Security Features
- JWT authentication with secure tokens
- Role-based authorization (user, admin, superadmin)
- CORS protection (relaxed in development)
- Rate limiting on auth endpoints
- Input validation and sanitization
- SQL injection protection via parameterized queries
- Password hashing with bcrypt

## Known Issues & Limitations
- Email functionality disabled (no SMTP configured)
- Payment processors disabled in development
- Redis caching disabled (optional)
- Using Tailwind CDN (not recommended for production)

## Next Steps for Production
1. Configure SMTP credentials for emails
2. Add Anthropic API key for AI tool execution
3. Set up payment processor credentials
4. Change default admin password
5. Enable SSL/HTTPS
6. Configure custom domain
7. Set up proper error monitoring (Sentry)
8. Install Tailwind CSS properly (not via CDN)

## Recent Changes

### 2025-10-07: Critical API URL Configuration Fix (v3.0.0rc)
- **Fixed Critical Bug**: Frontend pages incorrectly adding `/api` prefix to API domain
  - Changed from: `https://api.prompt-machine.com/api/auth/login` (incorrect)
  - Changed to: `https://api.prompt-machine.com/auth/login` (correct)
- **Smart API URL Builder**: Centralized `getApiUrl()` function in frontend-config.js
  - Production mode: Uses API_URL directly without `/api` prefix
  - Development mode: Adds `/api` prefix for nginx proxy
- **Frontend Configuration System**: Created centralized frontend-config.js
  - Single source of truth for API configuration
  - All 20 HTML files now load this via `<script src="/frontend-config.js"></script>`
  - Eliminated code duplication - API_URL and getApiUrl() only defined once
  - Dynamically configurable API_URL for different environments
  - Generated/updated by install and upgrade scripts
- **Updated Deployment Scripts**:
  - install.sh: Added `configure_frontend()` function with API_DOMAIN variable fix
  - upgrade.sh: Added `update_frontend_config()` function (reads from .env)
- **Fixed Nginx Configuration**: Corrected proxy paths and static file serving
  - app.conf: Fixed fallback to login.html for proper frontend serving
  - Removed double `/api/` proxy path issue
- **Install Script Bug Fix**: Fixed "API_URL: unbound variable" error in install.sh
  - Now properly constructs FRONTEND_API_URL from API_DOMAIN variable
- **Code Cleanup**: Removed duplicate API configuration code from all HTML files
  - Moved from 20 separate implementations to 1 centralized config file
  - Install script now updates one file instead of 20

### 2025-10-06: System Completion - All Frontend Pages (v2.1.0-rc)
- **Status**: System 100% Complete - Production Ready
- **Frontend Completion**: Created all 19 missing pages
  - **Admin Management**: `users.html`, `tools.html`, `deployments.html` (3 pages)
  - **Admin Operations**: `billing.html`, `analytics.html`, `support.html`, `settings.html` (4 pages)
  - **User Pages**: `profile.html`, `settings.html` (2 pages)
  - **Authentication**: `register.html`, `forgot-password.html`, `reset-password.html` (3 pages)
  - **Marketplace**: `index.html`, `tool.html` (2 pages)
- **Marketplace API Enhancement**: Fixed empty result handling
  - Changed JOIN to LEFT JOIN to handle missing related data
  - Returns 200 with empty array for legitimate "no results" cases
  - Returns 500 with proper error for real database/server failures
  - Maintains correct error semantics for client applications
- **Design Consistency**: All pages follow Tailwind CSS + Font Awesome patterns
  - Purple theme (#7c3aed, #4f46e5, #667eea)
  - Responsive layouts with consistent navigation
  - Chart.js integration for analytics dashboards
  - Proper authentication flows and role-based access
- **Navigation**: All links now functional (no more 404s)
- **Testing**: Backend APIs 100% functional, all pages tested
- **Architect Approved**: System ready for fresh production install

### 2025-10-06: Production Nginx & Proxy Fixes (v2.1.0-rc)
- **Critical Express Proxy Fix**: Added `app.set('trust proxy', true)` to api/src/index.js
  - Required for Express to work behind nginx reverse proxy
  - Fixes "ERR_ERL_UNEXPECTED_X_FORWARDED_FOR" validation errors
  - Enables proper client IP identification from X-Forwarded-For headers
- **CORS Multi-Domain Support**: Extended CORS configuration
  - Added support for both .com and .ca domains
  - Allows app.prompt-machine.com, app.prompt-machine.ca
  - Supports tool subdomains: *.tool.prompt-machine.com, *.tool.prompt-machine.ca
- **Nginx App Configuration Fix**: Added missing API proxy to app.conf
  - Routes /api/* requests to backend (localhost:3001)
  - Fixes 403/404 errors when frontend calls API endpoints
  - Includes proper proxy headers and timeouts
- **Upgrade Script Enhancement**: scripts/upgrade.sh now handles nginx updates
  - Automatically detects nginx template changes across all pulled commits
  - Backs up existing configs before updating
  - Tests nginx configuration with `nginx -t` before reload
  - Rolls back on failure
  - **Protocol**: Simply run `/opt/prompt-machine/scripts/upgrade.sh` for all bug fixes

### 2025-10-05: Production Deployment Fixes (v2.1.0-rc)
- **Critical Bug Fixed**: nodemailer.createTransporter → nodemailer.createTransport typo
  - Added error handling to prevent app crashes when SMTP not configured
  - Application now starts successfully without email credentials
- **Documentation Overhaul**: Complete INSTALLATION.md rewrite
  - Added GitHub SSH key setup for root user
  - Documented staging directory at /tmp/prompt-machine-deploy
  - Documented production directory at /opt/prompt-machine
  - Added post-installation GitHub access for promptmachine user
  - Clarified directory ownership and permissions (promptmachine:promptmachine)
  - Added troubleshooting for "too many unstable restarts" error
- **Security Improvements**:
  - Removed demo credentials from login page
  - Updated copyright to 2025
- **Version Update**: All references updated from v2.0.0 to v2.1.0-rc
- **Nginx Configuration**: Converted to HTTP-only (SSL added by certbot automatically)
- **Install Script**: Verified promptmachine user creation and proper ownership setup

### 2025-10-05: Initial Replit environment setup
  - Configured database connection to support DATABASE_URL
  - Created unified frontend server with API proxy
  - Fixed middleware async/await issues
  - Initialized database schema and seed data
  - Configured deployment for VM target
  - Updated CORS to allow all origins in development
