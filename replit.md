# Prompt Machine v3.5.0rc

## Overview
Prompt Machine is an AI-powered SaaS platform for creating, deploying, and monetizing custom AI tools. It aims to provide a complete ecosystem for users to build and share AI solutions, targeting both individual users and B2B clients. The platform includes features for tool building, subscription management, payment processing, deployment, analytics, and a public marketplace.

## Recent Changes
**October 11, 2025 (Latest):**
- **User Hierarchy Clarification**: Established complete 5-tier user/role hierarchy
  1. **Superadmin** - Platform owner, above subscription system, 100% access to ALL features
  2. **Enterprise Clients** - B2B SAAS clients with own domains, admins, users (future feature)
  3. **Paid Users** - Individual subscribers to modules/features (Pro plan)
  4. **Free Users** - Signed-in users with free modules/features  
  5. **Anonymous Public** - No account, can use free tools created by paying users
- **Profile Updates Fixed**: Added bio column to database, fixed validation for empty optional fields
- **Avatar Upload Fixed**: Created /uploads/avatars/ directory for file uploads
- **Account Type Display**: Now shows role-based badges (Superadmin=red, Admin=orange, Users=purple with plan name)

**October 10, 2025:**
- **Permission Hierarchy Implementation**: Established clear role-based permission structure
  - **Superadmin**: 100% access to ALL features, can access both /admin/* and /user/* routes without restrictions
  - **Admin**: Full admin access to /admin/* routes only, cannot access user interfaces
  - **User**: Access to /user/* routes based on subscription plan
- **Header GUI Fix**: Resolved display issues showing "User" and "undefined" - now properly displays admin name and email from JWT token
- **AI Tool Generator**: Successfully integrated Anthropic API with multi-LLM architecture for future expansion (OpenAI, Google, etc.)
- **Tool Deployment System**: Complete subdomain deployment working - tools deploy to {slug}.tool.prompt-machine.ca with public access
- **Public Access Clarification**: Public users can USE deployed tools without authentication but CANNOT CREATE tools (requires account with proper permissions)

**October 10, 2025 (Earlier):**
- **Superadmin Zero Restrictions**: Modified authorization middleware to give superadmin role complete unrestricted access - bypasses ALL permission checks throughout the application
- **User Settings Implementation**: Fully functional user settings with API key management, notification preferences, privacy settings, language, and timezone configuration
- **CSRF Protection Fix**: Implemented proper CSRF token handling with development mode bypass and production-ready security
- **Settings Persistence**: Both user settings (/api/user/settings) and admin system settings (/api/settings) now properly save and load data

**October 9, 2025:**
- **Production Database Connection**: Successfully migrated to mtlsql.llnet-inc.ca with all 40 tables (33 core + 6 Prompt Engineer v2 + waitlist)
- **Navigation Bug Fix**: Fixed DOM timing issue in 22 navigation pages causing redirect loops. Breadcrumb insertion now wrapped in DOMContentLoaded event to ensure `<main>` element exists before JavaScript execution.
- **Admin Account**: Restored admin@prompt-machine.com with superadmin privileges  
- **Duplicate Authentication Fix**: Removed redundant authentication checks from 7 pages that were conflicting with header.js component (admin/user prompt-engineer modules, admin clients/modules/monetization, user modules/settings)

## User Preferences
I prefer iterative development with clear explanations for any proposed changes. Please ask before making major architectural changes or introducing new dependencies. For frontend work, adhere to the established Tailwind CSS patterns and ensure responsiveness. For backend, prioritize secure and scalable solutions. Do not make changes to files outside the `api/src/`, `frontend/`, and `database/` directories without explicit approval.

## System Architecture

### Prompt Engineer v2 - Universal Generator Core (Phases 1-2 Complete)
**Revolutionary AI-Powered Tool Generation System**
The platform now features an advanced AI system that uses AI to optimize itself, creating sophisticated multi-layered prompt architectures for maximum capability extraction.

**Backend Implementation (Phase 1):**
- **UniversalGeneratorService**: AI-powered tool analysis and generation with self-optimization
- **CalculationEngineService**: Advanced calculation strategies (weighted, probability, scoring, decision trees)
- **FieldPermissionService**: Granular field-level access control for monetization
- **Database Schema**: 6 new tables for templates, permissions, analytics, and AI optimization
- **API Endpoints**: Complete REST API at `/api/prompt-engineer/v2/*`

**Frontend Implementation (Phase 2):**
- **User Tool Builder** (`/user/prompt-engineer-v2.html`): 3-step wizard (Describe → Customize → Deploy) with AI generation
- **Admin Dashboard** (`/admin/prompt-engineer-admin.html`): Template management, analytics, and configuration
- **JavaScript Modules**: ai-generator.js, field-builder-v2.js, tool-preview.js, template-manager.js
- **Enhanced Tool Creation**: AI generation integrated into existing create-tool.html workflow

**Key Capabilities:**
- AI analyzes user requests to determine what they REALLY need (not just what they asked for)
- Creates multi-layered prompt hierarchies (master, specialist, synthesis prompts)
- Visual field editor with drag-drop, validation rules, premium toggles
- Live preview with mobile/desktop views and calculation demonstrations
- Tools get smarter with use through continuous optimization
- Field-level monetization with upgrade prompts
- Support for assessment tools with complex calculations
- Template system for quick-start tool generation

### UI/UX Decisions
The frontend utilizes static HTML/CSS/JavaScript with Tailwind CSS for a consistent and responsive design. A purple gradient theme is applied across all pages. Chart.js is integrated for analytics dashboards.

**Navigation Architecture - Hub & Spoke Model (Oct 2025):**
The platform uses a modern Hub & Spoke navigation pattern that eliminates sidebar complexity and provides intuitive, modular navigation:

- **Hub Pages**: Central dashboard pages serve as navigation hubs
  - **Admin Hub** (`/admin/dashboard.html`): Module cards organized by category (Core, Marketplace, Configuration), KPI metrics, all modules visible
  - **User Hub** (`/user/dashboard.html`): Available modules with access indicators, locked modules with upgrade CTAs, user-specific metrics
  
- **Navigation Components**:
  - **Header** (`frontend/components/header.js`): Lightweight top navigation with logo, role-aware profile dropdown, sign out
  - **Breadcrumbs** (`frontend/components/breadcrumb.js`): Role-aware navigation path (Hub → Module → Sub-Module → Feature)
  - **Module Cards** (`frontend/components/module-card.js`): Status-based cards (Active, Beta, Coming Soon, Locked) with monetization indicators

- **Role-Based Routing**:
  - Admins route to `/admin/*` pages (dashboard, settings, analytics, etc.)
  - Users route to `/user/*` pages (dashboard, profile, billing, etc.)
  - Shared pages (marketplace) adapt navigation to user role
  - All 25+ pages use consistent header + breadcrumb navigation

- **Hub & Spoke Flow**:
  - Hub (Dashboard) → Module Cards → Module Detail Pages → Sub-Module Sections → Feature Pages
  - Breadcrumb navigation always shows path back to hub
  - Module cards showcase platform's modular architecture visually
  - Locked modules display upgrade CTAs for monetization

**Benefits of Hub & Spoke Model:**
- Eliminates sidebar layout complexity and conflicts
- Natural fit for Modules → Sub-Modules → Features hierarchy
- Better mobile experience (no hamburger menu needed)
- Visual representation of modular monetization system
- Cleaner, more modern UX pattern

### Technical Implementations
The application is a full-stack system with a Node.js/Express backend API and a static HTML/CSS/JavaScript frontend.
- **Backend**:
    - Built with Express.js, located in `api/src/`.
    - Handles user authentication (JWT), AI tool management, subscription/billing, payment integrations, analytics, and email notifications.
    - Features include secure JWT authentication, role-based authorization, CORS protection, rate limiting, input validation, SQL injection protection, and bcrypt password hashing.
    - AI Expert Options System: Admins can manage Basic and Advanced AI expert options via `/api/expert-options` endpoints. Users select from these options when creating tools, with Custom Expert creation available as a premium feature.
- **Frontend**:
    - Located in `frontend/`, served by a custom Express server.
    - Proxies API requests to the backend.
    - Includes comprehensive pages for authentication, user dashboards, admin panels, and a public marketplace.
    - All 25+ pages are complete and follow consistent design patterns.
    - A centralized `frontend-config.js` manages API URL configuration across all pages.
    - Admin control panels for Prompt Engineer module management and general monetization settings.
- **Database**:
    - PostgreSQL is used as the primary database, connected remotely.
    - Schema (`database/schema.sql`) and seed data (`database/seed.sql`) are pre-loaded.
    - Contains 20+ tables for users, projects, subscriptions, payments, analytics, and more.
    - `ai_expert_options` table stores admin-manageable Basic (8 defaults) and Advanced (8 defaults) AI expert options.
    - Modular monetization tables support flexible package and feature configuration.

### Feature Specifications
- **AI Tool Builder (Prompt Engineer v1.5.0rc)**: 
    - Allows creation of custom AI tools with dynamic form fields
    - Three expert selection options: Basic AI Experts (8 defaults), Advanced AI Experts (8 defaults, premium), and Custom Expert Creation (premium)
    - Admin control panel (/admin/prompt-engineer.html) for managing AI expert options
    - Tags removed - AI will auto-generate tags when tools are added to marketplace
    - Rebranded from "Tool Creation" to emphasize professional prompt engineering capabilities
- **Multi-tenancy**: Supports individual users and B2B clients with distinct access levels.
- **Modular Monetization System (Three-State Granular System)**: 
    - **Module Hierarchy**: Modules > Sub-Modules > Features
      * **Modules**: Main platform modules (e.g., Prompt Engineer, Marketplace, Analytics, Team Management)
      * **Sub-Modules**: Functional components within modules (e.g., Monetization is a sub-module of Prompt Engineer)
      * **Features**: Individual capabilities within modules or sub-modules
    - Modules, sub-modules, and features all have individual pricing (monthly/yearly)
    - Admin can set three-state status for each module, sub-module, and feature in packages:
      * **Included**: Client gets it with the package
      * **Unavailable**: Not available in this package tier
      * **Upgradable**: Client can purchase as add-on for additional fee
    - Admin can create "stripped down" modules with some features included, some upgradable
    - Clients can purchase upgradable modules, sub-modules, and features as add-ons
    - Features can only be purchased if parent module/sub-module is included or already purchased
    - Complete pricing transparency with base package + included items + purchased upgrades
    - Admin UI for managing modules, sub-modules, features, package configurations, and status settings
    - Client UI for building custom packages with real-time pricing calculator
    - **Current Sub-Modules**:
      * Monetization (sub-module of Prompt Engineer): Package configuration, tool monetization settings
- **Subscription Management**: Offers Free, Pro, and Enterprise plans with feature gating (e.g., number of AI expertise per tool).
- **Deployment System**: Tools can be deployed to custom subdomains.
- **Analytics**: Tracks usage, views, and performance of deployed tools.
- **Marketplace**: A public marketplace module for sharing and monetizing AI tools. Can be included in saleable packages.
- **API Access**: Provides a RESTful API for programmatic interaction.
- **Landing Page**: Professional SaaS landing page at root domain with feature highlights, pricing information, and conversion-focused CTAs.

## External Dependencies
- **PostgreSQL**: Primary database.
- **JWT**: For user authentication and authorization.
- **Tailwind CSS**: Frontend styling framework.
- **Chart.js**: For data visualization in analytics dashboards.
- **Stripe**: Payment processing (optional, for production).
- **Square**: Payment processing (optional, for production).
- **PayPal**: Payment processing (optional, for production).
- **Anthropic API**: For AI tool execution (optional, for production).
- **Nodemailer**: For email notifications (requires SMTP configuration).