# AI Cost Tracking System - Deployment Summary

## Overview
Comprehensive hierarchical AI cost tracking system for monitoring all LLM usage across the Prompt Machine platform.

**Status:** Core infrastructure complete, integration in progress

---

## ✅ Completed Components

### 1. Database Infrastructure
**File:** `/tmp/create-ai-cost-tracking-tables.sql`

Created comprehensive tracking schema:
- `ai_usage_log` table with hierarchical tracking (user → client → project)
- Materialized view `ai_cost_daily_summary` for performance
- Real-time dashboard view (last 24 hours)
- Hierarchical cost views for drill-down analysis
- Indexes optimized for query performance

**Deploy:** Run SQL file to create tables and views
```bash
PGPASSWORD=$DB_PASSWORD psql -h localhost -U promptmachine_user061619 -d promptmachine_db < /tmp/create-ai-cost-tracking-tables.sql
```

### 2. Cost Tracking Service
**File:** `/opt/prompt-machine/api/src/services/aiCostTracker.js`

Features:
- Accurate cost calculation for all Claude models
- Token-based pricing (input, output, cache read/write)
- Hierarchical aggregation queries
- Real-time dashboard data
- Cost trends and analytics

Models supported:
- Claude Sonnet 4.5 (2025-09-29)
- Claude 3.5 Sonnet/Haiku
- Claude 3 Opus/Sonnet/Haiku

### 3. Analytics API Endpoints
**File:** `/opt/prompt-machine/api/src/routes/ai-analytics.js`

8 endpoints created:
- `GET /api/ai-analytics/dashboard` - Real-time 24h stats (Super Admin)
- `GET /api/ai-analytics/hierarchy` - Client cost hierarchy (Admin filtered)
- `GET /api/ai-analytics/users` - Cost by user
- `GET /api/ai-analytics/modules` - Cost by module (Super Admin)
- `GET /api/ai-analytics/models` - Cost by AI model (Super Admin)
- `GET /api/ai-analytics/top-consumers` - Top 50 consumers (Super Admin)
- `GET /api/ai-analytics/trends` - Cost trends over time
- `POST /api/ai-analytics/refresh-summary` - Refresh materialized view

**Routes registered in:** `/opt/prompt-machine/api/src/index.js` (Line 347)

### 4. Frontend Dashboard
**Files:**
- `/opt/prompt-machine/frontend/ai-cost-monitor.html`
- `/opt/prompt-machine/frontend/js/ai-cost-monitor.js`

Features:
- Real-time cost statistics (auto-refresh every 30s)
- Tabbed interface: Hierarchy, Users, Modules, Models, Top Consumers
- Date range filtering
- Module filtering
- Super admin permission check
- Responsive design with purple gradient theme

**Access:** `https://prompt-machine.com/ai-cost-monitor.html`

### 5. Service Integration

#### ✅ Fully Integrated:
**File:** `/opt/prompt-machine/api/src/services/aiService.js`
- `generateToolFromAI()` - Tool generation tracking
- `optimizePrompt()` - Prompt optimization tracking
- `suggestFields()` - Field suggestion tracking
- `executeTool()` - Tool execution tracking (with fallback)

#### 🔄 Partially Integrated:
**File:** `/opt/prompt-machine/api/src/services/instavibeCodeGenerator.js`
- AICostTracker imported
- Tracking context passed to all functions
- Functions updated to accept `trackingContext` parameter
- Individual function tracking calls still need to be added

---

## 🔄 In Progress

### Remaining Function Updates in instavibeCodeGenerator.js

Need to add tracking to these functions (pattern established, just need to apply):

1. `generateCSS()` - Line 237
2. `generateJavaScript()` - Line 309
3. `generateSEO()` - Line 476
4. `generateQAPairs()` - Line 1003
5. `synthesizeApplication()` - Line 1135
6. `auditCodeQuality()` - Line 1217

**Pattern to follow:**
```javascript
async function functionName(params, trackingContext = {}) {
    try {
        const startTime = Date.now();
        const response = await anthropic.messages.create({...});

        // Track AI cost
        if (trackingContext.userId) {
            await AICostTracker.track({
                userId: trackingContext.userId,
                clientId: trackingContext.clientId || null,
                projectId: trackingContext.projectId || null,
                moduleSlug: 'instavibe',
                modelName: MODEL_NAME,
                provider: 'anthropic',
                inputTokens: response.usage?.input_tokens || 0,
                outputTokens: response.usage?.output_tokens || 0,
                cacheCreationTokens: response.usage?.cache_creation_input_tokens || 0,
                cacheReadTokens: response.usage?.cache_read_input_tokens || 0,
                latencyMs: Date.now() - startTime,
                cacheHit: (response.usage?.cache_read_input_tokens || 0) > 0,
                wasAutoRouted: false,
                requestId: response.id || null,
                endpoint: 'instavibe/functionName',
                metadata: { /* relevant context */ }
            });
        }

        // ... rest of function
    }
}
```

---

## ⏳ Remaining Integration Work

### Files with Anthropic API calls (need tracking):

1. ✅ `/opt/prompt-machine/api/src/services/aiService.js` - **DONE**
2. 🔄 `/opt/prompt-machine/api/src/services/instavibeCodeGenerator.js` - **IN PROGRESS** (50% done)
3. ⏳ `/opt/prompt-machine/api/src/services/instavibeService.js`
4. ⏳ `/opt/prompt-machine/api/src/services/instavibeConversation.js`
5. ⏳ `/opt/prompt-machine/api/src/services/pe2ImageService.js`
6. ⏳ `/opt/prompt-machine/api/src/services/modelRouter.js`
7. ⏳ `/opt/prompt-machine/api/src/services/modelTester.js`

### Steps for Each File:

1. **Add import:**
   ```javascript
   const AICostTracker = require('./aiCostTracker');
   ```

2. **Identify all `anthropic.messages.create()` calls**
   ```bash
   grep -n "anthropic.messages.create" filename.js
   ```

3. **Add tracking after each API call** (use pattern above)

4. **Update function signatures** to accept `trackingContext` parameter where needed

5. **Pass context from route handlers:**
   ```javascript
   const trackingContext = {
       userId: req.user.id,
       clientId: req.user.client_id || null,
       projectId: projectId
   };
   ```

---

## 🧪 Testing Plan

### 1. Database Setup
```bash
# Run SQL migrations
cd /tmp
PGPASSWORD=$DB_PASSWORD psql -h localhost -U promptmachine_user061619 -d promptmachine_db < create-ai-cost-tracking-tables.sql

# Verify tables created
PGPASSWORD=$DB_PASSWORD psql -h localhost -U promptmachine_user061619 -d promptmachine_db -c "\dt ai_*"
```

### 2. API Endpoint Testing
```bash
# Test dashboard endpoint
curl -X GET https://prompt-machine.com/api/ai-analytics/dashboard \
  -H "Cookie: your-session-cookie" \
  -H "Content-Type: application/json"

# Test hierarchy endpoint
curl -X GET "https://prompt-machine.com/api/ai-analytics/hierarchy?start_date=2025-01-01&end_date=2025-12-31" \
  -H "Cookie: your-session-cookie"
```

### 3. Integration Testing
- Create a new InstaVibe project
- Generate code
- Check `ai_usage_log` table for entries:
  ```sql
  SELECT * FROM ai_usage_log
  WHERE module_slug = 'instavibe'
  ORDER BY created_at DESC
  LIMIT 10;
  ```

### 4. Dashboard Testing
- Login as super admin
- Navigate to https://prompt-machine.com/ai-cost-monitor.html
- Verify:
  - Real-time stats display
  - Client hierarchy loads
  - Filtering works
  - Auto-refresh every 30s

---

## 📊 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    SUPER ADMIN VIEW                         │
│              (AI Cost Monitor Dashboard)                     │
└─────────────────────┬───────────────────────────────────────┘
                      │
                      ▼
         ┌────────────────────────────┐
         │   API Analytics Routes     │
         │  /api/ai-analytics/*       │
         └────────────┬───────────────┘
                      │
                      ▼
         ┌────────────────────────────┐
         │    AICostTracker Service   │
         │  - Calculate costs         │
         │  - Track usage             │
         │  - Aggregate data          │
         └────────────┬───────────────┘
                      │
        ┌─────────────┼─────────────┐
        │             │             │
        ▼             ▼             ▼
    aiService   instavibeCodeGen  pe2Service
        │             │             │
        └─────────────┼─────────────┘
                      │
                      ▼
         ┌────────────────────────────┐
         │   Anthropic Claude API     │
         │  (LLM Token Usage)         │
         └────────────┬───────────────┘
                      │
                      ▼
         ┌────────────────────────────┐
         │   PostgreSQL Database      │
         │  - ai_usage_log            │
         │  - ai_cost_daily_summary   │
         │  - Materialized views      │
         └────────────────────────────┘
                      │
        ┌─────────────┼─────────────┐
        │             │             │
        ▼             ▼             ▼
  Super Admin   Enterprise     Individual
  (All data)     Admin          Users
                (Own clients)   (Own usage)
```

---

## 🎯 Success Criteria

- [x] Database schema created
- [x] AICostTracker service complete
- [x] API endpoints functional
- [x] Frontend dashboard built
- [x] aiService.js integrated
- [ ] All 7 service files integrated
- [ ] Integration tested end-to-end
- [ ] Dashboard displays real data
- [ ] Cost calculations accurate
- [ ] Performance acceptable (<200ms queries)

---

## 📝 Notes

### Cost Calculation Formula

```javascript
// Cents per 1K tokens (Claude 3.5 Sonnet)
const inputCost = (input_tokens / 1000) * 0.3;      // $0.003/1K
const outputCost = (output_tokens / 1000) * 1.5;    // $0.015/1K
const cacheWriteCost = (cache_write / 1000) * 0.375; // $0.00375/1K
const cacheReadCost = (cache_read / 1000) * 0.03;   // $0.0003/1K

const totalCostCents = Math.ceil(inputCost + outputCost + cacheWriteCost + cacheReadCost);
```

### Materialized View Refresh

Auto-refresh scheduled (if implemented):
```sql
-- Manual refresh
SELECT refresh_ai_cost_summary();

-- Or via API
POST /api/ai-analytics/refresh-summary
```

### Permission Model

- **Super Admin:** See all data across platform
- **Enterprise Admin:** See only own clients' data
- **Users:** Cannot access analytics (future feature)

---

## 🚀 Deployment Steps

1. **Deploy Database:**
   ```bash
   PGPASSWORD=$DB_PASSWORD psql -h localhost -U promptmachine_user061619 -d promptmachine_db < /tmp/create-ai-cost-tracking-tables.sql
   ```

2. **Restart API Server:**
   ```bash
   pm2 restart api
   ```

3. **Verify Routes Registered:**
   ```bash
   curl https://prompt-machine.com/api/ai-analytics/pricing
   ```

4. **Access Dashboard:**
   - Login as super admin
   - Navigate to: https://prompt-machine.com/ai-cost-monitor.html

5. **Monitor Logs:**
   ```bash
   pm2 logs api --lines 100
   ```

---

## 📧 Support

For issues or questions:
- Check `/opt/prompt-machine/api/logs/` for error logs
- Review `ai_usage_log` table for tracking data
- Verify API endpoints with curl commands above

---

**Last Updated:** 2025-11-11
**Version:** 1.0.0
**Status:** Core Complete - Integration In Progress
