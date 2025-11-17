# Prompt Machine v5.0 Requirements
## Multi-Tenant Business Flows & Revenue Funnels
**Document Version:** 1.0
**Created:** November 16, 2025
**Target Release:** v5.0.0 (Future Major Version)
**Status:** REQUIREMENTS GATHERING

---

## Executive Summary

This document outlines the requirements for Prompt Machine v5.0, which will transform the platform from a single-purpose tool builder into a comprehensive multi-tenant SAAS platform supporting 5 distinct business flows and revenue funnels.

### Business Model Overview

**Primary Purpose:** Create one-page AI-powered websites that generate advertising and affiliate marketing revenue.

**Secondary Purposes:**
1. Enable creators to build and monetize their own tools
2. Provide private internal tool creation for businesses
3. Offer white-labeled enterprise solutions
4. Deliver fully isolated SAAS instances

---

## The 5 Business Flows

### **Flow 1: Public Ad-Revenue Tools** (PRIMARY)
**Target Market:** General public, content creators, bloggers
**Value Proposition:** Free AI tools that generate ad/affiliate revenue

**User Journey:**
1. User visits public tool (e.g., story-writer.prompt-machine.com)
2. Uses tool for free with limitations (500 words, basic features)
3. Sees ads (our revenue) or affiliate links
4. Optional: Registers for more features
5. Optional: Pays for premium features (unlimited words, export PDF, etc.)

**Revenue Streams:**
- Advertising (primary)
- Affiliate marketing
- Freemium upgrades (secondary)

**Key Features Needed:**
- Per-tool feature flags (free vs. paid limits)
- Dynamic feature gating based on authentication
- Login optional but unlocks features
- Ad placement optimization
- Affiliate link tracking
- Usage analytics per tool
- A/B testing for monetization

**Example Tool:**
```
Story Writer
├── Free Tier
│   ├── 500 words max
│   ├── 3 genres
│   ├── Basic export (text only)
│   └── Ads visible
├── Registered (Free)
│   ├── 2000 words max
│   ├── 10 genres
│   ├── Save stories
│   └── Fewer ads
└── Paid ($5/month)
    ├── Unlimited words
    ├── All genres
    ├── PDF/EPUB export
    └── Ad-free
```

---

### **Flow 2: Creator Revenue Sharing**
**Target Market:** Content creators, entrepreneurs, developers
**Value Proposition:** Build tools and earn passive income

**User Journey:**
1. Creator signs up for Creator tier
2. Builds custom tool using Prompt Machine
3. Chooses monetization model:
   - **Option A:** Use our ad accounts, we split revenue (e.g., 70/30 split)
   - **Option B:** Use their own ad accounts, pay monthly fee (e.g., $29/month)
4. Deploys tool to public
5. Earns revenue based on tool usage
6. Receives monthly payouts

**Revenue Streams:**
- Revenue share from Option A creators (our 30%)
- Monthly fees from Option B creators ($29-$99/month)
- Transaction fees on payouts (optional 2-5%)

**Key Features Needed:**
- Creator permission tier
- Revenue sharing model configuration
- Ad account selection (ours vs. theirs)
- Revenue dashboard (earnings, splits, trends)
- Payout management system
- Monthly subscription billing
- Analytics per creator tool
- Creator marketplace (discover other creators' tools)

**Revenue Sharing Models:**

| Model | Creator Keeps | We Keep | Monthly Fee |
|-------|---------------|---------|-------------|
| Standard Share | 70% | 30% | $0 |
| Premium Share | 80% | 20% | $19/month |
| Own Ads | 100% | 0% | $49/month |
| Enterprise Creator | 100% | 0% | $199/month + white-label |

**Creator Dashboard Requirements:**
- Total earnings (all-time, monthly, weekly)
- Revenue per tool
- Traffic analytics per tool
- Payout history
- Tax forms (1099 generation)
- Payment method setup (PayPal, Stripe, wire)

---

### **Flow 3: Private Internal Tools**
**Target Market:** Small businesses, teams, consultants
**Value Proposition:** Build private AI tools for internal use

**User Journey:**
1. User signs up for Business tier
2. Creates private tools (must login to access)
3. Creates sub-users under their account
4. Assigns granular permissions to sub-users
5. Sub-users can access assigned tools
6. Pays for LLM usage + hosting

**Revenue Streams:**
- Monthly subscription ($49-$199/month based on users)
- LLM API cost passthrough + markup (e.g., cost + 20%)
- Hosting fees based on usage
- Storage fees for databases

**Key Features Needed:**
- Sub-user creation and management
- Role-based access control (Admin, Editor, Viewer)
- Tool-level sharing (share specific tools with specific users)
- Permission inheritance
- API access for tools
- Database access for tools
- LLM cost tracking per user/tool
- Hosting cost calculation
- Usage limits and alerts
- Billing dashboard

**Permission Hierarchy:**
```
Account Owner (Business Tier User)
├── Can create tools
├── Can create sub-users
├── Can assign permissions
├── Pays all bills
└── Sub-Users
    ├── Sub-User 1 (Admin Role)
    │   ├── Access Tool A (full access)
    │   ├── Access Tool B (read-only)
    │   └── Can create new tools
    ├── Sub-User 2 (Editor Role)
    │   ├── Access Tool A (edit access)
    │   └── Cannot create tools
    └── Sub-User 3 (Viewer Role)
        └── Access Tool A (read-only)
```

**Billing Model:**
```
Base: $49/month (up to 5 users)
Additional users: $10/user/month
LLM usage: Actual cost + 20% markup
Storage: $0.10/GB/month
API calls: $0.001/call
```

---

### **Flow 4: Enterprise B2B**
**Target Market:** Large corporations, enterprise clients
**Value Proposition:** White-labeled internal AI tool platform

**User Journey:**
1. Enterprise signs contract (custom pricing)
2. Gets organization account with white-label branding
3. Organization admin creates departments/teams
4. Creates sub-users across organization
5. Builds tools for internal use only
6. Tools only accessible to organization's users
7. Optional: SSO integration (SAML, OAuth)

**Revenue Streams:**
- Annual contracts ($10K-$100K+/year)
- Per-user licensing
- Professional services (setup, training, custom development)
- Premium support contracts

**Key Features Needed:**
- Organization concept (tenant within platform)
- Organization admin role
- White-label branding (logo, colors, domain)
- SSO integration (SAML, OAuth, LDAP)
- Department/team structure
- Organization-wide tool library
- Role templates
- Audit logs
- Compliance features (SOC2, GDPR, HIPAA)
- Dedicated support
- Custom SLA

**Organization Structure:**
```
Acme Corp (Enterprise)
├── Branding
│   ├── Logo: acme-logo.png
│   ├── Primary Color: #FF6B00
│   ├── Domain: tools.acmecorp.com
│   └── SSO: Azure AD
├── Departments
│   ├── Marketing
│   │   ├── Team: Content Writers (5 users)
│   │   ├── Team: Social Media (3 users)
│   │   └── Tools: Blog Generator, Social Post Creator
│   ├── Sales
│   │   ├── Team: Sales Reps (20 users)
│   │   └── Tools: Email Generator, Proposal Writer
│   └── Engineering
│       ├── Team: Developers (15 users)
│       └── Tools: Code Reviewer, Documentation Generator
└── Admins
    ├── Primary Admin
    └── Department Admins (3)
```

**Pricing Tiers:**
```
Starter Enterprise: $10K/year (up to 50 users)
Growth Enterprise: $25K/year (up to 200 users)
Enterprise Plus: $50K+/year (unlimited users, custom features)
```

---

### **Flow 5: SAAS White Label**
**Target Market:** Agencies, resellers, SaaS entrepreneurs
**Value Proposition:** Complete white-labeled Prompt Machine instance

**User Journey:**
1. SAAS customer signs contract
2. We provision isolated instance:
   - Dedicated subdomain or custom domain
   - Separate database
   - Separate API server
   - Separate web server
3. They configure their own:
   - LLM API keys (OpenAI, Anthropic, etc.)
   - Advertising accounts
   - Branding (complete white-label)
   - Payment processing
4. They onboard their own customers
5. They manage their own billing
6. They get full admin access to their instance

**Revenue Streams:**
- Setup fee ($5K-$25K one-time)
- Monthly hosting fee ($500-$5K/month based on usage)
- Annual license fee ($10K-$50K/year)
- Optional: Revenue share on their customer revenue (5-10%)

**Key Features Needed:**
- **Full Multi-Tenancy Architecture**
  - Complete isolation between tenants
  - Separate database per tenant (or schema isolation)
  - Tenant-specific API keys
  - Resource isolation

- **Infrastructure Per Tenant**
  - Custom domain support
  - SSL certificate management
  - Dedicated API server (or shared with isolation)
  - Dedicated database
  - CDN configuration

- **Tenant Admin Portal**
  - Full Prompt Machine admin access
  - Branding configuration
  - API key management
  - User management for their customers
  - Billing configuration
  - Analytics dashboard

- **Resource Management**
  - CPU/Memory limits per tenant
  - Database size limits
  - API call quotas
  - Storage limits
  - Bandwidth limits

- **Billing & Metering**
  - Usage tracking per tenant
  - Billing reports
  - Invoice generation
  - Payment processing

- **Cannot Do (Restrictions)**
  - Cannot resell as SAAS themselves
  - Cannot modify core code
  - Cannot white-label to hide Prompt Machine completely
  - Must maintain "Powered by Prompt Machine" (small footer)

**SAAS Instance Architecture:**
```
Tenant: Marketing Agency X
├── Infrastructure
│   ├── Domain: tools.marketingagencyx.com
│   ├── Database: tenant_123_db
│   ├── API Server: api-tenant-123.prompt-machine.com
│   └── SSL: Let's Encrypt Auto
├── Configuration
│   ├── LLM Keys: Their OpenAI API key
│   ├── Ads: Their AdSense account
│   ├── Branding: Their logo, colors
│   └── Billing: Their Stripe account
├── Their Customers
│   ├── Customer A (50 users)
│   ├── Customer B (10 users)
│   └── Customer C (5 users)
└── Resource Limits
    ├── Max Users: 500
    ├── Max DB Size: 50GB
    ├── Max API Calls: 1M/month
    └── Max Storage: 100GB
```

**Pricing:**
```
Setup Fee: $10,000 (one-time)
Monthly Hosting:
  - Base: $500/month (up to 100 users)
  - Growth: $1,500/month (up to 500 users)
  - Scale: $5,000/month (unlimited)
Annual License: $15,000/year
```

---

## Permission Tier Structure (v5.0)

### New Tier Hierarchy

| Tier | Monthly Cost | Target | Key Features |
|------|--------------|--------|--------------|
| **Free** | $0 | General public | Create public tools, ads required, basic features |
| **Creator** | $0 + rev share | Content creators | Earn from tools, revenue dashboard, analytics |
| **Pro** | $19/month | Power users | Private tools, no ads, advanced features |
| **Business** | $49-$199/month | Small businesses | Sub-users, API access, team tools |
| **Enterprise** | $10K+/year | Large corps | White-label, SSO, unlimited users, dedicated support |
| **SAAS** | $15K+/year | Resellers | Complete instance, multi-tenant, full isolation |
| **Admin** | N/A | Platform team | System administration |

### Permission Modules by Flow

#### Flow 1: Public Ad-Revenue Tools
```javascript
// Feature Gating
'tool.feature_flags'           // Enable per-tool feature limits
'tool.freemium_config'         // Configure free vs paid features
'tool.login_gates'             // Require login for features
'tool.usage_limits'            // Limit usage (daily, monthly)

// Monetization
'tool.advertising_inject'      // Auto-inject ads into tools
'tool.affiliate_links'         // Add affiliate tracking
'tool.revenue_analytics'       // View revenue per tool
'tool.ab_testing'              // A/B test monetization

// User Management on Tools
'tool.user_authentication'     // Allow users to register/login
'tool.user_tiers'              // Free, registered, paid users
'tool.payment_processing'      // Accept payments for premium
```

#### Flow 2: Creator Revenue Sharing
```javascript
// Creator Features
'creator.build_tools'          // Build tools for revenue
'creator.revenue_share'        // Earn via ad revenue share
'creator.own_ads'              // Use own ad accounts
'creator.revenue_dashboard'    // View earnings
'creator.payout_requests'      // Request payouts
'creator.analytics_advanced'   // Detailed creator analytics
'creator.tool_marketplace'     // List in marketplace

// Revenue Models
'creator.split_70_30'          // 70/30 revenue split
'creator.split_80_20'          // 80/20 revenue split (paid tier)
'creator.own_ads_monthly'      // Bring own ads, pay monthly
```

#### Flow 3: Private Internal Tools
```javascript
// Sub-User Management
'internal.create_subusers'     // Create users under account
'internal.manage_roles'        // Assign roles to sub-users
'internal.tool_sharing'        // Share tools with sub-users
'internal.permission_assign'   // Granular permission assignment

// Tool Features
'internal.private_tools'       // Create private-only tools
'internal.api_access'          // Access database via API
'internal.database_tools'      // Tools can use database

// Billing
'internal.llm_cost_tracking'   // Track LLM usage
'internal.hosting_costs'       // Track hosting costs
'internal.usage_reports'       // Usage and cost reports
```

#### Flow 4: Enterprise B2B
```javascript
// Organization Management
'enterprise.create_org'        // Create organization
'enterprise.org_admin'         // Manage organization
'enterprise.departments'       // Create departments/teams
'enterprise.team_management'   // Manage teams

// White-Label
'enterprise.custom_branding'   // Logo, colors, domain
'enterprise.white_label_full'  // Complete white-label
'enterprise.custom_domain'     // Own domain
'enterprise.sso_integration'   // SAML, OAuth, LDAP

// Advanced Features
'enterprise.audit_logs'        // Compliance audit logs
'enterprise.role_templates'    // Pre-defined role templates
'enterprise.bulk_operations'   // Bulk user management
'enterprise.api_advanced'      // Advanced API access
'enterprise.dedicated_support' // Premium support SLA
```

#### Flow 5: SAAS White Label
```javascript
// Tenant Management
'saas.full_instance'           // Complete PM instance
'saas.tenant_isolation'        // Full data isolation
'saas.custom_domain'           // Own domain
'saas.separate_database'       // Dedicated database

// Configuration
'saas.own_llm_keys'            // Use own API keys
'saas.own_advertising'         // Own ad accounts
'saas.branding_complete'       // Complete white-label
'saas.admin_portal_full'       // Full admin access

// Customer Management
'saas.manage_customers'        // Manage their customers
'saas.customer_billing'        // Bill their customers
'saas.customer_analytics'      // Analytics for their customers

// Infrastructure
'saas.resource_limits'         // Set resource limits
'saas.usage_metering'          // Meter usage
'saas.multi_server'            // Multiple server instances
```

---

## Database Schema Changes

### New Tables Required

#### 1. Organizations Table
```sql
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    owner_id UUID REFERENCES users(id) ON DELETE CASCADE,
    tier_id INTEGER REFERENCES permission_tiers(id),

    -- White-Label Configuration
    white_label_config JSONB DEFAULT '{}', -- {logo, colors, fonts}
    custom_domain VARCHAR(255),
    sso_config JSONB DEFAULT '{}', -- {type, endpoint, certificate}

    -- Billing
    billing_plan VARCHAR(50),
    billing_status VARCHAR(50) DEFAULT 'active',
    subscription_id VARCHAR(255),

    -- Limits
    max_users INTEGER DEFAULT 5,
    max_tools INTEGER DEFAULT 10,
    max_storage_gb INTEGER DEFAULT 10,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_billing_status CHECK (billing_status IN ('active', 'suspended', 'cancelled'))
);

CREATE INDEX idx_organizations_owner ON organizations(owner_id);
CREATE INDEX idx_organizations_slug ON organizations(slug);
```

#### 2. Organization Members Table
```sql
CREATE TABLE organization_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Role & Permissions
    role VARCHAR(50) NOT NULL, -- owner, admin, member, viewer
    permissions JSONB DEFAULT '{}', -- Tool-specific permissions
    department VARCHAR(100),
    team VARCHAR(100),

    -- Status
    status VARCHAR(50) DEFAULT 'active',
    invited_by UUID REFERENCES users(id),
    invited_at TIMESTAMP,
    joined_at TIMESTAMP,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(organization_id, user_id),
    CONSTRAINT valid_role CHECK (role IN ('owner', 'admin', 'member', 'viewer', 'custom'))
);

CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_user ON organization_members(user_id);
```

#### 3. Tool Sharing Table
```sql
CREATE TABLE tool_sharing (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Share With
    shared_with_org_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    shared_with_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    shared_with_department VARCHAR(100),
    shared_with_team VARCHAR(100),

    -- Permissions
    permission_level VARCHAR(50) NOT NULL, -- view, use, edit, admin
    feature_overrides JSONB DEFAULT '{}', -- Override feature limits

    -- Sharing Details
    shared_by UUID REFERENCES users(id),
    expires_at TIMESTAMP,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_permission CHECK (permission_level IN ('view', 'use', 'edit', 'admin')),
    CONSTRAINT share_target CHECK (
        (shared_with_org_id IS NOT NULL) OR
        (shared_with_user_id IS NOT NULL) OR
        (shared_with_department IS NOT NULL) OR
        (shared_with_team IS NOT NULL)
    )
);

CREATE INDEX idx_tool_sharing_project ON tool_sharing(project_id);
CREATE INDEX idx_tool_sharing_org ON tool_sharing(shared_with_org_id);
CREATE INDEX idx_tool_sharing_user ON tool_sharing(shared_with_user_id);
```

#### 4. Creator Revenue Table
```sql
CREATE TABLE creator_revenue (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    creator_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Revenue Model
    revenue_model VARCHAR(50) NOT NULL, -- share_70_30, share_80_20, own_ads
    our_percentage DECIMAL(5,2), -- e.g., 30.00
    their_percentage DECIMAL(5,2), -- e.g., 70.00
    monthly_fee DECIMAL(10,2), -- If using own ads

    -- Earnings
    total_ad_revenue DECIMAL(10,2) DEFAULT 0,
    creator_earnings DECIMAL(10,2) DEFAULT 0,
    platform_earnings DECIMAL(10,2) DEFAULT 0,
    total_paid_out DECIMAL(10,2) DEFAULT 0,
    pending_payout DECIMAL(10,2) DEFAULT 0,

    -- Ad Configuration
    ad_provider VARCHAR(50), -- adsense, our_account, their_account
    ad_account_id VARCHAR(255),

    -- Payout Settings
    payout_method VARCHAR(50), -- paypal, stripe, wire
    payout_details JSONB DEFAULT '{}',
    payout_threshold DECIMAL(10,2) DEFAULT 100.00,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_revenue_model CHECK (revenue_model IN ('share_70_30', 'share_80_20', 'own_ads', 'custom'))
);

CREATE INDEX idx_creator_revenue_creator ON creator_revenue(creator_id);
CREATE INDEX idx_creator_revenue_project ON creator_revenue(project_id);
```

#### 5. Tool Feature Flags Table
```sql
CREATE TABLE tool_feature_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES instavibe_projects(id) ON DELETE CASCADE,

    -- Feature Configuration
    feature_key VARCHAR(100) NOT NULL, -- max_words, export_pdf, advanced_options
    feature_name VARCHAR(255),
    feature_description TEXT,

    -- Limits by User Type
    free_limit INTEGER, -- e.g., 500 words
    registered_limit INTEGER, -- e.g., 2000 words
    paid_limit INTEGER, -- e.g., -1 (unlimited)

    -- Access Control
    requires_login BOOLEAN DEFAULT false,
    requires_payment BOOLEAN DEFAULT false,
    payment_tier_required VARCHAR(50), -- basic, pro, premium

    -- Feature Behavior
    limit_type VARCHAR(50), -- daily, monthly, per_session, lifetime
    limit_reset_schedule VARCHAR(50), -- daily_midnight, monthly_1st, never

    -- Metadata
    is_active BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(project_id, feature_key),
    CONSTRAINT valid_limit_type CHECK (limit_type IN ('daily', 'monthly', 'per_session', 'lifetime', 'unlimited'))
);

CREATE INDEX idx_feature_flags_project ON tool_feature_flags(project_id);
CREATE INDEX idx_feature_flags_key ON tool_feature_flags(feature_key);
```

#### 6. Tool Usage Tracking Table
```sql
CREATE TABLE tool_usage_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    project_id UUID REFERENCES instavibe_projects(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id VARCHAR(255),

    -- Feature Usage
    feature_key VARCHAR(100),
    usage_count INTEGER DEFAULT 1,

    -- User Context
    user_tier VARCHAR(50), -- anonymous, free, registered, paid
    is_authenticated BOOLEAN DEFAULT false,

    -- Tracking Period
    period_start TIMESTAMP,
    period_end TIMESTAMP,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_user_tier CHECK (user_tier IN ('anonymous', 'free', 'registered', 'paid', 'creator'))
);

CREATE INDEX idx_usage_tracking_project ON tool_usage_tracking(project_id);
CREATE INDEX idx_usage_tracking_user ON tool_usage_tracking(user_id);
CREATE INDEX idx_usage_tracking_session ON tool_usage_tracking(session_id);
CREATE INDEX idx_usage_tracking_period ON tool_usage_tracking(project_id, user_id, period_start);
```

#### 7. SAAS Tenants Table
```sql
CREATE TABLE saas_tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Tenant Identity
    tenant_name VARCHAR(255) NOT NULL,
    tenant_slug VARCHAR(100) UNIQUE NOT NULL,
    owner_id UUID REFERENCES users(id),

    -- Infrastructure
    subdomain VARCHAR(100) UNIQUE, -- tenant-name.prompt-machine.com
    custom_domain VARCHAR(255),
    database_name VARCHAR(100) UNIQUE,
    database_host VARCHAR(255),

    -- Configuration
    llm_provider_config JSONB DEFAULT '{}', -- {openai_key, anthropic_key, ...}
    advertising_config JSONB DEFAULT '{}',
    branding_config JSONB DEFAULT '{}',

    -- Resource Limits
    max_users INTEGER DEFAULT 100,
    max_projects INTEGER DEFAULT 1000,
    max_storage_gb INTEGER DEFAULT 50,
    max_api_calls_monthly INTEGER DEFAULT 1000000,
    max_bandwidth_gb INTEGER DEFAULT 100,

    -- Current Usage
    current_users INTEGER DEFAULT 0,
    current_projects INTEGER DEFAULT 0,
    current_storage_gb DECIMAL(10,2) DEFAULT 0,
    current_api_calls_monthly INTEGER DEFAULT 0,
    current_bandwidth_gb DECIMAL(10,2) DEFAULT 0,

    -- Billing
    billing_plan VARCHAR(50),
    billing_status VARCHAR(50) DEFAULT 'active',
    setup_fee_paid DECIMAL(10,2),
    monthly_fee DECIMAL(10,2),
    annual_license_fee DECIMAL(10,2),
    next_billing_date DATE,

    -- Status
    status VARCHAR(50) DEFAULT 'provisioning', -- provisioning, active, suspended, terminated
    provisioned_at TIMESTAMP,
    activated_at TIMESTAMP,
    suspended_at TIMESTAMP,

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_status CHECK (status IN ('provisioning', 'active', 'suspended', 'terminated'))
);

CREATE INDEX idx_saas_tenants_slug ON saas_tenants(tenant_slug);
CREATE INDEX idx_saas_tenants_owner ON saas_tenants(owner_id);
CREATE INDEX idx_saas_tenants_status ON saas_tenants(status);
```

#### 8. Payout History Table
```sql
CREATE TABLE payout_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    creator_id UUID REFERENCES users(id) ON DELETE CASCADE,

    -- Payout Details
    amount DECIMAL(10,2) NOT NULL,
    currency VARCHAR(3) DEFAULT 'USD',
    payout_method VARCHAR(50), -- paypal, stripe, wire

    -- Payment Info
    transaction_id VARCHAR(255),
    payment_processor VARCHAR(50),
    processor_fee DECIMAL(10,2),
    net_amount DECIMAL(10,2),

    -- Status
    status VARCHAR(50) DEFAULT 'pending', -- pending, processing, completed, failed, cancelled
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP,
    completed_at TIMESTAMP,
    failed_at TIMESTAMP,
    failure_reason TEXT,

    -- Tax Info
    tax_form_sent BOOLEAN DEFAULT false,
    tax_form_type VARCHAR(50), -- 1099-K, W9, etc.

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT valid_status CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'cancelled'))
);

CREATE INDEX idx_payout_history_creator ON payout_history(creator_id);
CREATE INDEX idx_payout_history_status ON payout_history(status);
```

#### 9. LLM Cost Tracking Table
```sql
CREATE TABLE llm_cost_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Context
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
    project_id UUID REFERENCES instavibe_projects(id) ON DELETE SET NULL,

    -- LLM Details
    provider VARCHAR(50), -- openai, anthropic, google, etc.
    model VARCHAR(100),

    -- Usage
    tokens_input INTEGER DEFAULT 0,
    tokens_output INTEGER DEFAULT 0,
    tokens_total INTEGER DEFAULT 0,

    -- Cost
    cost_input DECIMAL(10,6),
    cost_output DECIMAL(10,6),
    cost_total DECIMAL(10,6),
    markup_percentage DECIMAL(5,2) DEFAULT 20.00,
    cost_with_markup DECIMAL(10,6),

    -- Billing
    billed_to VARCHAR(50), -- user, organization, platform
    billing_period VARCHAR(7), -- YYYY-MM

    -- Metadata
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_llm_cost_user ON llm_cost_tracking(user_id);
CREATE INDEX idx_llm_cost_org ON llm_cost_tracking(organization_id);
CREATE INDEX idx_llm_cost_project ON llm_cost_tracking(project_id);
CREATE INDEX idx_llm_cost_billing_period ON llm_cost_tracking(billing_period);
```

---

## API Endpoints Required

### Flow 1: Public Ad-Revenue Tools

```javascript
// Feature Flag Management
POST   /api/instavibe/projects/:id/features
GET    /api/instavibe/projects/:id/features
PUT    /api/instavibe/projects/:id/features/:featureKey
DELETE /api/instavibe/projects/:id/features/:featureKey

// Feature Usage Checking (for deployed tools)
POST   /api/tools/:subdomain/check-feature
POST   /api/tools/:subdomain/track-usage

// User Authentication on Tools
POST   /api/tools/:subdomain/register
POST   /api/tools/:subdomain/login
POST   /api/tools/:subdomain/upgrade

// Revenue Analytics
GET    /api/instavibe/projects/:id/revenue
GET    /api/instavibe/revenue/dashboard
```

### Flow 2: Creator Revenue Sharing

```javascript
// Creator Signup
POST   /api/creator/apply
GET    /api/creator/status

// Revenue Management
GET    /api/creator/revenue/dashboard
GET    /api/creator/revenue/projects
GET    /api/creator/revenue/earnings/:projectId
POST   /api/creator/revenue/configure/:projectId
PUT    /api/creator/revenue/ad-account

// Payouts
GET    /api/creator/payouts
POST   /api/creator/payouts/request
GET    /api/creator/payouts/:id

// Analytics
GET    /api/creator/analytics/overview
GET    /api/creator/analytics/traffic/:projectId
GET    /api/creator/analytics/revenue-trends
```

### Flow 3: Private Internal Tools

```javascript
// Sub-User Management
POST   /api/organization/users
GET    /api/organization/users
PUT    /api/organization/users/:userId
DELETE /api/organization/users/:userId

// Role Management
GET    /api/organization/roles
POST   /api/organization/roles
PUT    /api/organization/roles/:roleId

// Tool Sharing
POST   /api/instavibe/projects/:id/share
GET    /api/instavibe/projects/:id/shares
DELETE /api/instavibe/projects/:id/shares/:shareId

// Usage & Billing
GET    /api/organization/usage/llm
GET    /api/organization/usage/hosting
GET    /api/organization/billing/current
GET    /api/organization/billing/history
```

### Flow 4: Enterprise B2B

```javascript
// Organization Management
POST   /api/enterprise/organization
GET    /api/enterprise/organization
PUT    /api/enterprise/organization
DELETE /api/enterprise/organization

// Departments & Teams
POST   /api/enterprise/departments
GET    /api/enterprise/departments
POST   /api/enterprise/teams
GET    /api/enterprise/teams

// White-Label Configuration
PUT    /api/enterprise/branding
GET    /api/enterprise/branding
POST   /api/enterprise/custom-domain

// SSO Configuration
POST   /api/enterprise/sso/configure
GET    /api/enterprise/sso/status
POST   /api/enterprise/sso/test

// Audit Logs
GET    /api/enterprise/audit-logs
GET    /api/enterprise/compliance/report
```

### Flow 5: SAAS White Label

```javascript
// Tenant Provisioning (Admin Only)
POST   /api/admin/saas/tenants
GET    /api/admin/saas/tenants
GET    /api/admin/saas/tenants/:id
PUT    /api/admin/saas/tenants/:id
DELETE /api/admin/saas/tenants/:id

// Tenant Configuration (Tenant Admin)
GET    /api/saas/config
PUT    /api/saas/config/llm-keys
PUT    /api/saas/config/branding
PUT    /api/saas/config/domain

// Tenant Customer Management
POST   /api/saas/customers
GET    /api/saas/customers
PUT    /api/saas/customers/:id
DELETE /api/saas/customers/:id

// Resource Management
GET    /api/saas/usage/current
GET    /api/saas/usage/limits
GET    /api/saas/usage/history

// Billing
GET    /api/saas/billing/current
GET    /api/saas/billing/invoices
POST   /api/saas/billing/payment-method
```

---

## Frontend Components Required

### Flow 1: Freemium Configuration UI

**Location:** `/instavibe/builder.html` - Step 4 (new step after Deploy)

```html
<!-- Feature Flag Configuration -->
<div class="feature-flags-config">
    <h3>Freemium Configuration</h3>

    <div class="feature-item">
        <label>Max Words</label>
        <input type="number" name="free_limit" placeholder="500">
        <input type="number" name="registered_limit" placeholder="2000">
        <input type="number" name="paid_limit" placeholder="-1 (unlimited)">
    </div>

    <div class="feature-item">
        <label>Export Options</label>
        <select name="free_export">
            <option>Text Only</option>
        </select>
        <select name="paid_export">
            <option>Text, PDF, EPUB</option>
        </select>
    </div>

    <div class="feature-item">
        <label>Require Login For</label>
        <input type="checkbox" name="login_for_export"> Export
        <input type="checkbox" name="login_for_advanced"> Advanced Features
        <input type="checkbox" name="login_for_save"> Save Results
    </div>

    <div class="payment-config">
        <label>Premium Pricing</label>
        <input type="number" name="monthly_price" placeholder="$5">
        <input type="number" name="annual_price" placeholder="$50">
    </div>
</div>
```

### Flow 2: Creator Dashboard

**Location:** New page `/creator/dashboard.html`

```html
<!-- Creator Revenue Dashboard -->
<div class="creator-dashboard">
    <div class="stats-row">
        <div class="stat-card">
            <h3>Total Earnings</h3>
            <div class="amount">$1,234.56</div>
            <div class="period">All Time</div>
        </div>
        <div class="stat-card">
            <h3>This Month</h3>
            <div class="amount">$89.32</div>
            <div class="trend">+15% vs last month</div>
        </div>
        <div class="stat-card">
            <h3>Pending Payout</h3>
            <div class="amount">$125.00</div>
            <button>Request Payout</button>
        </div>
    </div>

    <div class="tools-list">
        <h3>Your Tools</h3>
        <table>
            <thead>
                <tr>
                    <th>Tool Name</th>
                    <th>Views</th>
                    <th>Revenue</th>
                    <th>Model</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>Story Writer</td>
                    <td>5,432</td>
                    <td>$67.89</td>
                    <td>70/30 Split</td>
                    <td><button>Analytics</button></td>
                </tr>
            </tbody>
        </table>
    </div>
</div>
```

### Flow 3: Sub-User Management

**Location:** New page `/organization/users.html`

```html
<!-- Sub-User Management -->
<div class="subusers-management">
    <div class="header">
        <h2>Team Members</h2>
        <button onclick="showInviteModal()">Invite User</button>
    </div>

    <table class="users-table">
        <thead>
            <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Tools Access</th>
                <th>Status</th>
                <th>Actions</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td>John Doe</td>
                <td>john@example.com</td>
                <td>
                    <select>
                        <option>Admin</option>
                        <option>Editor</option>
                        <option>Viewer</option>
                    </select>
                </td>
                <td><button>Manage Access</button></td>
                <td><span class="badge active">Active</span></td>
                <td>
                    <button>Edit</button>
                    <button>Remove</button>
                </td>
            </tr>
        </tbody>
    </table>

    <!-- Tool Access Modal -->
    <div id="tool-access-modal">
        <h3>Manage Tool Access</h3>
        <div class="tool-list">
            <div class="tool-item">
                <input type="checkbox" id="tool1">
                <label for="tool1">Story Writer</label>
                <select>
                    <option>View Only</option>
                    <option>Can Use</option>
                    <option>Can Edit</option>
                </select>
            </div>
        </div>
    </div>
</div>
```

### Flow 4: Enterprise Branding

**Location:** New page `/enterprise/branding.html`

```html
<!-- White-Label Configuration -->
<div class="white-label-config">
    <h2>White-Label Configuration</h2>

    <div class="branding-section">
        <h3>Branding</h3>
        <div class="form-group">
            <label>Logo</label>
            <input type="file" accept="image/*">
            <img id="logo-preview" src="/placeholder-logo.png">
        </div>

        <div class="form-group">
            <label>Primary Color</label>
            <input type="color" value="#6366F1">
        </div>

        <div class="form-group">
            <label>Company Name</label>
            <input type="text" placeholder="Acme Corp">
        </div>
    </div>

    <div class="domain-section">
        <h3>Custom Domain</h3>
        <input type="text" placeholder="tools.acmecorp.com">
        <button>Verify Domain</button>
        <p class="help-text">Add CNAME: tools.acmecorp.com → pm-cname.prompt-machine.com</p>
    </div>

    <div class="sso-section">
        <h3>SSO Configuration</h3>
        <select name="sso-type">
            <option>SAML 2.0</option>
            <option>OAuth 2.0</option>
            <option>Azure AD</option>
            <option>Google Workspace</option>
        </select>
        <button>Configure SSO</button>
    </div>
</div>
```

### Flow 5: SAAS Tenant Admin

**Location:** New page `/saas/admin.html`

```html
<!-- SAAS Tenant Administration -->
<div class="saas-admin">
    <div class="instance-info">
        <h2>Your Instance</h2>
        <div class="info-grid">
            <div class="info-item">
                <label>Domain</label>
                <div>tools.marketingagency.com</div>
            </div>
            <div class="info-item">
                <label>Status</label>
                <div><span class="badge active">Active</span></div>
            </div>
            <div class="info-item">
                <label>Plan</label>
                <div>Growth ($1,500/month)</div>
            </div>
        </div>
    </div>

    <div class="resource-usage">
        <h3>Resource Usage</h3>
        <div class="usage-bars">
            <div class="usage-item">
                <label>Users (23 / 500)</label>
                <div class="progress-bar">
                    <div class="progress" style="width: 4.6%"></div>
                </div>
            </div>
            <div class="usage-item">
                <label>Storage (12GB / 100GB)</label>
                <div class="progress-bar">
                    <div class="progress" style="width: 12%"></div>
                </div>
            </div>
            <div class="usage-item">
                <label>API Calls (234K / 1M)</label>
                <div class="progress-bar">
                    <div class="progress" style="width: 23.4%"></div>
                </div>
            </div>
        </div>
    </div>

    <div class="llm-config">
        <h3>LLM Configuration</h3>
        <div class="api-keys">
            <div class="key-item">
                <label>OpenAI API Key</label>
                <input type="password" value="sk-...hidden...">
                <button>Update</button>
            </div>
            <div class="key-item">
                <label>Anthropic API Key</label>
                <input type="password" value="sk-...hidden...">
                <button>Update</button>
            </div>
        </div>
    </div>

    <div class="customer-management">
        <h3>Your Customers</h3>
        <button>Add Customer</button>
        <table>
            <thead>
                <tr>
                    <th>Customer Name</th>
                    <th>Users</th>
                    <th>Tools</th>
                    <th>Plan</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>Customer A</td>
                    <td>50</td>
                    <td>23</td>
                    <td>Enterprise</td>
                    <td>Active</td>
                </tr>
            </tbody>
        </table>
    </div>
</div>
```

---

## Implementation Phases

### Phase 1: Flow 1 - Public Freemium Tools (4-6 weeks)
**Priority:** HIGHEST (Primary revenue model)

**Deliverables:**
- Tool feature flag system
- Per-tool user authentication
- Usage tracking and limits
- Payment integration for premium tiers
- Freemium configuration UI

**Success Criteria:**
- Can create tool with free (500 words) and paid (unlimited) tiers
- Users can register and upgrade to premium
- Revenue tracked per tool

### Phase 2: Flow 2 - Creator Revenue Sharing (6-8 weeks)
**Priority:** HIGH (Attracts content creators)

**Deliverables:**
- Creator permission tier
- Revenue sharing configuration
- Creator dashboard
- Payout system
- Revenue analytics

**Success Criteria:**
- Creators can build tools and earn revenue
- 70/30 split calculated automatically
- Monthly payouts processed

### Phase 3: Flow 3 - Private Internal Tools (8-10 weeks)
**Priority:** MEDIUM (B2B revenue)

**Deliverables:**
- Sub-user creation system
- Role-based access control
- Tool sharing mechanism
- LLM cost tracking
- Billing for usage

**Success Criteria:**
- Business user can create 5 sub-users
- Tools can be shared with specific permissions
- LLM costs tracked and billed

### Phase 4: Flow 4 - Enterprise B2B (10-12 weeks)
**Priority:** MEDIUM (High-value contracts)

**Deliverables:**
- Organization structure
- White-label branding
- SSO integration
- Department/team management
- Audit logs

**Success Criteria:**
- Enterprise can create organization with custom branding
- SSO works with major providers
- Full audit trail available

### Phase 5: Flow 5 - SAAS Multi-Tenancy (12-16 weeks)
**Priority:** LOW (Complex, long-tail revenue)

**Deliverables:**
- Multi-tenant architecture
- Tenant provisioning system
- Resource isolation
- Tenant admin portal
- Billing per tenant

**Success Criteria:**
- Can provision new tenant in <1 hour
- Complete data isolation between tenants
- Tenant can manage their own customers

---

## Technical Challenges & Solutions

### Challenge 1: Feature Gating in Deployed Tools
**Problem:** How do deployed tools check user permissions?

**Solution:**
- Inject JavaScript into deployed tools
- JS checks user authentication state
- Calls `/api/tools/:subdomain/check-feature` before allowing actions
- Server validates permissions and returns allowed/denied

### Challenge 2: Multi-Tenancy Data Isolation
**Problem:** Complete data separation for SAAS tenants

**Solutions:**
- **Option A:** Separate database per tenant (clean isolation, complex management)
- **Option B:** Schema-per-tenant in shared database (easier management, less isolation)
- **Option C:** Row-level security with tenant_id (simplest, requires careful queries)

**Recommendation:** Start with Option C (RLS), migrate to Option A as needed for large tenants.

### Challenge 3: Revenue Attribution
**Problem:** Track which ad impressions/clicks belong to which creator

**Solutions:**
- Unique ad units per tool (subdomain-based)
- Server-side ad serving with tracking
- Daily/hourly sync with ad providers
- Revenue split calculation in batch jobs

### Challenge 4: LLM Cost Tracking
**Problem:** Accurately track and bill for LLM usage

**Solutions:**
- Intercept all LLM API calls through proxy
- Log tokens and calculate cost in real-time
- Apply markup (20%) for business/enterprise
- Monthly billing based on usage

### Challenge 5: Sub-User Authentication
**Problem:** Sub-users need access to parent's tools

**Solutions:**
- Organization membership table
- Token includes organization_id claim
- Tools check if user is member of tool's organization
- Permission check at tool + user level

---

## Pricing Strategy

### Flow 1: Public Tools (Freemium)
```
Free: $0 (ads visible, limited features)
Premium: $5-$20/month per tool (unlimited features, fewer/no ads)
```

### Flow 2: Creator Tiers
```
Free Creator: $0/month (70/30 rev share)
Pro Creator: $19/month (80/20 rev share)
Enterprise Creator: $49/month (own ads, no rev share)
```

### Flow 3: Private Tools
```
Starter: $49/month (5 users, 10 tools)
Business: $99/month (20 users, 50 tools)
Growth: $199/month (50 users, 200 tools)
```

### Flow 4: Enterprise
```
Starter Enterprise: $10K/year (50 users)
Growth Enterprise: $25K/year (200 users)
Enterprise Plus: $50K+/year (custom)
```

### Flow 5: SAAS
```
Setup Fee: $10,000 one-time
Base Hosting: $500/month (100 users)
Growth: $1,500/month (500 users)
Scale: $5,000/month (unlimited users)
Annual License: $15,000/year
```

---

## Success Metrics

### Flow 1: Public Tools
- Number of public tools created
- Total ad revenue generated
- Freemium conversion rate (free → paid)
- Average revenue per tool
- Tool usage (sessions, unique users)

### Flow 2: Creator Revenue
- Number of active creators
- Total creator earnings paid out
- Average earnings per creator
- Creator retention rate
- Tools created per creator

### Flow 3: Private Tools
- Number of business tier customers
- Average sub-users per customer
- LLM cost per customer
- Customer LTV
- Churn rate

### Flow 4: Enterprise
- Number of enterprise contracts
- Average contract value
- Users per organization
- Tools per organization
- Enterprise retention rate

### Flow 5: SAAS
- Number of SAAS tenants
- Average revenue per tenant
- Tenant customers (their end users)
- Tenant churn rate
- Resource usage per tenant

---

## Migration Path from v4.0 to v5.0

### Step 1: Database Schema
- Add new tables (organizations, tool_sharing, creator_revenue, etc.)
- Migrate existing users to appropriate tiers
- Set up permission modules for new flows

### Step 2: Backend API
- Implement new endpoints incrementally
- Maintain backward compatibility with v4.0 APIs
- Feature flag new functionality

### Step 3: Frontend
- Build new pages (creator dashboard, org management, etc.)
- Update existing pages with new features
- A/B test freemium features

### Step 4: Billing Integration
- Integrate Stripe for subscriptions
- Set up revenue sharing calculations
- Build payout system

### Step 5: Testing & Rollout
- Beta test with select users per flow
- Gradual rollout (10% → 50% → 100%)
- Monitor metrics and adjust

---

## Risks & Mitigation

### Risk 1: Complexity Overload
**Risk:** Building 5 different business models is complex

**Mitigation:**
- Phased rollout (one flow at a time)
- Shared infrastructure where possible
- Clear separation of concerns

### Risk 2: Revenue Cannibalization
**Risk:** Flows might compete with each other

**Mitigation:**
- Clear positioning for each tier
- Different target markets
- Progressive upgrade path

### Risk 3: Support Burden
**Risk:** More features = more support tickets

**Mitigation:**
- Comprehensive documentation
- In-app tutorials
- Tiered support (basic for free, priority for enterprise)

### Risk 4: Technical Debt
**Risk:** Rushing features creates bugs

**Mitigation:**
- Code reviews for all major features
- Automated testing
- Regular refactoring sprints

---

## Conclusion

Prompt Machine v5.0 represents a significant evolution from a single-purpose tool builder to a comprehensive multi-tenant SAAS platform. The 5 business flows provide multiple revenue streams and serve different market segments.

**Recommended Approach:**
1. **Validate Flow 1 first** (public freemium tools) - This is the core revenue model
2. **Build infrastructure incrementally** (organizations, sub-users, etc.)
3. **Add flows based on market demand** (creators → business → enterprise → SAAS)
4. **Maintain v4.0 compatibility** throughout migration

**Timeline:**
- Flow 1: 4-6 weeks
- Flow 2: +6-8 weeks (10-14 weeks total)
- Flow 3: +8-10 weeks (18-24 weeks total)
- Flow 4: +10-12 weeks (28-36 weeks total)
- Flow 5: +12-16 weeks (40-52 weeks total)

**Total: ~12 months for complete v5.0 implementation**

---

**Document Status:** REQUIREMENTS COMPLETE
**Next Steps:** Approve requirements → Begin Phase 1 implementation
**Questions:** Document any unclear requirements before implementation begins
