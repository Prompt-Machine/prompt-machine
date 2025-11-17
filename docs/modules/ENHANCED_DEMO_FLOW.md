# Enhanced Demo Tool Builder - User Flow & Architecture

## Visual Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                      USER ENTRY POINTS                               │
└─────────────────────────────────────────────────────────────────────┘
                                 │
                 ┌───────────────┴────────────────┐
                 │                                 │
                 ▼                                 ▼
    ┌─────────────────────┐          ┌──────────────────────┐
    │  Dashboard Link     │          │  Tool Manager        │
    │  "Create New Tool"  │          │  "Edit with AI"      │
    └──────────┬──────────┘          └──────────┬───────────┘
               │                                 │
               │                                 │
               └────────┬────────────────────────┘
                        ▼
        ┌────────────────────────────────────────────┐
        │  /ai-prompt-engineer/enhanced-demo.html    │
        │                                            │
        │  Mode Detection:                           │
        │  • No params → CREATE MODE                 │
        │  • ?edit=ID  → EDIT MODE                   │
        └────────────────┬───────────────────────────┘
                         │
         ┌───────────────┴────────────────┐
         │                                 │
         ▼                                 ▼
┌─────────────────┐              ┌─────────────────┐
│  CREATE MODE    │              │   EDIT MODE     │
└────────┬────────┘              └────────┬────────┘
         │                                 │
         │                                 │
         │                        ┌────────▼────────┐
         │                        │ GET /tools/:id  │
         │                        │ Load tool data  │
         │                        └────────┬────────┘
         │                                 │
         │                        ┌────────▼────────┐
         │                        │ Pre-fill form   │
         │                        │ with tool data  │
         │                        └────────┬────────┘
         │                                 │
         └────────────┬────────────────────┘
                      ▼
         ┌────────────────────────────┐
         │  User fills/edits form:    │
         │  • Tool name               │
         │  • Description             │
         │  • Category                │
         │  • What tool should do     │
         │  • Advanced options        │
         └────────────┬───────────────┘
                      │
                      ▼
         ┌────────────────────────────┐
         │  Click "Generate Tool"     │
         │  or "Update & Regenerate"  │
         └────────────┬───────────────┘
                      │
                      ▼
         ┌────────────────────────────────────────┐
         │  STEP 1: AI ANALYSIS                   │
         │  POST /analyze-deep                    │
         │  • AI analyzes requirements            │
         │  • Determines architecture             │
         │  • Suggests fields                     │
         │  • Plans monetization strategy         │
         └────────────┬───────────────────────────┘
                      │
                      ▼
         ┌────────────────────────────────────────┐
         │  STEP 2: TOOL GENERATION               │
         │  POST /generate-layered                │
         │  • Creates project record              │
         │  • Generates multi-layered prompts     │
         │  • Creates field definitions           │
         │  • Sets up field choices               │
         │  • Configures monetization             │
         │  • Adds calculation rules (optional)   │
         └────────────┬───────────────────────────┘
                      │
                      ▼
         ┌────────────────────────────────────────┐
         │  STEP 3: COMPLETION                    │
         │  • Tool saved to database              │
         │  • Success modal displayed             │
         │  • Analytics logged                    │
         └────────────┬───────────────────────────┘
                      │
                      ▼
         ┌────────────────────────────────────────┐
         │  USER CHOICE:                          │
         │  ┌──────────────────────────────────┐  │
         │  │  View My Tools                   │  │
         │  │  → pe-tool-manager.html          │  │
         │  └──────────────────────────────────┘  │
         │  ┌──────────────────────────────────┐  │
         │  │  Create Another                  │  │
         │  │  → Reset form, stay on page      │  │
         │  └──────────────────────────────────┘  │
         │  ┌──────────────────────────────────┐  │
         │  │  Close                           │  │
         │  │  → Close modal, stay on page     │  │
         │  └──────────────────────────────────┘  │
         └────────────────────────────────────────┘
```

## Database Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     TOOL GENERATION                          │
│                  Database Operations                         │
└─────────────────────────────────────────────────────────────┘

1. CREATE PROJECT
   ┌────────────────────────────┐
   │  projects table            │
   │  • id (UUID)               │
   │  • user_id                 │
   │  • name                    │
   │  • slug                    │
   │  • description             │
   │  • prompt_system (master)  │
   │  • prompt_template         │
   │  • category                │
   │  • metadata (JSON)         │
   │    - enhanced_demo: true   │
   │    - architecture          │
   │    - userRequest           │
   └────────────────────────────┘

2. CREATE FIELDS
   ┌────────────────────────────┐
   │  project_fields table      │
   │  • id (UUID)               │
   │  • project_id              │
   │  • field_type              │
   │  • field_name              │
   │  • field_label             │
   │  • field_placeholder       │
   │  • field_description       │
   │  • field_required          │
   │  • sort_order              │
   │  • metadata (JSON)         │
   │    - weight                │
   │    - isPremium             │
   │    - monetizationValue     │
   └────────────────────────────┘

3. CREATE FIELD CHOICES (for select/radio/checkbox)
   ┌────────────────────────────┐
   │  project_choices table     │
   │  • id (UUID)               │
   │  • field_id                │
   │  • choice_value            │
   │  • choice_label            │
   │  • choice_weight           │
   │  • sort_order              │
   └────────────────────────────┘

4. CREATE LAYERED PROMPTS
   ┌────────────────────────────┐
   │  tool_prompts_layered      │
   │  • id (UUID)               │
   │  • project_id              │
   │  • layer_type              │
   │    - master                │
   │    - specialist            │
   │    - synthesis             │
   │  • layer_name              │
   │  • layer_order             │
   │  • prompt_text             │
   │  • system_context          │
   │  • model                   │
   │  • temperature             │
   │  • max_tokens              │
   │  • is_active               │
   └────────────────────────────┘

5. CREATE CALCULATION RULES (if enabled)
   ┌────────────────────────────┐
   │  calculation_rules table   │
   │  • id (UUID)               │
   │  • project_id              │
   │  • rule_name               │
   │  • rule_type (weighted)    │
   │  • base_score              │
   │  • score_ranges (JSON)     │
   │  • factor_weights (JSON)   │
   │  • is_active               │
   └────────────────────────────┘

6. CREATE FIELD PERMISSIONS (if monetization enabled)
   ┌────────────────────────────┐
   │  field_permissions table   │
   │  • id (UUID)               │
   │  • field_id                │
   │  • access_level (premium)  │
   │  • upgrade_prompt          │
   └────────────────────────────┘

7. LOG ANALYTICS
   ┌────────────────────────────┐
   │  ai_generation_logs table  │
   │  • id (UUID)               │
   │  • user_id                 │
   │  • project_id              │
   │  • operation_type          │
   │  • model_used              │
   │  • input_tokens            │
   │  • output_tokens           │
   │  • cost_estimate           │
   │  • success                 │
   └────────────────────────────┘
```

## API Endpoints Reference

### 1. Analyze Tool Request
```
POST /api/prompt-engineer/enhanced-demo/analyze-deep

Request:
{
  "description": "I need a tool that...",
  "complexity": "auto" | "single" | "multi-layered",
  "features": ["assessment", "monetization"],
  "monetization": true
}

Response:
{
  "success": true,
  "data": {
    "architecture": {
      "approach": "multi-layered",
      "layers": 3,
      "reasoning": "..."
    },
    "suggestedFields": [
      {
        "name": "field_name",
        "label": "Field Label",
        "type": "text",
        "placeholder": "...",
        "helpText": "...",
        "required": true,
        "weight": 50,
        "isPremium": false,
        "choices": [...] // for select/radio/checkbox
      }
    ],
    "calculationStrategy": {
      "type": "weighted",
      "factors": {...}
    }
  }
}
```

### 2. Generate Tool
```
POST /api/prompt-engineer/enhanced-demo/generate-layered

Request:
{
  "name": "My Tool Name",
  "description": "Short description",
  "architecture": {
    "approach": "multi-layered",
    "category": "business"
  },
  "fields": [...], // from analyze-deep response
  "enableCalculations": true,
  "enableMonetization": true
}

Response:
{
  "success": true,
  "data": {
    "id": "uuid",
    "name": "My Tool Name",
    "slug": "my-tool-name",
    "fields": [...],
    "created_at": "2025-10-18T12:00:00Z"
  }
}
```

### 3. Load Tool for Editing
```
GET /api/prompt-engineer/enhanced-demo/tools/:id

Response:
{
  "success": true,
  "data": {
    "tool": {
      "id": "uuid",
      "name": "Tool Name",
      "description": "...",
      "category": "business",
      "metadata": {
        "userRequest": "original description",
        "architecture": {...}
      },
      "layer_count": 3,
      "field_count": 5,
      "deployment_count": 1,
      "usage_count": 42
    }
  }
}
```

### 4. Get Statistics
```
GET /api/prompt-engineer/enhanced-demo/stats

Response:
{
  "success": true,
  "data": {
    "totalTools": 15,
    "deployments": 8,
    "avgLayers": "2.5",
    "optimizationScore": "87"
  }
}
```

## Frontend State Management

### Global Variables
```javascript
let isEditMode = false;      // true if ?edit=ID in URL
let editingToolId = null;    // tool ID being edited
```

### Key Functions

**Initialization**
- `checkEditMode()` - Detects URL parameters
- `loadToolForEditing(toolId)` - Fetches and populates data

**Form Interaction**
- `toggleAdvancedOptions()` - Show/hide advanced section
- `generateTool()` - Main generation workflow
- `cancelAndGoBack()` - Navigate to tool manager

**Progress & Feedback**
- `updateProgressStep(step)` - Updates visual indicators
- `showLoading(title, message)` - Display loading overlay
- `hideLoading()` - Hide loading overlay
- `showSuccessModal(data)` - Display success celebration
- `showError(message)` - Display error toast
- `createAnother()` - Reset form for new tool

## Security Features

### CSRF Protection
```javascript
// Automatically handled by /js/csrf-helper.js
// All POST/PUT/DELETE requests to /api/ include CSRF token
```

### Authentication
```javascript
// All API calls include JWT token:
headers: {
    'Authorization': `Bearer ${localStorage.getItem('token')}`
}
```

### Input Validation
1. Client-side validation before API calls
2. Server-side validation in API routes
3. SQL injection prevention via parameterized queries
4. XSS prevention via input sanitization

### Access Control
- Users can only edit their own tools
- Ownership verified on all update operations
- Tool data filtered by user_id

## Error Handling Strategy

### Client-Side Errors
```javascript
try {
    // Validate inputs
    if (!name) throw new Error('Name required');

    // Make API calls
    const response = await fetch(...);
    if (!response.ok) throw new Error('API failed');

    // Process response
    const data = await response.json();

} catch (error) {
    console.error('Error:', error);
    showError(error.message);
    // Re-enable buttons
    // Hide loading
}
```

### Server-Side Errors
```javascript
try {
    // Database operations
    await query('INSERT INTO ...');

    res.json({ success: true, data: {...} });

} catch (error) {
    logger.error('Generation failed:', error);
    res.status(500).json({
        error: 'Generation failed',
        message: 'User-friendly message'
    });
}
```

## Testing Scenarios

### Happy Path - Create Tool
1. Navigate to enhanced-demo.html
2. Fill in: "Marketing Campaign Planner"
3. Description: "Plan comprehensive marketing campaigns"
4. Category: "Business"
5. AI Description: "I need a tool that helps plan marketing campaigns with budget, timeline, channels, and target audience"
6. Click "Generate Tool with AI"
7. Watch progress: Analyzing → Generating → Complete
8. Success modal appears
9. Tool created with ~5 fields

### Happy Path - Edit Tool
1. Navigate to pe-tool-manager.html
2. Find existing tool
3. Click "Edit with AI"
4. Redirected to enhanced-demo.html?edit=TOOL_ID
5. Form pre-filled with existing data
6. Modify description: "...with ROI tracking"
7. Click "Update & Regenerate"
8. Tool regenerated with updates

### Error Scenarios
1. **Missing Name**: Error toast "Please enter a tool name"
2. **Missing Category**: Error toast "Please select a category"
3. **Missing AI Description**: Error toast "Please describe what your tool should do"
4. **Network Error**: Error toast "Failed to generate tool. Please try again."
5. **API Error**: Error toast with server message

### Edge Cases
1. **Very Long Description**: Handles up to API limits
2. **Special Characters in Name**: Sanitized for slug
3. **Duplicate Tool Name**: Server returns error
4. **Invalid Tool ID for Edit**: Redirects to tool manager
5. **Unauthorized Edit**: Server denies access

## Performance Considerations

### Loading Times
- Analysis: ~2-5 seconds (AI processing)
- Generation: ~3-8 seconds (AI + database)
- Total: ~5-13 seconds for complete tool

### Optimization
- Progress indicators keep user engaged
- Async operations don't block UI
- Form state preserved on errors
- Minimal re-renders during updates

### Resource Usage
- Frontend: Static HTML/CSS/JS (~32KB)
- API Calls: 2 requests per generation
- Database: 6-10 INSERT operations per tool
- AI Tokens: ~2000-4000 per generation

## Future Enhancements

### Potential Features
1. **Template Selection**: Choose from pre-built templates
2. **Field Drag-and-Drop**: Reorder fields visually
3. **Live Preview**: See tool UI while building
4. **Import/Export**: Share tool configurations
5. **Version History**: Track tool changes over time
6. **A/B Testing**: Compare prompt variations
7. **Batch Generation**: Create multiple tools at once
8. **AI Suggestions**: Real-time field recommendations

### Technical Improvements
1. **WebSocket Progress**: Real-time updates during generation
2. **Offline Support**: Service worker for offline access
3. **Form Auto-Save**: Prevent data loss
4. **Keyboard Shortcuts**: Power user features
5. **Accessibility**: ARIA labels, screen reader support
6. **i18n Support**: Multi-language interface

## Conclusion

The Enhanced Demo Tool Builder is now a **complete, production-ready system** that:

✅ Allows users to create AI tools by describing what they want
✅ Leverages AI to analyze requirements and generate optimal architecture
✅ Supports editing existing tools with full data pre-population
✅ Provides smooth UX with progress indicators and helpful feedback
✅ Handles errors gracefully with user-friendly messages
✅ Maintains security with CSRF protection and authentication
✅ Integrates seamlessly with existing Prompt Machine infrastructure

**No infinite loops. No broken links. Just working, production-quality software.**
