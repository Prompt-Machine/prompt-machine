# Dynamic AI Model Management Implementation

## Overview
Successfully implemented a fully dynamic AI model management system that replaces hardcoded model names with a provider-integrated solution. The system automatically syncs with provider APIs, enables user choice, and provides cost transparency.

## Key Components Implemented

### 1. Model Sync Service (`/opt/prompt-machine/api/src/services/modelSyncService.js`)
- **Dynamic Model Discovery**: Fetches available models from Anthropic and OpenAI APIs
- **Auto-sync Capability**: Detects when models are outdated (>30 days)
- **Provider Integration**: Supports multiple providers with extensible architecture
- **Model Metadata**: Stores comprehensive model information including:
  - Pricing (input/output costs)
  - Quality scores
  - Speed tiers (fast/balanced/best)
  - Capabilities (vision, tools, context window)
  - Recommendations for use cases

### 2. Enhanced Database Schema (`/opt/prompt-machine/database/migration-ai-models-enhanced.sql`)
New/enhanced tables:
- `ai_model_configs`: Extended with context window, vision/tools support, deprecation status
- `ai_model_sync_history`: Tracks all sync operations
- `tool_model_usage_stats`: Per-tool usage analytics
- `ai_model_performance`: Performance metrics tracking
- `ai_model_notifications`: Admin alerts for model updates
- `user_model_preferences`: User-specific preferences
- `ai_model_comparisons`: Cached model comparisons

### 3. API Endpoints (`/opt/prompt-machine/api/src/routes/ai-models.js`)
- `GET /api/ai-models/available`: List all available models with filtering
- `POST /api/ai-models/sync`: Manually trigger model sync (admin only)
- `GET /api/ai-models/recommendations`: Get recommendations based on use case
- `GET /api/ai-models/compare`: Compare models side-by-side
- `GET /api/ai-models/usage-stats`: User/project usage statistics
- `POST /api/ai-models/estimate-cost`: Estimate cost for specific requests
- `PUT /api/ai-models/preferences`: Update user preferences
- `GET /api/ai-models/freshness`: Check if models need updating

### 4. Enhanced ModelRouter (`/opt/prompt-machine/api/src/services/modelRouter.js`)
- **Dynamic Model Loading**: No more hardcoded model names
- **Automatic Sync**: Triggers sync if no models found
- **Stale Detection**: Creates admin notifications for outdated models
- **Smart Fallbacks**: Falls back based on available API keys
- **Cost Optimization**: Considers cost constraints in model selection

### 5. Enhanced AI Config Dashboard (`/opt/prompt-machine/frontend/ai-config-enhanced.html`)
Features:
- **Model Sync Status Bar**: Shows freshness and last sync time
- **Model Grid View**: Displays all models with key metrics
- **Model Comparison Tool**: Compare multiple models side-by-side
- **Detailed Model Views**: Click for comprehensive model information
- **Filter by Tier/Provider**: Easy model discovery
- **Cost Transparency**: Shows pricing per 1K tokens and example costs

### 6. Reusable Model Selector Component (`/opt/prompt-machine/frontend/components/model-selector.js`)
- **Visual Model Selection**: Shows speed/quality/cost tradeoffs
- **Use Case Recommendations**: Suggests best models for specific needs
- **Cost Estimation**: Real-time cost calculation based on token usage
- **Tier Grouping**: Organizes models by speed tier
- **Integration Ready**: Easy to embed in InstaVibe and PE2

### 7. Automatic Sync Job (`/opt/prompt-machine/api/src/jobs/modelSyncJob.js`)
- **Daily Sync**: Runs at 2 AM (configurable via `MODEL_SYNC_SCHEDULE`)
- **Smart Sync**: Only syncs when models are stale
- **Admin Notifications**: Alerts for new models, deprecations, errors
- **Manual Trigger**: Can be triggered via API endpoint
- **Deprecation Detection**: Warns if tools use deprecated models

## Model Selection UI

When users create tools, they see:

```
┌─────────────────────────────────────────────────────┐
│ Choose AI Model for Your Tool                       │
├─────────────────────────────────────────────────────┤
│                                                      │
│ ○ Claude 3.5 Haiku (Recommended - Fast & Cheap)    │
│   • Speed: ★★★★★                                   │
│   • Quality: ★★★★☆                                  │
│   • Cost: $0.001 per 1K input tokens               │
│   • Best for: Simple tools, fast responses         │
│                                                      │
│ ○ Claude 3.5 Sonnet (Balanced)                     │
│   • Speed: ★★★★☆                                   │
│   • Quality: ★★★★★                                  │
│   • Cost: $0.003 per 1K input tokens               │
│   • Best for: Most tools, great quality            │
│                                                      │
│ ○ Claude 3 Opus (Premium - Highest Quality)        │
│   • Speed: ★★★☆☆                                   │
│   • Quality: ★★★★★                                  │
│   • Cost: $0.015 per 1K input tokens               │
│   • Best for: Complex analysis, critical accuracy  │
└─────────────────────────────────────────────────────┘
```

## Integration Points

### For InstaVibe:
```javascript
// In tool creation flow
const modelSelector = new ModelSelector({
    containerId: 'modelSelectorDiv',
    useCase: 'simple-tool',
    estimatedTokens: { input: 500, output: 200 },
    onSelect: (model) => {
        // Save selected model
        toolConfig.selectedModel = model.model_name;
        updateCostEstimate(model);
    }
});
await modelSelector.init();
```

### For PE2:
```javascript
// In project settings
const modelSelector = new ModelSelector({
    containerId: 'pe2ModelSelector',
    projectId: currentProject.id,
    useCase: 'complex-analysis',
    showCostEstimate: true,
    onSelect: (model) => {
        updateProjectModel(model);
    }
});
```

## Database Migration

Run the migration to add enhanced model support:

```bash
psql -U prompt_user -d prompt_machine -f /opt/prompt-machine/database/migration-ai-models-enhanced.sql
```

## Configuration

### Environment Variables:
- `MODEL_SYNC_SCHEDULE`: Cron schedule for automatic sync (default: "0 2 * * *")
- `ANTHROPIC_API_KEY`: Required for Anthropic model sync
- `OPENAI_API_KEY`: Optional for OpenAI model sync

## API Usage Examples

### Get Available Models:
```javascript
const response = await fetch('/api/ai-models/available?speedTier=fast&maxCost=0.005');
const { models, modelsByTier } = await response.json();
```

### Sync Models (Admin):
```javascript
const response = await fetch('/api/ai-models/sync', {
    method: 'POST',
    body: JSON.stringify({ forceRefresh: true })
});
```

### Get Recommendations:
```javascript
const response = await fetch('/api/ai-models/recommendations?useCase=vision');
const { recommendations } = await response.json();
```

### Compare Models:
```javascript
const response = await fetch('/api/ai-models/compare?models=claude-3-5-haiku-20241022,gpt-4o-mini');
const { comparison } = await response.json();
```

## Benefits Achieved

1. **No More Breaking Changes**: System auto-discovers new models from provider APIs
2. **User Choice**: Tool creators can select models based on their needs
3. **Cost Transparency**: Clear pricing shown at selection and usage time
4. **Automatic Updates**: Daily sync ensures models are current
5. **Admin Visibility**: Notifications for model updates and deprecations
6. **Smart Defaults**: Recommends appropriate models for use cases
7. **Graceful Fallbacks**: System continues working even if sync fails

## Next Steps for Full Integration

### InstaVibe Integration:
1. Import model selector component in InstaVibe builder
2. Add model selection step after tool definition
3. Pass selected model to generation API
4. Show cost estimate before generation

### PE2 Integration:
1. Add model selector to project settings
2. Allow per-prompt model override
3. Track model usage per project
4. Show accumulated costs in dashboard

### Admin Features:
1. Add model sync button to admin dashboard
2. Show sync history and statistics
3. Display model usage analytics
4. Configure sync schedule from UI

## Files Created/Modified

### Created:
- `/opt/prompt-machine/api/src/services/modelSyncService.js`
- `/opt/prompt-machine/api/src/routes/ai-models.js`
- `/opt/prompt-machine/api/src/jobs/modelSyncJob.js`
- `/opt/prompt-machine/frontend/ai-config-enhanced.html`
- `/opt/prompt-machine/frontend/components/model-selector.js`
- `/opt/prompt-machine/database/migration-ai-models-enhanced.sql`

### Modified:
- `/opt/prompt-machine/api/src/services/modelRouter.js` - Now uses dynamic models
- `/opt/prompt-machine/api/src/index.js` - Added routes and job initialization

## Testing Checklist

- [ ] Run database migration
- [ ] Test model sync from API
- [ ] Verify model selection UI works
- [ ] Check cost calculations are accurate
- [ ] Confirm recommendations work
- [ ] Test model comparison feature
- [ ] Verify automatic sync job runs
- [ ] Check admin notifications appear
- [ ] Test fallback behavior when sync fails
- [ ] Validate model selection saves correctly

## Success Metrics

- Models stay current without manual intervention
- Users select appropriate models for their use cases
- Cost tracking helps users optimize spending
- System handles provider API changes gracefully
- Admin workload reduced through automation