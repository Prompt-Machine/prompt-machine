# Prompt Machine v3.5.0rc

## Overview
Prompt Machine is an AI-powered SaaS platform for creating, deploying, and monetizing custom AI tools. It aims to provide a complete ecosystem for users to build and share AI solutions, targeting both individual users and B2B clients. The platform includes features for tool building, subscription management, payment processing, deployment, analytics, and a public marketplace.

## User Preferences
I prefer iterative development with clear explanations for any proposed changes. Please ask before making major architectural changes or introducing new dependencies. For frontend work, adhere to the established Tailwind CSS patterns and ensure responsiveness. For backend, prioritize secure and scalable solutions. Do not make changes to files outside the `api/src/`, `frontend/`, and `database/` directories without explicit approval.

## System Architecture

### UI/UX Decisions
The frontend utilizes static HTML/CSS/JavaScript with Tailwind CSS for a consistent and responsive design. A purple gradient theme is applied across all pages. The navigation has been redesigned to use a modern sidebar, which is fixed on desktop and a hamburger menu on mobile, featuring role-based menus and active page highlighting. Chart.js is integrated for analytics dashboards.

**Recent Layout Fixes (Oct 2025):**
- Fixed issue where pages were loading a full viewport height down the page
- Removed `min-h-screen` class from sidebar wrapper that was causing the push-down issue  
- Pages now properly load at the top of the viewport on desktop
- Mobile header spacing preserved with `pt-16 lg:pt-0` for proper mobile layout
- Fixed responsive layout issues by removing width constraints from sidebar wrapper
- Content now flows naturally and responds properly to viewport changes

**Navigation Architecture:**
- **Hub Page Navigation**: Clean, card-based navigation without nested dropdowns
- **Admin Menu** (shown on ALL pages when user is admin):
  - Admin Section: Dashboard, Clients, Analytics, Modules, Billing, Support, Settings
  - My Client Panel: My Dashboard, My Modules, My Package, My Profile, Settings
  - Always includes BOTH admin and client sections (admins are also clients)
- **User Menu** (shown when user is regular client):
  - Standard client navigation: Dashboard, Modules, Billing, Custom Package, Profile, Settings
- **Future Client Types**: SAAS clients and Enterprise clients will have specialized menus
- **Breadcrumb Navigation**: All pages show breadcrumb trails for easy navigation back

**Module Navigation Flow:**
- Modules (top-level page) → Lists all available modules with status badges (Active/Coming Soon)
- Click active module → Opens module detail page showing:
  - Sub-modules organized by category (Packages & Monetization, Tool Management, Configuration)
  - Features available to user
  - Functions and tools within module
  - User's personal data related to that module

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