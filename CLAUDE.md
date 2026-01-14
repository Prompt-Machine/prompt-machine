# Prompt Machine Development Guide

This document provides essential context for Claude when working on this codebase.

## Project Overview

Prompt Machine is a multi-tenant SAAS platform for AI-powered tool creation. Users can build, deploy, and monetize custom AI tools without coding.

**Version:** 4.4.0 (Express 5.x Migration)
**Tech Stack:** Node.js/Express backend, PostgreSQL database, vanilla JavaScript frontend

## Directory Structure

```
/opt/prompt-machine/
├── api/src/                 # Backend API
│   ├── config/              # Database, email, AI settings
│   ├── middleware/          # Auth, CSRF, rate limiting, capabilities
│   ├── routes/              # API endpoints
│   ├── services/            # Business logic
│   │   └── capabilities/    # Capability system (NEW in 4.1.0)
│   └── utils/               # Helpers
├── frontend/                # Static frontend files
│   ├── components/          # Reusable JS components
│   ├── js/                  # Shared JavaScript
│   ├── pe2/                 # Prompt Engineer v2 pages
│   ├── pe25/                # Prompt Engineer 2.5 pages
│   └── instavibe/           # InstaVibe pages
├── database/migrations/     # SQL migrations (run in order)
└── deployed-tools/          # User-deployed tools
```

## Capability System (v4.1.0)

The Capability System enables PE 2.5 AI to request server-side capabilities when building tools.

### Architecture

```
PE 2.5 AI ──> /api/capabilities/request ──> Request Handler
                                                   │
                    ┌──────────────────────────────┼──────────────────────────────┐
                    ▼                              ▼                              ▼
              Risk Engine                   Auto-Approver                  Condition Checker
                    │                              │                              │
                    └──────────────────────────────┼──────────────────────────────┘
                                                   ▼
                                            Provisioner
                                                   │
                                                   ▼
                                         Capability Handlers
                                    (dns, smtp, storage, ai, db, etc.)
```

### Key Files

| File | Purpose |
|------|---------|
| `api/src/routes/capabilities.js` | API endpoints for capability operations |
| `api/src/middleware/capability.js` | Auth, rate limiting, usage tracking middleware |
| `api/src/services/capabilities/index.js` | Main service orchestrator |
| `api/src/services/capabilities/catalogService.js` | Capability catalog queries |
| `api/src/services/capabilities/riskEngine.js` | Risk level assessment |
| `api/src/services/capabilities/autoApprover.js` | Auto-approval logic |
| `api/src/services/capabilities/conditionChecker.js` | Condition verification |
| `api/src/services/capabilities/usageTracker.js` | Usage & rate limiting |
| `api/src/services/capabilities/provisionerService.js` | Resource provisioning |
| `api/src/services/capabilities/requestHandler.js` | Protocol handler |
| `api/src/services/capabilities/handlers/*.js` | Capability executors |

### Database Tables

```sql
capability_categories    -- 17 categories
capabilities            -- 190 capabilities with risk levels
tool_capabilities       -- Granted capabilities per tool
capability_requests     -- Pending approval requests
tool_endpoints          -- Dynamic API endpoints
tool_data_tables        -- Custom database tables
tool_documents          -- Document storage
domain_verifications    -- SMTP domain verification
capability_usage        -- Usage tracking
capability_audit_log    -- Audit trail
```

### Risk Levels

| Level | Auto-Approve | Examples |
|-------|--------------|----------|
| low | Yes (immediate) | DNS lookups, validation, hashing |
| medium | Conditional | Storage, database, AI generation |
| high | Manual review | Email sending, payments, webhooks |

### Capability Categories

1. **storage** - Document/file storage
2. **dns** - DNS lookups (MX, A, TXT, etc.)
3. **smtp** - SMTP testing, email validation
4. **ai** - AI text generation
5. **process** - PDF, image processing
6. **comm** - Webhooks, notifications
7. **schedule** - Cron jobs
8. **user** - User preferences
9. **validate** - Input validation
10. **security** - Hashing, encryption, JWT
11. **reputation** - Email reputation
12. **payment** - Stripe, PayPal, Square
13. **integrate** - External APIs
14. **realtime** - WebSocket/SSE
15. **tool** - Tool metadata
16. **db** - Custom database tables
17. **api** - Dynamic endpoints

### PE 2.5 Integration

The AI can request capabilities using special actions:

```javascript
// In PE 2.5 chat, AI outputs:
{
  "action": "request_capability",
  "data": {
    "capability": "db.table.create",
    "justification": "Need to store user tasks"
  }
}

// Or query available capabilities:
{
  "action": "query_capabilities",
  "data": {
    "type": "category",
    "category": "db"
  }
}
```

### API Endpoints

```
GET  /api/capabilities              # Get full catalog
GET  /api/capabilities/stats        # Statistics
GET  /api/capabilities/search?q=    # Search capabilities
GET  /api/capabilities/protocol     # Protocol docs
POST /api/capabilities/request      # Main AI endpoint
GET  /api/capabilities/tool/:id     # Tool capabilities
POST /api/capabilities/tool/:id/request   # Request capability
POST /api/capabilities/tool/:id/execute   # Execute capability
DELETE /api/capabilities/tool/:id/:key    # Revoke capability
GET  /api/capabilities/usage        # Usage stats
POST /api/capabilities/verify-domain      # Start domain verification
POST /api/capabilities/check-domain       # Check verification

# Admin only
GET  /api/capabilities/admin/pending     # Pending approvals
POST /api/capabilities/admin/approve     # Approve request
POST /api/capabilities/admin/deny        # Deny request
GET  /api/capabilities/admin/audit       # Audit log
```

## Authentication

Uses JWT tokens. Middleware at `api/src/middleware/auth.js`:

```javascript
const { authenticate, authorize } = require('../middleware/auth');
const requireAdmin = authorize(['admin', 'superadmin']);

// Usage:
router.get('/endpoint', authenticate, handler);
router.post('/admin-only', authenticate, requireAdmin, handler);
```

## CSRF Protection

All mutations require CSRF tokens. Frontend includes:
```html
<script src="/js/csrf-helper.js"></script>
```

The helper adds tokens to all POST/PUT/DELETE requests.

## Database

PostgreSQL connection via pool at `api/src/config/database.js`:

```javascript
const pool = require('../config/database');
const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
```

Remote DB: `mtlsql.llnet-inc.ca`

## PM2 Process Management

```bash
pm2 list                    # Show processes
pm2 restart prompt-machine-api   # Restart API
pm2 logs prompt-machine-api      # View logs
```

## Common Patterns

### Route Handler
```javascript
router.get('/endpoint', authenticate, async (req, res) => {
  try {
    const result = await someService.doThing();
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: 'Failed to do thing' });
  }
});
```

### Service Pattern
```javascript
class SomeService {
  async doThing(params, context) {
    // context usually has: userId, userTier, toolId
    return result;
  }
}
module.exports = new SomeService();
```

## Testing Locally

```bash
# Get admin JWT token
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo-admin@prompt-machine.com","password":"demo123"}'

# Use token in requests
curl http://localhost:3001/api/capabilities \
  -H "Authorization: Bearer $TOKEN"
```

## Version History

- **4.4.0** (2026-01-14) - Express 5.x Migration: Resolves Dependabot vulnerabilities
- **4.3.1** (2026-01-14) - A/B Test UX: Slide panel, task monitors, XSS security fix
- **4.3.0** (2026-01-10) - Public Directory & Module Pages
- **4.2.0** (2026-01-05) - Maintenance Tools & Deletion Fixes
- **4.1.0** (2025-12-26) - Capability Core: Full capability system
- **4.0.1** (2025-12-25) - Security fixes
- **4.0.0** (2024-11-11) - Vibe Coder: Initial v4 with RBAC
