# Multi-Tenant SAAS Architecture for Prompt Machine

**Status:** Design Phase
**Created:** 2025-11-13
**Last Updated:** 2025-11-13

## Overview

Prompt Machine will operate as a **multi-tenant SAAS platform** with three distinct tenant types and a hierarchical structure.

## Tenant Hierarchy

```
┌─────────────────────────────────────────────────┐
│          SUPER ADMIN (Platform Owner)           │
│  - Full control over everything                 │
│  - Also acts as own SAAS Admin Client           │
│  - Manages all SAAS Admin Clients               │
└─────────────────────────────────────────────────┘
                       │
      ┌────────────────┼────────────────┐
      │                │                │
      ▼                ▼                ▼
┌──────────┐    ┌──────────┐    ┌──────────┐
│  SAAS    │    │  SAAS    │    │  SAAS    │
│  ADMIN   │    │  ADMIN   │    │  ADMIN   │
│ CLIENT A │    │ CLIENT B │    │ CLIENT C │
└──────────┘    └──────────┘    └──────────┘
      │              │                │
  ┌───┼───┐      ┌───┼───┐       ┌───┼───┐
  │   │   │      │   │   │       │   │   │
  ▼   ▼   ▼      ▼   ▼   ▼       ▼   ▼   ▼
 User1 2  3     User4 5  6      User7 8  9
 (Standard     (Standard        (Standard
  Clients)      Clients)         Clients)
```

## Four Tenant Types

### 1. Super Admin (Platform Owner)
**Purpose:** Platform owner with unlimited access

**Capabilities:**
- Full control over all SAAS Admin Clients and Standard Clients
- Can create, modify, disable any account
- Access to all modules and features (unlimited)
- Also functions as their own SAAS Admin Client (dual role)
- Manage platform-wide settings
- Monitor all activity across all tenants

**Package:** "Super Admin Package"
- All features: Unlimited
- All modules: Enabled
- No restrictions

**Access:**
- Main domain: `https://prompt-machine.com`
- Can access all subdomains with override permissions

---

### 2. SAAS Admin Client (Tenant/Reseller)
**Purpose:** Organizations that resell or white-label Prompt Machine to their own customers

**Capabilities:**
- Own subdomain: `clientname.prompt-machine.com`
- Custom registration page for their Standard Clients
- Custom login page with their branding
- Manage their own Standard Clients (users)
- Configure monetization/pricing for their clients
- View analytics for their clients
- Limited by package assigned by Super Admin

**What They Have:**
- Own user database (their Standard Clients)
- Own subdomain
- Custom branding (logo, colors)
- Own client dashboard
- Client management interface
- Monetization settings (can charge their own clients)

**What They Control:**
- Registration process for their clients
- Package assignments for their clients
- Feature limits for their clients
- Branding and customization
- Support for their clients

**What They DON'T Control:**
- Cannot modify Super Admin settings
- Cannot access other SAAS Admin Clients' data
- Cannot exceed their own package limits
- Cannot modify platform core features

**Package:** "SAAS Admin Package"
- InstaVibe: 500 projects (configurable)
- Prompt Engineer: All features
- Marketplace: Enabled
- Analytics: Full access
- Team Management: 50 users
- Client Management: Enabled (NEW MODULE)
- Monetization Management: Enabled (NEW MODULE)

---

### 3. Standard Client (End User)
**Purpose:** End users who belong to a SAAS Admin Client

**Capabilities:**
- Register through SAAS Admin Client's subdomain
- Login through SAAS Admin Client's custom login
- Use features assigned by their SAAS Admin Client
- Limited by package assigned by SAAS Admin Client

**Package:** "Standard Client Package"
- InstaVibe: 10 projects (default)
- Prompt Engineer: Basic features
- Marketplace: View only
- Analytics: Own data only

---

### 4. Anonymous/Guest User (Unauthenticated)
**Purpose:** Visitors who haven't created an account yet

**Capabilities:**
- Browse public content
- View marketplace listings
- Try demo tools (limited)
- View public InstaVibe projects
- Read documentation
- Cannot create or modify anything
- Encouraged to register for full access

**What They Can Access:**
- Public marketplace
- Demo/sample tools
- Public gallery
- Marketing pages
- Documentation

**What They CANNOT Access:**
- Create projects
- Save work
- Access private content
- Use AI features (or very limited)
- View analytics

**Package:** "Anonymous Package"
- InstaVibe: 0 projects (view only)
- Prompt Engineer: View only, no generation
- Marketplace: Browse public listings only
- Analytics: None

**Purpose:**
- Marketing/conversion funnel
- Let users explore before registering
- Showcase platform capabilities
- Drive registrations

---

## Database Schema Changes

### 1. New Enum: `client_type`

```sql
CREATE TYPE client_type AS ENUM ('platform', 'saas_admin', 'standard');
```

- `platform`: Super Admin
- `saas_admin`: SAAS Admin Clients (tenants/resellers)
- `standard`: Standard Clients (end users)

### 2. Modify `clients` Table

```sql
ALTER TABLE clients
ADD COLUMN client_type client_type DEFAULT 'standard',
ADD COLUMN parent_client_id uuid REFERENCES clients(id) ON DELETE CASCADE,
ADD COLUMN subdomain varchar(100) UNIQUE,
ADD COLUMN branding_config jsonb DEFAULT '{}',
ADD COLUMN monetization_config jsonb DEFAULT '{}',
ADD COLUMN registration_settings jsonb DEFAULT '{}';

CREATE INDEX idx_clients_type ON clients(client_type);
CREATE INDEX idx_clients_parent ON clients(parent_client_id);
CREATE INDEX idx_clients_subdomain ON clients(subdomain);

-- Add constraint: standard clients must have parent
ALTER TABLE clients
ADD CONSTRAINT chk_standard_has_parent
CHECK (
  (client_type != 'standard') OR
  (client_type = 'standard' AND parent_client_id IS NOT NULL)
);

-- Add constraint: platform/saas_admin cannot have parent
ALTER TABLE clients
ADD CONSTRAINT chk_platform_no_parent
CHECK (
  (client_type = 'standard') OR
  (parent_client_id IS NULL)
);
```

### 3. New Field Descriptions

**`client_type`:**
- Determines the level of the tenant in hierarchy
- Controls which features/routes are accessible

**`parent_client_id`:**
- NULL for platform and saas_admin
- Points to saas_admin for standard clients
- Enforces hierarchy

**`subdomain`:**
- Unique subdomain for saas_admin clients
- Example: `acmecorp.prompt-machine.com`
- NULL for platform and standard

**`branding_config`:**
```json
{
  "logo_url": "https://...",
  "primary_color": "#1a73e8",
  "secondary_color": "#fbbc04",
  "company_name": "Acme Corp",
  "support_email": "support@acmecorp.com",
  "custom_css": "...",
  "favicon_url": "https://..."
}
```

**`monetization_config`:**
```json
{
  "enabled": true,
  "payment_processor": "stripe",
  "stripe_account_id": "acct_...",
  "pricing_model": "subscription",
  "currency": "USD",
  "default_trial_days": 14,
  "allowed_payment_methods": ["card", "paypal"]
}
```

**`registration_settings`:**
```json
{
  "public_registration": true,
  "email_domains_whitelist": ["acmecorp.com"],
  "require_approval": false,
  "default_package_id": "uuid",
  "welcome_email_template": "...",
  "terms_url": "https://acmecorp.com/terms",
  "privacy_url": "https://acmecorp.com/privacy"
}
```

---

## New Modules Required

### 1. Client Management Module
**For:** SAAS Admin Clients

**Features:**
- View all Standard Clients under them
- Create/invite new Standard Clients
- Assign packages to Standard Clients
- Enable/disable client accounts
- View client usage/analytics
- Manage client permissions

### 2. Monetization Management Module
**For:** SAAS Admin Clients

**Features:**
- Configure pricing for their clients
- Connect payment processor (Stripe)
- Create custom packages for their clients
- View revenue analytics
- Manage subscriptions
- Handle refunds/cancellations

---

## Four Default Packages

### Package 1: Super Admin Package

```json
{
  "name": "Super Admin",
  "slug": "super-admin",
  "description": "Platform owner with unlimited access to everything",
  "price_monthly": null,
  "price_yearly": null,
  "is_active": true,
  "is_default": false,
  "modules": [
    "instavibe",
    "prompt-engineer",
    "marketplace",
    "analytics",
    "team-management",
    "client-management",
    "monetization-management"
  ],
  "features": {
    "instavibe": {
      "project_limit": -1,
      "conversational_builder": true,
      "advanced_code_generation": true,
      "premium_templates": true,
      "seo_optimization": true
    },
    "prompt-engineer": {
      "expertise_limit": -1,
      "max_response_length": -1,
      "available_llms": ["all"],
      "custom_expertise": true,
      "advanced_fields": true
    },
    "marketplace": {
      "public_listings": -1,
      "custom_domains": true
    },
    "analytics": {
      "data_retention": -1,
      "export_reports": true
    },
    "team-management": {
      "team_members": -1,
      "role_management": true
    },
    "client-management": {
      "client_limit": -1,
      "bulk_operations": true,
      "advanced_analytics": true
    },
    "monetization-management": {
      "custom_pricing": true,
      "payment_processor_integration": true,
      "revenue_analytics": true
    }
  }
}
```

### Package 2: SAAS Admin Package

```json
{
  "name": "SAAS Admin",
  "slug": "saas-admin",
  "description": "For organizations that want to resell Prompt Machine to their own customers",
  "price_monthly": 299.00,
  "price_yearly": 2990.00,
  "is_active": true,
  "is_default": false,
  "modules": [
    "instavibe",
    "prompt-engineer",
    "marketplace",
    "analytics",
    "team-management",
    "client-management",
    "monetization-management"
  ],
  "features": {
    "instavibe": {
      "project_limit": 500,
      "conversational_builder": true,
      "advanced_code_generation": true,
      "premium_templates": true,
      "seo_optimization": true
    },
    "prompt-engineer": {
      "expertise_limit": 50,
      "max_response_length": 10000,
      "available_llms": ["gpt-3.5", "gpt-4", "claude-2", "claude-3"],
      "custom_expertise": true,
      "advanced_fields": true
    },
    "marketplace": {
      "public_listings": 100,
      "custom_domains": true
    },
    "analytics": {
      "data_retention": 365,
      "export_reports": true
    },
    "team-management": {
      "team_members": 50,
      "role_management": true
    },
    "client-management": {
      "client_limit": 1000,
      "bulk_operations": true,
      "advanced_analytics": true
    },
    "monetization-management": {
      "custom_pricing": true,
      "payment_processor_integration": true,
      "revenue_analytics": true
    }
  }
}
```

### Package 3: Standard Client Package

```json
{
  "name": "Standard Client",
  "slug": "standard-client",
  "description": "For end users - configured by their SAAS Admin",
  "price_monthly": 0.00,
  "price_yearly": 0.00,
  "is_active": true,
  "is_default": true,
  "modules": [
    "instavibe",
    "prompt-engineer",
    "marketplace"
  ],
  "features": {
    "instavibe": {
      "project_limit": 10,
      "conversational_builder": true,
      "advanced_code_generation": false,
      "premium_templates": false,
      "seo_optimization": false
    },
    "prompt-engineer": {
      "expertise_limit": 3,
      "max_response_length": 2000,
      "available_llms": ["gpt-3.5"],
      "custom_expertise": false,
      "advanced_fields": false
    },
    "marketplace": {
      "public_listings": 5,
      "custom_domains": false
    }
  }
}
```

### Package 4: Anonymous/Guest Package

```json
{
  "name": "Anonymous",
  "slug": "anonymous",
  "description": "For unauthenticated visitors - read-only access to public content",
  "price_monthly": 0.00,
  "price_yearly": 0.00,
  "is_active": true,
  "is_default": true,
  "modules": [
    "marketplace"
  ],
  "features": {
    "instavibe": {
      "project_limit": 0,
      "conversational_builder": false,
      "advanced_code_generation": false,
      "premium_templates": false,
      "seo_optimization": false,
      "view_public_projects": true
    },
    "prompt-engineer": {
      "expertise_limit": 0,
      "max_response_length": 0,
      "available_llms": [],
      "custom_expertise": false,
      "advanced_fields": false,
      "view_public_tools": true
    },
    "marketplace": {
      "public_listings": 0,
      "custom_domains": false,
      "browse_listings": true,
      "view_tool_details": true,
      "purchase_tools": false
    }
  }
}
```

**Usage:**
- Automatically assigned to all unauthenticated requests
- No user/client record created until registration
- Applied via middleware when `req.user` is null
- Serves as conversion funnel to drive registrations

**Implementation:**
```javascript
// Middleware to assign anonymous package
async function assignPackageContext(req, res, next) {
    if (!req.user) {
        // Unauthenticated - use anonymous package
        req.package = await getPackage({ slug: 'anonymous' });
        req.tenant_type = 'anonymous';
    } else {
        // Authenticated - get user's package
        req.package = await getUserPackage(req.user.id);
    }
    next();
}
```

---

## Subdomain Routing

### DNS Configuration
```
*.prompt-machine.com → Nginx server
```

### Nginx Configuration
```nginx
server {
    server_name ~^(?<subdomain>.+)\.prompt-machine\.com$;

    # Pass subdomain to application
    location / {
        proxy_set_header X-Subdomain $subdomain;
        proxy_pass http://localhost:8080;
    }
}

server {
    server_name prompt-machine.com www.prompt-machine.com;

    # Main platform (Super Admin + direct users)
    location / {
        proxy_set_header X-Subdomain "";
        proxy_pass http://localhost:8080;
    }
}
```

### Application Subdomain Handler
```javascript
// Middleware to identify tenant from subdomain
async function identifyTenant(req, res, next) {
    const subdomain = req.headers['x-subdomain'];

    if (!subdomain) {
        // Main platform domain
        req.tenant = await getClient({ client_type: 'platform' });
        req.tenant_type = 'platform';
    } else {
        // Look up SAAS Admin Client by subdomain
        req.tenant = await getClient({ subdomain, client_type: 'saas_admin' });

        if (!req.tenant) {
            return res.status(404).send('Tenant not found');
        }

        req.tenant_type = 'saas_admin';
    }

    next();
}
```

---

## Authentication Flow

### For Super Admin
1. Login at `https://prompt-machine.com/login`
2. Authenticated as super admin
3. Can access admin dashboard
4. Can also access SAAS Admin features for their own clients

### For SAAS Admin Client
1. Login at `https://clientname.prompt-machine.com/login`
2. Custom branded login page
3. Authenticated within their tenant context
4. Can only see their own clients and data

### For Standard Client
1. Register at `https://clientname.prompt-machine.com/register`
2. Automatically associated with that SAAS Admin Client
3. Login at `https://clientname.prompt-machine.com/login`
4. Can only access features allowed by their SAAS Admin

---

## Registration Flow

### Standard Client Registration on SAAS Admin Subdomain

```
User visits: https://acmecorp.prompt-machine.com/register

1. System identifies tenant from subdomain
2. Loads tenant's branding_config
3. Displays custom branded registration form
4. User submits registration

5. System creates:
   - New user record
   - New client record with:
     - client_type = 'standard'
     - parent_client_id = acmecorp's client_id
   - New client_package_subscription with default package

6. Send welcome email (using tenant's template)
7. Redirect to login or dashboard
```

---

## Tenant Isolation

### Database Level
```sql
-- All queries must filter by tenant hierarchy
-- Example: Get users for a SAAS Admin
SELECT u.*
FROM users u
JOIN clients c ON c.owner_id = u.id
WHERE c.parent_client_id = $saas_admin_client_id
  AND c.client_type = 'standard';
```

### Application Level
```javascript
// Middleware enforces tenant isolation
function enforceTenantIsolation(req, res, next) {
    // Super Admin: can access everything
    if (req.user.role === 'superadmin') {
        return next();
    }

    // SAAS Admin: can only access their own clients
    if (req.tenant_type === 'saas_admin') {
        req.query.parent_client_id = req.tenant.id;
    }

    // Standard Client: can only access own data
    if (req.tenant_type === 'standard') {
        req.query.client_id = req.user.default_client_id;
    }

    next();
}
```

---

## What Needs to Be Built

### Phase 1: Database Schema (Now)
- [ ] Create `client_type` enum
- [ ] Add columns to `clients` table
- [ ] Create 4 default packages (Super Admin, SAAS Admin, Standard Client, Anonymous)
- [ ] Migration scripts
- [ ] Anonymous package middleware

### Phase 2: Subdomain Routing (Week 1)
- [ ] Nginx wildcard configuration
- [ ] Subdomain identification middleware
- [ ] Tenant context injection

### Phase 3: Authentication & Registration (Week 2)
- [ ] Tenant-aware registration
- [ ] Custom branded registration pages
- [ ] Tenant-aware login
- [ ] Custom branded login pages

### Phase 4: Client Management Module (Week 3)
- [ ] Client list view for SAAS Admins
- [ ] Create/invite clients
- [ ] Assign packages
- [ ] Client analytics

### Phase 5: Monetization Management Module (Week 4)
- [ ] Stripe Connect integration
- [ ] Custom package creation for SAAS Admins
- [ ] Revenue dashboard
- [ ] Subscription management

### Phase 6: Super Admin Features (Week 5)
- [ ] Platform-wide analytics
- [ ] SAAS Admin Client management
- [ ] Dual-role functionality (Super Admin + SAAS Admin)
- [ ] Override permissions

---

## Super Admin Dual Role

The Super Admin is unique - they have TWO roles:

1. **As Super Admin:**
   - Manage all SAAS Admin Clients
   - Platform-wide settings
   - Full override access

2. **As SAAS Admin Client:**
   - Have their own subdomain (e.g., `platform.prompt-machine.com`)
   - Can have their own Standard Clients
   - Use SAAS Admin features for their clients

**Implementation:**
```javascript
// Super Admin user
{
  id: 'super-admin-user-id',
  role: 'superadmin',
  email: 'admin@prompt-machine.com'
}

// Super Admin's Platform Client
{
  id: 'platform-client-id',
  client_type: 'platform',
  name: 'Prompt Machine Platform',
  owner_id: 'super-admin-user-id'
}

// Super Admin's SAAS Admin Client
{
  id: 'platform-saas-client-id',
  client_type: 'saas_admin',
  parent_client_id: null,
  name: 'Prompt Machine',
  owner_id: 'super-admin-user-id',
  subdomain: 'platform'
}
```

---

## Security Considerations

1. **Tenant Isolation:**
   - All queries MUST filter by tenant
   - No cross-tenant data leakage

2. **Subdomain Validation:**
   - Validate subdomain exists
   - Check subdomain ownership

3. **Permission Checks:**
   - Super Admin: can access everything
   - SAAS Admin: can only access their clients
   - Standard Client: can only access own data

4. **API Keys:**
   - Scoped to tenant
   - Include tenant_id in key metadata

5. **Audit Logs:**
   - Log all cross-tenant access by Super Admin
   - Track client modifications

---

## Next Steps

1. ✅ Create this architecture document
2. ✅ Add Anonymous/Guest package (4th package)
3. ⏳ Get user approval
4. ⏳ Implement Phase 1 (Database Schema)
5. ⏳ Create 4 default packages
6. ⏳ Set up anonymous package middleware
7. ⏳ Test tenant hierarchy
8. ⏳ Begin Phase 2 (Subdomain routing)
