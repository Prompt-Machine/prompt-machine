# Four Default Packages - Quick Reference

**Date:** 2025-11-13
**Status:** Ready for Implementation

---

## Package Hierarchy

```
┌───────────────────────────────────────────┐
│  Package 1: SUPER ADMIN                   │
│  - Unlimited everything                   │
│  - Controls all SAAS Admins               │
└───────────────────────────────────────────┘
                    │
    ┌───────────────┴───────────────┐
    │                               │
    ▼                               ▼
┌──────────────────┐      ┌──────────────────┐
│  Package 2:      │      │  Package 2:      │
│  SAAS ADMIN      │      │  SAAS ADMIN      │
│  (Reseller A)    │      │  (Reseller B)    │
└──────────────────┘      └──────────────────┘
         │                         │
    ┌────┴────┐               ┌────┴────┐
    │         │               │         │
    ▼         ▼               ▼         ▼
┌────────┐ ┌────────┐    ┌────────┐ ┌────────┐
│ Pkg 3  │ │ Pkg 3  │    │ Pkg 3  │ │ Pkg 3  │
│Standard│ │Standard│    │Standard│ │Standard│
│Client  │ │Client  │    │Client  │ │Client  │
└────────┘ └────────┘    └────────┘ └────────┘

┌───────────────────────────────────────────┐
│  Package 4: ANONYMOUS                     │
│  - Unauthenticated visitors               │
│  - View-only public content               │
│  - Conversion funnel                      │
└───────────────────────────────────────────┘
```

---

## Package 1: Super Admin Package

**Assigned To:** Platform owner (YOU)
**Price:** N/A (internal)
**Purpose:** Full platform control + dual SAAS Admin role

### Access Level
- ✅ **Everything: Unlimited**
- ✅ All modules enabled
- ✅ All features unlocked
- ✅ Override all permissions

### Capabilities
- Manage all SAAS Admin Clients
- Create/disable any account type
- Platform-wide settings
- Access all subdomains
- View all analytics
- **Bonus:** Also functions as your own SAAS Admin client

### Modules
- ✅ InstaVibe (unlimited)
- ✅ Prompt Engineer (unlimited)
- ✅ Marketplace (unlimited)
- ✅ Analytics (unlimited)
- ✅ Team Management (unlimited)
- ✅ Client Management (unlimited)
- ✅ Monetization Management (unlimited)

### Features (All Unlimited)
```json
{
  "instavibe": {
    "project_limit": -1,
    "conversational_builder": true,
    "advanced_code_generation": true,
    "premium_templates": true,
    "seo_optimization": true
  },
  "prompt_engineer": {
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
  "team_management": {
    "team_members": -1,
    "role_management": true
  },
  "client_management": {
    "client_limit": -1,
    "bulk_operations": true,
    "advanced_analytics": true
  },
  "monetization_management": {
    "custom_pricing": true,
    "payment_processor_integration": true,
    "revenue_analytics": true
  }
}
```

---

## Package 2: SAAS Admin Package

**Assigned To:** Resellers/Organizations/Tenants
**Price:** $299/month or $2,990/year
**Purpose:** White-label resellers who manage their own clients

### Access Level
- ✅ All features enabled
- ⚠️ Limits apply (configurable by Super Admin)
- ✅ Own subdomain
- ✅ Own branding
- ✅ Manage their clients

### Capabilities
- Own subdomain: `clientname.prompt-machine.com`
- Custom branded login/registration
- Manage Standard Clients (users)
- Set pricing for their clients
- View their clients' analytics
- Cannot access other SAAS Admins' data
- Cannot exceed package limits

### What They Get
- Custom branding (logo, colors, CSS)
- Client management dashboard
- Monetization controls
- Revenue analytics
- Support system for their clients

### Modules
- ✅ InstaVibe (500 projects)
- ✅ Prompt Engineer (full features)
- ✅ Marketplace (100 listings)
- ✅ Analytics (365 days retention)
- ✅ Team Management (50 members)
- ✅ Client Management (1,000 clients)
- ✅ Monetization Management (full access)

### Features
```json
{
  "instavibe": {
    "project_limit": 500,
    "conversational_builder": true,
    "advanced_code_generation": true,
    "premium_templates": true,
    "seo_optimization": true
  },
  "prompt_engineer": {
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
  "team_management": {
    "team_members": 50,
    "role_management": true
  },
  "client_management": {
    "client_limit": 1000,
    "bulk_operations": true,
    "advanced_analytics": true
  },
  "monetization_management": {
    "custom_pricing": true,
    "payment_processor_integration": true,
    "revenue_analytics": true
  }
}
```

---

## Package 3: Standard Client Package

**Assigned To:** End users (belong to SAAS Admin)
**Price:** $0 (default) - SAAS Admin sets their own pricing
**Purpose:** Standard end users who use the platform

### Access Level
- ✅ Basic features
- ⚠️ Limited creation capabilities
- ❌ No admin features
- ❌ No client management

### Capabilities
- Register through SAAS Admin's subdomain
- See SAAS Admin's branding
- Create and manage own projects
- Use assigned features
- Limited by SAAS Admin's package assignment

### Modules
- ✅ InstaVibe (10 projects)
- ✅ Prompt Engineer (basic)
- ✅ Marketplace (view + 5 listings)

### Features
```json
{
  "instavibe": {
    "project_limit": 10,
    "conversational_builder": true,
    "advanced_code_generation": false,
    "premium_templates": false,
    "seo_optimization": false
  },
  "prompt_engineer": {
    "expertise_limit": 3,
    "max_response_length": 2000,
    "available_llms": ["gpt-3.5"],
    "custom_expertise": false,
    "advanced_fields": false
  },
  "marketplace": {
    "public_listings": 5,
    "custom_domains": false,
    "browse_listings": true,
    "view_tool_details": true
  }
}
```

---

## Package 4: Anonymous/Guest Package

**Assigned To:** All unauthenticated visitors
**Price:** Free
**Purpose:** Marketing funnel + public browsing

### Access Level
- ✅ View-only public content
- ❌ No creation
- ❌ No AI features
- ❌ No saving

### Capabilities
- Browse marketplace
- View public projects
- View demo tools
- Read documentation
- **CANNOT:**
  - Create anything
  - Save work
  - Use AI generation
  - Access private content

### Use Cases
1. **Marketing Funnel**
   - Let visitors explore before registering
   - Showcase platform capabilities
   - "Try before you buy"

2. **Public Content**
   - View public marketplace listings
   - Browse public InstaVibe projects
   - Read tool documentation

3. **Conversion Driver**
   - Clear CTAs to register
   - Show what's available after registration
   - Limit features to encourage signup

### Modules
- ✅ Marketplace (browse only)
- ⚠️ InstaVibe (view only)
- ⚠️ Prompt Engineer (view only)

### Features
```json
{
  "instavibe": {
    "project_limit": 0,
    "conversational_builder": false,
    "advanced_code_generation": false,
    "premium_templates": false,
    "seo_optimization": false,
    "view_public_projects": true
  },
  "prompt_engineer": {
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
```

### Implementation
```javascript
// Middleware automatically assigns anonymous package
async function assignPackageContext(req, res, next) {
    if (!req.user) {
        // Unauthenticated visitor
        req.package = await getPackage({ slug: 'anonymous' });
        req.tenant_type = 'anonymous';
        req.features = anonymousFeatures;
    } else {
        // Authenticated user
        req.package = await getUserPackage(req.user.id);
        req.tenant_type = await getTenantType(req.user);
        req.features = await getUserFeatures(req.user.id);
    }
    next();
}
```

---

## Package Comparison Table

| Feature | Super Admin | SAAS Admin | Standard Client | Anonymous |
|---------|-------------|------------|-----------------|-----------|
| **InstaVibe Projects** | Unlimited | 500 | 10 | 0 (view only) |
| **Prompt Engineer Expertise** | Unlimited | 50 | 3 | 0 (view only) |
| **Marketplace Listings** | Unlimited | 100 | 5 | 0 (browse only) |
| **Team Members** | Unlimited | 50 | 0 | 0 |
| **Client Management** | ✅ Yes | ✅ Yes | ❌ No | ❌ No |
| **Monetization Control** | ✅ Yes | ✅ Yes | ❌ No | ❌ No |
| **Custom Subdomain** | ✅ Yes | ✅ Yes | ❌ No | ❌ No |
| **Custom Branding** | ✅ Yes | ✅ Yes | ❌ No | ❌ No |
| **Advanced Features** | ✅ All | ✅ Most | ⚠️ Basic | ❌ None |
| **Analytics** | ✅ All | ✅ Own + Clients | ⚠️ Own only | ❌ None |
| **Price** | N/A | $299/mo | $0+ | Free |

---

## Authentication States

### 1. Unauthenticated (No Login)
→ **Automatically gets Package 4 (Anonymous)**
- Can browse public content
- See "Register" / "Login" prompts
- Limited to view-only

### 2. Authenticated as Standard Client
→ **Gets Package 3 (Standard Client)**
- Assigned by their SAAS Admin
- Full CRUD on own data
- Limited by package features

### 3. Authenticated as SAAS Admin
→ **Gets Package 2 (SAAS Admin)**
- Manages their clients
- Own subdomain
- Custom branding

### 4. Authenticated as Super Admin
→ **Gets Package 1 (Super Admin)**
- Full platform access
- Also acts as SAAS Admin for own clients
- Override all permissions

---

## Registration Flow by Package

### Anonymous → Standard Client
```
1. Visit SAAS Admin subdomain: acmecorp.prompt-machine.com
2. Click "Register"
3. Fill out form (SAAS Admin's branded page)
4. Create account
5. Automatically assigned Package 3 (Standard Client)
6. Associated with acmecorp as parent_client_id
7. Login with full features
```

### Super Admin Creating SAAS Admin
```
1. Login as Super Admin
2. Go to "SAAS Admin Clients" management
3. Click "Create New SAAS Admin"
4. Fill out form:
   - Company name
   - Subdomain
   - Contact email
   - Package limits (can customize)
5. System creates:
   - SAAS Admin user account
   - Client record with client_type='saas_admin'
   - Assigns Package 2
   - Sets up subdomain
6. Send welcome email with setup instructions
```

---

## Next Steps

**Ready to implement?**

1. ✅ Architecture designed
2. ✅ 4 packages defined
3. ⏳ Waiting for your approval
4. ⏳ Implement Phase 1 (database migrations)
5. ⏳ Create the 4 packages in database
6. ⏳ Set up anonymous middleware
7. ⏳ Test the hierarchy

**Estimated Time for Phase 1:** ~1 hour

**Questions to Confirm:**

1. **Approve these 4 packages?**
2. **Approve pricing?**
   - SAAS Admin: $299/month
   - Standard Client: $0 (SAAS Admin sets own pricing)
   - Anonymous: Free
3. **Approve feature limits?**
4. **Ready to proceed with implementation?**
