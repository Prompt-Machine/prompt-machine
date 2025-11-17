# ARCHITECTURE: Prompt Engineer v3.5.0 Enhanced Demo Landing & Tool Manager

## Executive Summary

This document defines the complete architecture for the **Prompt Engineer v3.5.0 Enhanced Demo Landing Page and Tool Management System**. The system provides:

1. **Welcoming Landing Page** - Entry point showcasing PE v3.5.0 capabilities
2. **Advanced Tool Manager** - CRUD interface for managing PE v3.5.0 tools with multi-layered prompts
3. **Seamless Integration** - Full integration with existing Prompt Machine v4.0.1 infrastructure

---

## 1. SYSTEM OVERVIEW

### 1.1 Current State Analysis

**Existing Assets:**
- `/opt/prompt-machine/frontend/ai-prompt-engineer/enhanced-demo.html` - Tool creation interface (COMPLETE)
- `/opt/prompt-machine/api/src/routes/enhanced-demo.js` - Backend API routes (COMPLETE)
- Database tables: `tool_prompts_layered`, `field_permissions`, `ai_optimization_metrics`, etc.
- Deployment service: `deploymentService.js` for subdomain deployment

**Missing Components:**
- Landing page for PE v3.5.0 module entry point
- Tool management interface for existing PE v3.5.0 tools
- Tool editing interface with multi-layered prompt support

### 1.2 User Journey

```
┌─────────────────────────────────────────────────────────────┐
│                     USER JOURNEY FLOW                        │
└─────────────────────────────────────────────────────────────┘

1. Dashboard → AI Prompt Engineer Module Card (Click)
                ↓
2. AI Prompt Engineer Index (/ai-prompt-engineer/index.html)
   - Shows multiple builder options
   - User clicks "PM-Enhanced-Demo v3.5.0" card
                ↓
3. *** NEW: PE v3.5.0 Landing Page *** (/ai-prompt-engineer/pe-landing.html)
   - Hero section with module overview
   - Video tutorial section
   - Three action cards:
     [Create New Tool] → enhanced-demo.html (existing)
     [Manage My Tools] → tool-manager-pe.html (NEW)
     [View Templates] → templates-pe.html (future)
                ↓
4a. Create New Tool Path:
    enhanced-demo.html → AI Analysis → Generate → Success
                ↓
4b. Manage Tools Path:
    tool-manager-pe.html → View/Edit/Deploy/Delete tools
                ↓
5. Tool Editor (/ai-prompt-engineer/tool-editor-pe.html)
   - Edit tool details
   - Modify multi-layered prompts
   - Adjust field configurations
   - Test tool execution
   - Deploy/Undeploy
```

---

## 2. LANDING PAGE ARCHITECTURE

### 2.1 Page Structure

**File:** `/opt/prompt-machine/frontend/ai-prompt-engineer/pe-landing.html`

**Purpose:** Welcome users to PE v3.5.0 and provide clear navigation to key features

**Components:**

```html
┌─────────────────────────────────────────────────────┐
│                    HEADER (global)                   │
├─────────────────────────────────────────────────────┤
│                  BREADCRUMB (global)                 │
├─────────────────────────────────────────────────────┤
│                                                      │
│  HERO SECTION                                        │
│  ┌────────────────────────────────────────────────┐ │
│  │ • Gradient background (purple)                 │ │
│  │ • PM-Enhanced-Demo v3.5.0 badge               │ │
│  │ • Tagline: "Revolutionary AI Tool Generation" │ │
│  │ • Brief description of capabilities            │ │
│  │ • CTA: "Get Started" (scroll to actions)      │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  CAPABILITIES SHOWCASE                               │
│  ┌────────────────────────────────────────────────┐ │
│  │ Grid of 6 capability cards:                    │ │
│  │ • Multi-Layered Prompts                       │ │
│  │ • Self-Optimization                           │ │
│  │ • Field Monetization                          │ │
│  │ • Assessment Tools                            │ │
│  │ • Advanced Analytics                          │ │
│  │ • A/B Testing                                 │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  VIDEO TUTORIAL SECTION                              │
│  ┌────────────────────────────────────────────────┐ │
│  │ • Embedded video or placeholder                │ │
│  │ • Title: "5-Minute Introduction to PE v3.5.0" │ │
│  │ • Duration: ~5 minutes                        │ │
│  │ • Topics covered list                         │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  ACTION CARDS (Main CTAs)                            │
│  ┌──────────┬──────────┬──────────┐                 │
│  │  Create  │  Manage  │  Watch   │                 │
│  │  New     │  My      │  Video   │                 │
│  │  Tool    │  Tools   │ Tutorial │                 │
│  │          │          │          │                 │
│  │ [Button] │ [Button] │ [Button] │                 │
│  └──────────┴──────────┴──────────┘                 │
│                                                      │
│  STATISTICS SECTION (Optional)                       │
│  ┌────────────────────────────────────────────────┐ │
│  │ • Total tools created                          │ │
│  │ • Active deployments                           │ │
│  │ • Average quality score                        │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### 2.2 Data Models

**API Endpoint:** `GET /api/prompt-engineer/enhanced-demo/landing`

**Response Structure:**
```javascript
{
  "success": true,
  "data": {
    "module": {
      "name": "PM-Enhanced-Demo",
      "version": "3.5.0",
      "status": "production",
      "description": "Revolutionary AI Tool Generation with Self-Optimization"
    },
    "statistics": {
      "totalTools": 145,           // User's total PE v3.5.0 tools
      "activeDeployments": 23,     // Currently deployed tools
      "averageQuality": 4.7,       // Avg quality score (1-5)
      "totalExecutions": 5420      // Total tool runs across all tools
    },
    "capabilities": [
      {
        "id": "multi_layered",
        "name": "Multi-Layered Prompt Architecture",
        "description": "Sophisticated prompt hierarchies...",
        "icon": "layers",
        "learnMoreUrl": "/docs/multi-layered-prompts"
      }
      // ... 5 more capabilities
    ],
    "video": {
      "title": "5-Minute Introduction to PE v3.5.0",
      "embedUrl": "https://www.youtube.com/embed/...",
      "duration": "5:32",
      "topics": [
        "Understanding multi-layered prompts",
        "Creating your first enhanced tool",
        "Monetizing with premium fields"
      ]
    },
    "quickActions": [
      {
        "id": "create",
        "title": "Create New Tool",
        "description": "Build AI tools with advanced architecture",
        "icon": "plus-circle",
        "url": "/ai-prompt-engineer/enhanced-demo.html",
        "color": "green"
      },
      {
        "id": "manage",
        "title": "Manage My Tools",
        "description": "View, edit, and deploy existing tools",
        "icon": "cog",
        "url": "/ai-prompt-engineer/tool-manager-pe.html",
        "color": "purple"
      },
      {
        "id": "tutorial",
        "title": "Watch Tutorial",
        "description": "Learn PE v3.5.0 in 5 minutes",
        "icon": "play-circle",
        "action": "scroll-to-video",
        "color": "blue"
      }
    ]
  }
}
```

### 2.3 Frontend Logic

**Key JavaScript Functions:**

```javascript
// pe-landing.html

// Initialize landing page
async function initializeLanding() {
    await loadLandingData();
    setupEventListeners();
    checkFirstTimeUser();  // Show welcome modal if first visit
}

// Fetch landing page data
async function loadLandingData() {
    const response = await fetch(getApiUrl('/prompt-engineer/enhanced-demo/landing'), {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
    });
    const { data } = await response.json();

    displayStatistics(data.statistics);
    displayCapabilities(data.capabilities);
    setupVideoSection(data.video);
    renderActionCards(data.quickActions);
}

// Display statistics
function displayStatistics(stats) {
    document.getElementById('totalTools').textContent = stats.totalTools;
    document.getElementById('activeDeployments').textContent = stats.activeDeployments;
    document.getElementById('avgQuality').textContent = stats.averageQuality.toFixed(1);
}

// Render capability cards
function displayCapabilities(capabilities) {
    const grid = document.getElementById('capabilitiesGrid');
    grid.innerHTML = capabilities.map(cap => `
        <div class="capability-card bg-white rounded-xl p-6 shadow-md hover:shadow-xl transition">
            <div class="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                <i class="fas fa-${cap.icon} text-purple-600 text-2xl"></i>
            </div>
            <h3 class="text-lg font-bold text-gray-900 mb-2">${cap.name}</h3>
            <p class="text-sm text-gray-600">${cap.description}</p>
            ${cap.learnMoreUrl ? `
                <a href="${cap.learnMoreUrl}" class="text-purple-600 text-xs font-semibold mt-3 inline-block">
                    Learn More <i class="fas fa-arrow-right ml-1"></i>
                </a>
            ` : ''}
        </div>
    `).join('');
}

// Setup video section
function setupVideoSection(video) {
    document.getElementById('videoTitle').textContent = video.title;
    document.getElementById('videoDuration').textContent = video.duration;
    document.getElementById('videoEmbed').src = video.embedUrl;

    const topicsList = document.getElementById('videoTopics');
    topicsList.innerHTML = video.topics.map(topic => `
        <li class="flex items-start">
            <i class="fas fa-check-circle text-green-500 mt-1 mr-2"></i>
            <span>${topic}</span>
        </li>
    `).join('');
}

// Render action cards
function renderActionCards(actions) {
    const container = document.getElementById('actionCardsContainer');
    container.innerHTML = actions.map(action => `
        <div class="action-card bg-white rounded-2xl p-8 shadow-lg hover:shadow-2xl transition border-2 border-transparent hover:border-${action.color}-400">
            <div class="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-${action.color}-400 to-${action.color}-600 rounded-full flex items-center justify-center">
                <i class="fas fa-${action.icon} text-3xl text-white"></i>
            </div>
            <h3 class="text-xl font-bold text-gray-900 mb-2 text-center">${action.title}</h3>
            <p class="text-sm text-gray-600 text-center mb-6">${action.description}</p>
            <button onclick="${action.action ? action.action + '()' : `window.location.href='${action.url}'`}"
                    class="w-full bg-${action.color}-600 text-white py-3 rounded-lg font-semibold hover:bg-${action.color}-700 transition">
                Get Started
            </button>
        </div>
    `).join('');
}

// Scroll to video section
function scrollToVideo() {
    document.getElementById('videoSection').scrollIntoView({ behavior: 'smooth' });
}

// Check if first-time user
function checkFirstTimeUser() {
    const hasVisited = localStorage.getItem('pe_landing_visited');
    if (!hasVisited) {
        showWelcomeModal();
        localStorage.setItem('pe_landing_visited', 'true');
    }
}

// Show welcome modal
function showWelcomeModal() {
    // Display modal with quick tour option
}
```

---

## 3. TOOL MANAGER ARCHITECTURE

### 3.1 Page Structure

**File:** `/opt/prompt-machine/frontend/ai-prompt-engineer/tool-manager-pe.html`

**Purpose:** Provide comprehensive CRUD interface for PE v3.5.0 tools

**Components:**

```html
┌─────────────────────────────────────────────────────┐
│                    HEADER (global)                   │
├─────────────────────────────────────────────────────┤
│                  BREADCRUMB (global)                 │
├─────────────────────────────────────────────────────┤
│                                                      │
│  PAGE HEADER                                         │
│  ┌────────────────────────────────────────────────┐ │
│  │ My Enhanced Tools              [Create New +]  │ │
│  │ Manage your PE v3.5.0 AI tools                 │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  FILTERS & SEARCH                                    │
│  ┌────────────────────────────────────────────────┐ │
│  │ [Search...] [Category ▼] [Status ▼] [Sort ▼] │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  STATISTICS CARDS                                    │
│  ┌──────────┬──────────┬──────────┬──────────┐     │
│  │  Total   │  Active  │  Draft   │  Views   │     │
│  │   23     │    12    │    11    │  5,420   │     │
│  └──────────┴──────────┴──────────┴──────────┘     │
│                                                      │
│  TOOLS TABLE/GRID                                    │
│  ┌────────────────────────────────────────────────┐ │
│  │ ╔════════════════════════════════════════╗    │ │
│  │ ║ Tool Name           | Status | Actions ║    │ │
│  │ ╠════════════════════════════════════════╣    │ │
│  │ ║ Risk Assessment     | Active | [...]   ║    │ │
│  │ ║ Content Generator   | Draft  | [...]   ║    │ │
│  │ ║ Strategy Analyzer   | Active | [...]   ║    │ │
│  │ ╚════════════════════════════════════════╝    │ │
│  │                                                │ │
│  │ Each row shows:                                │ │
│  │ • Tool name & description                      │ │
│  │ • Category & tags                             │ │
│  │ • Status (Active/Draft/Testing)               │ │
│  │ • Layer count (e.g., "3 layers")              │ │
│  │ • Last modified date                          │ │
│  │ • Usage stats (executions, avg rating)        │ │
│  │ • Actions: Edit | Deploy | Test | Delete      │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  PAGINATION                                          │
│  ┌────────────────────────────────────────────────┐ │
│  │     « Prev   1 2 3 4 5   Next »                │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### 3.2 Data Models

#### 3.2.1 Fetch Tools List

**API Endpoint:** `GET /api/prompt-engineer/enhanced-demo/tools`

**Query Parameters:**
- `page` (int, default: 1)
- `limit` (int, default: 20, max: 100)
- `search` (string, optional)
- `category` (string, optional)
- `status` (enum: 'active' | 'draft' | 'testing', optional)
- `sortBy` (enum: 'name' | 'created' | 'updated' | 'executions', default: 'updated')
- `sortOrder` (enum: 'asc' | 'desc', default: 'desc')

**Response Structure:**
```javascript
{
  "success": true,
  "data": {
    "tools": [
      {
        "id": "uuid",
        "name": "Professional Risk Assessment Tool",
        "slug": "professional-risk-assessment-tool",
        "description": "Comprehensive risk analysis...",
        "category": "Business",
        "status": "active",  // active | draft | testing
        "version": "1.0.0",

        // Multi-layered prompt info
        "architecture": {
          "totalLayers": 3,
          "layerTypes": ["master", "specialist", "synthesis"],
          "complexity": 4  // 1-5 scale
        },

        // Field info
        "fields": {
          "total": 8,
          "premium": 3,
          "required": 5
        },

        // Deployment info
        "deployment": {
          "isDeployed": true,
          "deployedUrl": "https://risk-assessment.tool.prompt-machine.com",
          "deployedAt": "2025-10-15T14:30:00Z",
          "sslStatus": "active"
        },

        // Usage statistics
        "statistics": {
          "totalExecutions": 456,
          "avgRating": 4.7,
          "lastExecuted": "2025-10-18T10:15:00Z",
          "uniqueUsers": 89
        },

        // Monetization
        "monetization": {
          "hasPremiumFields": true,
          "revenue": 245.50,  // Total revenue if monetized
          "upgradeRate": 0.23  // 23% upgrade rate
        },

        // Metadata
        "createdAt": "2025-09-01T12:00:00Z",
        "updatedAt": "2025-10-10T16:45:00Z",
        "tags": ["risk", "assessment", "business"]
      }
      // ... more tools
    ],

    // Pagination
    "pagination": {
      "currentPage": 1,
      "totalPages": 3,
      "totalItems": 23,
      "itemsPerPage": 20,
      "hasNext": true,
      "hasPrev": false
    },

    // Summary statistics
    "summary": {
      "totalTools": 23,
      "activeTools": 12,
      "draftTools": 11,
      "totalExecutions": 5420,
      "totalRevenue": 1234.56
    }
  }
}
```

#### 3.2.2 Get Single Tool Details

**API Endpoint:** `GET /api/prompt-engineer/enhanced-demo/tools/:id`

**Response Structure:**
```javascript
{
  "success": true,
  "data": {
    "project": {
      "id": "uuid",
      "name": "Professional Risk Assessment Tool",
      "slug": "professional-risk-assessment-tool",
      "description": "Comprehensive risk analysis for business projects",
      "category": "Business",
      "status": "active",
      "version": "1.0.0",
      "userId": "uuid",
      "createdAt": "2025-09-01T12:00:00Z",
      "updatedAt": "2025-10-10T16:45:00Z",
      "metadata": { /* custom metadata */ }
    },

    "prompts": {
      "layers": [
        {
          "id": "uuid",
          "projectId": "uuid",
          "layerType": "master",  // master | specialist | synthesis | refinement
          "layerName": "Master Orchestrator",
          "layerOrder": 0,
          "promptText": "You are a master AI orchestrator...",
          "systemContext": "This is the top-level prompt...",
          "model": "claude-sonnet-4-5-20250929",
          "temperature": 0.7,
          "maxTokens": 2000,
          "dependsOn": null,  // UUID of parent layer
          "outputFormat": "json",
          "isActive": true,
          "metadata": {},

          // Performance metrics
          "avgExecutionTime": 1234,  // ms
          "successCount": 450,
          "failureCount": 6,
          "lastExecuted": "2025-10-18T10:15:00Z"
        },
        {
          "id": "uuid",
          "layerType": "specialist",
          "layerName": "Risk Analysis Specialist",
          "layerOrder": 1,
          "promptText": "You are a risk analysis expert...",
          // ... same structure as above
        },
        {
          "id": "uuid",
          "layerType": "synthesis",
          "layerName": "Final Synthesis",
          "layerOrder": 2,
          "promptText": "Synthesize the analysis...",
          // ... same structure as above
        }
      ],
      "totalLayers": 3
    },

    "fields": [
      {
        "id": "uuid",
        "projectId": "uuid",
        "fieldName": "project_scope",
        "fieldLabel": "Project Scope",
        "fieldType": "textarea",
        "fieldDescription": "Detailed description of the project scope",
        "fieldRequired": true,
        "fieldOrder": 0,
        "defaultValue": "",
        "validationRules": {
          "minLength": 50,
          "maxLength": 2000
        },

        // Premium field data
        "accessLevel": "premium",  // free | premium | enterprise
        "upgradePrompt": "Unlock detailed risk analysis with premium access",
        "metadata": {
          "isPremium": true,
          "weight": 50,
          "category": "analysis"
        }
      }
      // ... more fields
    ],

    "calculations": {
      "id": "uuid",
      "projectId": "uuid",
      "ruleName": "Risk Score Calculation",
      "ruleType": "weighted",  // weighted | probability | decision_tree
      "formula": "SUM(field_weights * field_scores) / total_weight",
      "baseScore": 0,
      "metadata": {
        "scoreRanges": {
          "low": [0, 30],
          "medium": [31, 70],
          "high": [71, 100]
        }
      }
    },

    "deployment": {
      "id": "uuid",
      "projectId": "uuid",
      "subdomain": "risk-assessment",
      "customDomain": null,
      "status": "active",
      "deployedUrl": "https://risk-assessment.tool.prompt-machine.com",
      "deployedAt": "2025-10-15T14:30:00Z",
      "sslCertificate": {
        "status": "active",
        "expiresAt": "2026-01-15T00:00:00Z"
      }
    },

    "analytics": {
      "totalExecutions": 456,
      "avgExecutionTime": 3500,  // ms
      "avgRating": 4.7,
      "lastExecuted": "2025-10-18T10:15:00Z",
      "executionsByDay": [
        { "date": "2025-10-18", "count": 12 },
        { "date": "2025-10-17", "count": 8 }
        // ... last 30 days
      ],
      "topErrors": [
        { "error": "Timeout", "count": 3 },
        { "error": "Invalid input", "count": 2 }
      ]
    }
  }
}
```

#### 3.2.3 Delete Tool

**API Endpoint:** `DELETE /api/prompt-engineer/enhanced-demo/tools/:id`

**Request Body:** None (or optional reason)
```javascript
{
  "reason": "No longer needed"  // Optional
}
```

**Response:**
```javascript
{
  "success": true,
  "message": "Tool and all associated data deleted successfully",
  "data": {
    "deletedProjectId": "uuid",
    "deletedLayers": 3,
    "deletedFields": 8,
    "deletedDeployments": 1
  }
}
```

#### 3.2.4 Toggle Tool Status

**API Endpoint:** `PATCH /api/prompt-engineer/enhanced-demo/tools/:id/status`

**Request Body:**
```javascript
{
  "status": "active" | "draft" | "testing"
}
```

**Response:**
```javascript
{
  "success": true,
  "message": "Tool status updated successfully",
  "data": {
    "id": "uuid",
    "status": "active",
    "updatedAt": "2025-10-18T14:30:00Z"
  }
}
```

#### 3.2.5 Deploy/Undeploy Tool

**API Endpoint:** `POST /api/prompt-engineer/enhanced-demo/tools/:id/deploy`

**Request Body:**
```javascript
{
  "action": "deploy" | "undeploy",
  "subdomain": "my-tool-name",  // Required if action=deploy, optional if custom slug
  "customDomain": null  // Future: custom domain support
}
```

**Response:**
```javascript
{
  "success": true,
  "message": "Tool deployed successfully",
  "data": {
    "deploymentId": "uuid",
    "deployedUrl": "https://my-tool-name.tool.prompt-machine.com",
    "status": "active",
    "deployedAt": "2025-10-18T14:35:00Z",
    "sslStatus": "pending"  // pending | active | failed
  }
}
```

### 3.3 Frontend Logic

**Key JavaScript Functions:**

```javascript
// tool-manager-pe.html

let currentPage = 1;
let filters = {
    search: '',
    category: '',
    status: '',
    sortBy: 'updated',
    sortOrder: 'desc'
};

// Initialize tool manager
async function initializeToolManager() {
    await loadTools();
    setupFilters();
    setupEventListeners();
}

// Load tools with current filters
async function loadTools() {
    showLoading();

    const queryParams = new URLSearchParams({
        page: currentPage,
        limit: 20,
        ...filters
    });

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools?${queryParams}`),
            {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            }
        );

        if (!response.ok) throw new Error('Failed to load tools');

        const { data } = await response.json();

        displaySummaryStats(data.summary);
        renderToolsTable(data.tools);
        renderPagination(data.pagination);

    } catch (error) {
        console.error('Error loading tools:', error);
        showError('Failed to load tools. Please try again.');
    } finally {
        hideLoading();
    }
}

// Render tools table
function renderToolsTable(tools) {
    const tbody = document.getElementById('toolsTableBody');

    if (tools.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center py-8">
                    <i class="fas fa-inbox text-4xl text-gray-300 mb-2"></i>
                    <p class="text-gray-600">No tools found</p>
                    <a href="/ai-prompt-engineer/enhanced-demo.html" class="text-purple-600 hover:underline mt-2 inline-block">
                        Create your first tool
                    </a>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = tools.map(tool => `
        <tr class="hover:bg-gray-50 transition">
            <td class="px-6 py-4">
                <div class="flex items-center">
                    <div class="ml-4">
                        <div class="text-sm font-medium text-gray-900">${tool.name}</div>
                        <div class="text-xs text-gray-500">${tool.description.substring(0, 60)}...</div>
                        <div class="mt-1">
                            ${tool.tags.map(tag => `
                                <span class="inline-block bg-gray-200 text-gray-700 text-xs px-2 py-1 rounded mr-1">
                                    ${tag}
                                </span>
                            `).join('')}
                        </div>
                    </div>
                </div>
            </td>

            <td class="px-6 py-4 whitespace-nowrap">
                <span class="px-2 inline-flex text-xs leading-5 font-semibold rounded-full
                    ${tool.status === 'active' ? 'bg-green-100 text-green-800' :
                      tool.status === 'draft' ? 'bg-yellow-100 text-yellow-800' :
                      'bg-blue-100 text-blue-800'}">
                    ${tool.status}
                </span>
            </td>

            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div class="flex items-center">
                    <i class="fas fa-layer-group text-purple-600 mr-2"></i>
                    ${tool.architecture.totalLayers} layers
                </div>
                <div class="text-xs text-gray-400 mt-1">
                    ${tool.fields.total} fields (${tool.fields.premium} premium)
                </div>
            </td>

            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                ${tool.deployment.isDeployed ? `
                    <div class="flex items-center text-green-600">
                        <i class="fas fa-check-circle mr-2"></i>
                        Deployed
                    </div>
                    <a href="${tool.deployment.deployedUrl}" target="_blank"
                       class="text-xs text-blue-600 hover:underline">
                        View live <i class="fas fa-external-link-alt ml-1"></i>
                    </a>
                ` : `
                    <div class="flex items-center text-gray-400">
                        <i class="fas fa-circle mr-2"></i>
                        Not deployed
                    </div>
                `}
            </td>

            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div>${tool.statistics.totalExecutions} runs</div>
                <div class="text-xs text-yellow-600">
                    <i class="fas fa-star mr-1"></i>${tool.statistics.avgRating}/5
                </div>
            </td>

            <td class="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                ${formatDate(tool.updatedAt)}
            </td>

            <td class="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                <div class="flex items-center space-x-2">
                    <button onclick="editTool('${tool.id}')"
                            class="text-indigo-600 hover:text-indigo-900"
                            title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="testTool('${tool.id}')"
                            class="text-blue-600 hover:text-blue-900"
                            title="Test">
                        <i class="fas fa-play"></i>
                    </button>
                    <button onclick="toggleDeploy('${tool.id}', ${tool.deployment.isDeployed})"
                            class="text-green-600 hover:text-green-900"
                            title="${tool.deployment.isDeployed ? 'Undeploy' : 'Deploy'}">
                        <i class="fas fa-${tool.deployment.isDeployed ? 'stop' : 'rocket'}"></i>
                    </button>
                    <button onclick="duplicateTool('${tool.id}')"
                            class="text-purple-600 hover:text-purple-900"
                            title="Duplicate">
                        <i class="fas fa-copy"></i>
                    </button>
                    <button onclick="deleteTool('${tool.id}', '${tool.name}')"
                            class="text-red-600 hover:text-red-900"
                            title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// Edit tool - navigate to editor
function editTool(toolId) {
    window.location.href = `/ai-prompt-engineer/tool-editor-pe.html?id=${toolId}`;
}

// Test tool - open test modal
async function testTool(toolId) {
    showTestModal(toolId);
}

// Deploy/Undeploy tool
async function toggleDeploy(toolId, isCurrentlyDeployed) {
    if (isCurrentlyDeployed) {
        // Undeploy
        if (!confirm('Are you sure you want to undeploy this tool? It will no longer be accessible.')) {
            return;
        }
        await undeployTool(toolId);
    } else {
        // Deploy
        showDeployModal(toolId);
    }
}

// Undeploy tool
async function undeployTool(toolId) {
    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}/deploy`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ action: 'undeploy' })
            }
        );

        if (!response.ok) throw new Error('Undeploy failed');

        showSuccess('Tool undeployed successfully');
        await loadTools();  // Refresh list

    } catch (error) {
        console.error('Undeploy error:', error);
        showError('Failed to undeploy tool');
    }
}

// Show deploy modal
function showDeployModal(toolId) {
    const modal = document.getElementById('deployModal');
    modal.dataset.toolId = toolId;
    modal.classList.remove('hidden');

    // Pre-fill subdomain from tool slug
    // User can edit if needed
}

// Deploy tool
async function deployTool(toolId, subdomain) {
    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}/deploy`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({
                    action: 'deploy',
                    subdomain: subdomain
                })
            }
        );

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Deploy failed');
        }

        const { data } = await response.json();

        showSuccess(`Tool deployed successfully to ${data.deployedUrl}`);
        await loadTools();  // Refresh list

    } catch (error) {
        console.error('Deploy error:', error);
        showError(`Failed to deploy tool: ${error.message}`);
    }
}

// Duplicate tool
async function duplicateTool(toolId) {
    if (!confirm('Create a duplicate of this tool?')) return;

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}/duplicate`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            }
        );

        if (!response.ok) throw new Error('Duplicate failed');

        const { data } = await response.json();

        showSuccess(`Tool duplicated successfully`);
        await loadTools();  // Refresh list

        // Optionally navigate to editor for new tool
        if (confirm('Edit the duplicated tool now?')) {
            editTool(data.newToolId);
        }

    } catch (error) {
        console.error('Duplicate error:', error);
        showError('Failed to duplicate tool');
    }
}

// Delete tool
async function deleteTool(toolId, toolName) {
    if (!confirm(`Are you sure you want to delete "${toolName}"?\n\nThis will permanently delete:\n- All prompt layers\n- All fields\n- All analytics data\n- Deployment (if active)\n\nThis action cannot be undone.`)) {
        return;
    }

    // Double confirmation for safety
    const confirmText = prompt('Type DELETE to confirm:');
    if (confirmText !== 'DELETE') {
        return;
    }

    showLoading();

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}`),
            {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            }
        );

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.message || 'Delete failed');
        }

        showSuccess('Tool deleted successfully');
        await loadTools();  // Refresh list

    } catch (error) {
        console.error('Delete error:', error);
        showError(`Failed to delete tool: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// Setup filters
function setupFilters() {
    document.getElementById('searchInput').addEventListener('input', debounce((e) => {
        filters.search = e.target.value;
        currentPage = 1;
        loadTools();
    }, 500));

    document.getElementById('categoryFilter').addEventListener('change', (e) => {
        filters.category = e.target.value;
        currentPage = 1;
        loadTools();
    });

    document.getElementById('statusFilter').addEventListener('change', (e) => {
        filters.status = e.target.value;
        currentPage = 1;
        loadTools();
    });

    document.getElementById('sortByFilter').addEventListener('change', (e) => {
        filters.sortBy = e.target.value;
        currentPage = 1;
        loadTools();
    });
}

// Utility: debounce
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// Utility: format date
function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    return date.toLocaleDateString();
}
```

---

## 4. TOOL EDITOR ARCHITECTURE

### 4.1 Page Structure

**File:** `/opt/prompt-machine/frontend/ai-prompt-engineer/tool-editor-pe.html`

**Purpose:** Edit existing PE v3.5.0 tools with full multi-layered prompt support

**Components:**

```html
┌─────────────────────────────────────────────────────┐
│                    HEADER (global)                   │
├─────────────────────────────────────────────────────┤
│                  BREADCRUMB (global)                 │
├─────────────────────────────────────────────────────┤
│                                                      │
│  PAGE HEADER                                         │
│  ┌────────────────────────────────────────────────┐ │
│  │ [← Back] Editing: Tool Name    [Save] [Deploy]│ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  TABS NAVIGATION                                     │
│  ┌────────────────────────────────────────────────┐ │
│  │ [Basic Info] [Prompts] [Fields] [Settings]    │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  TAB CONTENT: BASIC INFO                             │
│  ┌────────────────────────────────────────────────┐ │
│  │ • Tool name (editable)                         │ │
│  │ • Description (editable)                       │ │
│  │ • Category (dropdown)                          │ │
│  │ • Tags (multi-select)                          │ │
│  │ • Status (active/draft/testing)                │ │
│  │ • Version info (read-only)                     │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  TAB CONTENT: PROMPTS (Multi-layered)                │
│  ┌────────────────────────────────────────────────┐ │
│  │ Layer hierarchy view:                          │ │
│  │                                                │ │
│  │ ┌─ Master Layer (0)                           │ │
│  │ │  [Edit] [Test] [Metrics]                    │ │
│  │ │  • Prompt text (expandable)                 │ │
│  │ │  • System context                           │ │
│  │ │  • Model: claude-sonnet-4-5                 │ │
│  │ │  • Temperature: 0.7                         │ │
│  │ │  • Max tokens: 2000                         │ │
│  │ │                                              │ │
│  │ │  ┌─ Specialist Layer 1 (1)                  │ │
│  │ │  │  [Edit] [Test] [Metrics]                 │ │
│  │ │  │  • Prompt text                           │ │
│  │ │  │  • Depends on: Master Layer              │ │
│  │ │  └──────────────────────────────────────    │ │
│  │ │                                              │ │
│  │ │  ┌─ Synthesis Layer (2)                     │ │
│  │ │  │  [Edit] [Test] [Metrics]                 │ │
│  │ │  │  • Prompt text                           │ │
│  │ │  └──────────────────────────────────────    │ │
│  │ └──────────────────────────────────────────   │ │
│  │                                                │ │
│  │ [+ Add New Layer]                              │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  TAB CONTENT: FIELDS                                 │
│  ┌────────────────────────────────────────────────┐ │
│  │ Field list (drag-to-reorder):                  │ │
│  │                                                │ │
│  │ [≡] Field 1: Project Scope                    │ │
│  │     Type: textarea | Required: Yes            │ │
│  │     Access: Premium | [Edit] [Delete]         │ │
│  │                                                │ │
│  │ [≡] Field 2: Risk Factors                     │ │
│  │     Type: select | Required: Yes              │ │
│  │     Access: Free | [Edit] [Delete]            │ │
│  │                                                │ │
│  │ [+ Add New Field]                              │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  TAB CONTENT: SETTINGS                               │
│  ┌────────────────────────────────────────────────┐ │
│  │ • Calculations (if enabled)                    │ │
│  │ • Monetization settings                        │ │
│  │ • Analytics preferences                        │ │
│  │ • Deployment settings                          │ │
│  │ • API access                                   │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
│  ACTION BUTTONS                                      │
│  ┌────────────────────────────────────────────────┐ │
│  │ [Save Changes] [Test Tool] [Deploy] [Cancel]  │ │
│  └────────────────────────────────────────────────┘ │
│                                                      │
└─────────────────────────────────────────────────────┘
```

### 4.2 Data Models

#### 4.2.1 Update Tool

**API Endpoint:** `PUT /api/prompt-engineer/enhanced-demo/tools/:id`

**Request Body:**
```javascript
{
  "name": "Updated Tool Name",
  "description": "Updated description",
  "category": "Business",
  "tags": ["risk", "assessment", "updated"],
  "status": "active",
  "metadata": { /* custom metadata */ }
}
```

**Response:**
```javascript
{
  "success": true,
  "message": "Tool updated successfully",
  "data": {
    "id": "uuid",
    "updatedFields": ["name", "description", "tags"],
    "updatedAt": "2025-10-18T15:00:00Z"
  }
}
```

#### 4.2.2 Update Prompt Layer

**API Endpoint:** `PUT /api/prompt-engineer/enhanced-demo/tools/:id/layers/:layerId`

**Request Body:**
```javascript
{
  "layerName": "Updated Layer Name",
  "promptText": "Updated prompt text...",
  "systemContext": "Updated context...",
  "model": "claude-sonnet-4-5-20250929",
  "temperature": 0.8,
  "maxTokens": 3000,
  "metadata": {}
}
```

**Response:**
```javascript
{
  "success": true,
  "message": "Prompt layer updated successfully",
  "data": {
    "layerId": "uuid",
    "updatedAt": "2025-10-18T15:05:00Z"
  }
}
```

#### 4.2.3 Test Tool Execution

**API Endpoint:** `POST /api/prompt-engineer/enhanced-demo/tools/:id/test`

**Request Body:**
```javascript
{
  "inputs": {
    "project_scope": "Test project scope...",
    "risk_factors": ["Budget", "Timeline"]
  }
}
```

**Response:**
```javascript
{
  "success": true,
  "data": {
    "executionId": "uuid",
    "results": {
      "layerOutputs": [
        {
          "layerName": "Master Orchestrator",
          "output": "...",
          "executionTime": 1234
        },
        {
          "layerName": "Risk Analysis Specialist",
          "output": "...",
          "executionTime": 2345
        }
      ],
      "finalOutput": "Complete analysis output...",
      "totalExecutionTime": 4567,
      "tokensUsed": 1234,
      "estimatedCost": 0.0456
    }
  }
}
```

### 4.3 Frontend Logic

**Key JavaScript Functions:**

```javascript
// tool-editor-pe.html

let toolId = null;
let toolData = null;
let currentTab = 'basic';
let isDirty = false;  // Track unsaved changes

// Initialize editor
async function initializeEditor() {
    toolId = new URLSearchParams(window.location.search).get('id');

    if (!toolId) {
        showError('No tool ID provided');
        return;
    }

    await loadToolData();
    setupTabs();
    setupAutoSave();
    setupBeforeUnloadWarning();
}

// Load tool data
async function loadToolData() {
    showLoading();

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}`),
            {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            }
        );

        if (!response.ok) throw new Error('Failed to load tool');

        const { data } = await response.json();
        toolData = data;

        renderBasicInfo(data.project);
        renderPromptLayers(data.prompts.layers);
        renderFields(data.fields);
        renderSettings(data);

    } catch (error) {
        console.error('Error loading tool:', error);
        showError('Failed to load tool data');
    } finally {
        hideLoading();
    }
}

// Render basic info tab
function renderBasicInfo(project) {
    document.getElementById('toolName').value = project.name;
    document.getElementById('toolDescription').value = project.description;
    document.getElementById('toolCategory').value = project.category || '';
    document.getElementById('toolStatus').value = project.status;

    // Tags
    const tagsContainer = document.getElementById('tagsContainer');
    // Implement tag management UI
}

// Render prompt layers
function renderPromptLayers(layers) {
    const container = document.getElementById('promptLayersContainer');

    // Sort by layer_order
    layers.sort((a, b) => a.layerOrder - b.layerOrder);

    container.innerHTML = layers.map((layer, index) => `
        <div class="layer-card layer-${layer.layerType} mb-4 p-6 rounded-lg border-2
                    ${layer.layerType === 'master' ? 'border-purple-400 bg-purple-50' :
                      layer.layerType === 'synthesis' ? 'border-green-400 bg-green-50' :
                      'border-indigo-400 bg-indigo-50'}"
             data-layer-id="${layer.id}"
             style="margin-left: ${layer.layerOrder * 20}px">

            <div class="flex items-center justify-between mb-4">
                <div class="flex items-center">
                    <i class="fas fa-layer-group text-2xl mr-3
                              ${layer.layerType === 'master' ? 'text-purple-600' :
                                layer.layerType === 'synthesis' ? 'text-green-600' :
                                'text-indigo-600'}"></i>
                    <div>
                        <h3 class="text-lg font-bold text-gray-900">${layer.layerName}</h3>
                        <p class="text-xs text-gray-500">
                            ${layer.layerType} • Order: ${layer.layerOrder}
                            ${layer.dependsOn ? ` • Depends on parent` : ''}
                        </p>
                    </div>
                </div>

                <div class="flex items-center space-x-2">
                    <button onclick="editLayer('${layer.id}')"
                            class="px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm">
                        <i class="fas fa-edit mr-1"></i>Edit
                    </button>
                    <button onclick="testLayer('${layer.id}')"
                            class="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm">
                        <i class="fas fa-play mr-1"></i>Test
                    </button>
                    <button onclick="viewMetrics('${layer.id}')"
                            class="px-3 py-1 bg-gray-600 text-white rounded hover:bg-gray-700 text-sm">
                        <i class="fas fa-chart-line mr-1"></i>Metrics
                    </button>
                </div>
            </div>

            <div class="bg-white rounded p-4 mb-3">
                <p class="text-sm text-gray-700 mb-2">
                    <strong>System Context:</strong> ${layer.systemContext || 'None'}
                </p>
                <details class="text-xs">
                    <summary class="cursor-pointer font-semibold text-gray-700 mb-2">
                        View Prompt Text
                    </summary>
                    <pre class="bg-gray-100 p-3 rounded overflow-x-auto">${escapeHtml(layer.promptText)}</pre>
                </details>
            </div>

            <div class="grid grid-cols-4 gap-3 text-xs">
                <div class="bg-white p-2 rounded">
                    <p class="text-gray-500">Model</p>
                    <p class="font-semibold text-gray-900">${layer.model || 'Default'}</p>
                </div>
                <div class="bg-white p-2 rounded">
                    <p class="text-gray-500">Temperature</p>
                    <p class="font-semibold text-gray-900">${layer.temperature}</p>
                </div>
                <div class="bg-white p-2 rounded">
                    <p class="text-gray-500">Max Tokens</p>
                    <p class="font-semibold text-gray-900">${layer.maxTokens}</p>
                </div>
                <div class="bg-white p-2 rounded">
                    <p class="text-gray-500">Success Rate</p>
                    <p class="font-semibold text-green-600">
                        ${calculateSuccessRate(layer.successCount, layer.failureCount)}%
                    </p>
                </div>
            </div>
        </div>
    `).join('');

    // Add "Add Layer" button
    container.innerHTML += `
        <button onclick="addNewLayer()"
                class="w-full py-4 border-2 border-dashed border-gray-300 rounded-lg
                       hover:border-purple-400 hover:bg-purple-50 transition text-gray-600">
            <i class="fas fa-plus mr-2"></i>Add New Layer
        </button>
    `;
}

// Edit layer - show modal
function editLayer(layerId) {
    const layer = toolData.prompts.layers.find(l => l.id === layerId);
    if (!layer) return;

    // Populate modal with layer data
    document.getElementById('editLayerModal').classList.remove('hidden');
    document.getElementById('editLayerId').value = layerId;
    document.getElementById('editLayerName').value = layer.layerName;
    document.getElementById('editLayerPrompt').value = layer.promptText;
    document.getElementById('editLayerContext').value = layer.systemContext || '';
    document.getElementById('editLayerModel').value = layer.model || '';
    document.getElementById('editLayerTemp').value = layer.temperature;
    document.getElementById('editLayerTokens').value = layer.maxTokens;
}

// Save layer changes
async function saveLayerChanges() {
    const layerId = document.getElementById('editLayerId').value;
    const updates = {
        layerName: document.getElementById('editLayerName').value,
        promptText: document.getElementById('editLayerPrompt').value,
        systemContext: document.getElementById('editLayerContext').value,
        model: document.getElementById('editLayerModel').value,
        temperature: parseFloat(document.getElementById('editLayerTemp').value),
        maxTokens: parseInt(document.getElementById('editLayerTokens').value)
    };

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}/layers/${layerId}`),
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(updates)
            }
        );

        if (!response.ok) throw new Error('Update failed');

        showSuccess('Layer updated successfully');
        document.getElementById('editLayerModal').classList.add('hidden');
        await loadToolData();  // Reload

    } catch (error) {
        console.error('Update error:', error);
        showError('Failed to update layer');
    }
}

// Test entire tool
async function testTool() {
    // Show test modal with input fields
    const modal = document.getElementById('testToolModal');
    modal.classList.remove('hidden');

    // Populate with tool fields
    renderTestInputs(toolData.fields);
}

// Execute test
async function executeTest() {
    const inputs = {};
    toolData.fields.forEach(field => {
        const value = document.getElementById(`test_${field.fieldName}`).value;
        inputs[field.fieldName] = value;
    });

    showLoading('Running test...');

    try {
        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}/test`),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify({ inputs })
            }
        );

        if (!response.ok) throw new Error('Test failed');

        const { data } = await response.json();
        displayTestResults(data.results);

    } catch (error) {
        console.error('Test error:', error);
        showError('Test execution failed');
    } finally {
        hideLoading();
    }
}

// Display test results
function displayTestResults(results) {
    const container = document.getElementById('testResults');

    container.innerHTML = `
        <div class="space-y-4">
            <div class="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 class="font-bold text-green-900 mb-2">
                    <i class="fas fa-check-circle mr-2"></i>Test Completed Successfully
                </h4>
                <div class="grid grid-cols-3 gap-4 text-sm">
                    <div>
                        <p class="text-gray-600">Execution Time</p>
                        <p class="font-semibold">${results.totalExecutionTime}ms</p>
                    </div>
                    <div>
                        <p class="text-gray-600">Tokens Used</p>
                        <p class="font-semibold">${results.tokensUsed}</p>
                    </div>
                    <div>
                        <p class="text-gray-600">Estimated Cost</p>
                        <p class="font-semibold">$${results.estimatedCost.toFixed(4)}</p>
                    </div>
                </div>
            </div>

            <div>
                <h4 class="font-bold text-gray-900 mb-3">Layer Outputs</h4>
                ${results.layerOutputs.map((layer, i) => `
                    <div class="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-3">
                        <div class="flex items-center justify-between mb-2">
                            <h5 class="font-semibold">${layer.layerName}</h5>
                            <span class="text-xs text-gray-500">${layer.executionTime}ms</span>
                        </div>
                        <pre class="text-xs bg-white p-3 rounded overflow-x-auto">${layer.output}</pre>
                    </div>
                `).join('')}
            </div>

            <div class="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h4 class="font-bold text-blue-900 mb-2">Final Output</h4>
                <pre class="text-sm bg-white p-4 rounded overflow-x-auto">${results.finalOutput}</pre>
            </div>
        </div>
    `;
}

// Save all changes
async function saveAllChanges() {
    if (!isDirty) {
        showInfo('No changes to save');
        return;
    }

    showLoading('Saving changes...');

    try {
        // Collect all changes
        const updates = {
            name: document.getElementById('toolName').value,
            description: document.getElementById('toolDescription').value,
            category: document.getElementById('toolCategory').value,
            status: document.getElementById('toolStatus').value
            // Add more fields as needed
        };

        const response = await fetch(
            getApiUrl(`/prompt-engineer/enhanced-demo/tools/${toolId}`),
            {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                },
                body: JSON.stringify(updates)
            }
        );

        if (!response.ok) throw new Error('Save failed');

        showSuccess('Changes saved successfully');
        isDirty = false;
        await loadToolData();  // Reload

    } catch (error) {
        console.error('Save error:', error);
        showError('Failed to save changes');
    } finally {
        hideLoading();
    }
}

// Setup auto-save (draft)
function setupAutoSave() {
    setInterval(() => {
        if (isDirty) {
            saveAllChanges();
        }
    }, 60000);  // Auto-save every minute
}

// Warn before leaving with unsaved changes
function setupBeforeUnloadWarning() {
    window.addEventListener('beforeunload', (e) => {
        if (isDirty) {
            e.preventDefault();
            e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
            return e.returnValue;
        }
    });
}

// Utility: calculate success rate
function calculateSuccessRate(success, failure) {
    const total = success + failure;
    if (total === 0) return 100;
    return ((success / total) * 100).toFixed(1);
}

// Utility: escape HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
```

---

## 5. BACKEND API ROUTES

### 5.1 New Endpoints Required

**File:** `/opt/prompt-machine/api/src/routes/enhanced-demo.js`

Add the following endpoints:

```javascript
// ========================================
// LANDING PAGE
// ========================================

/**
 * GET /api/prompt-engineer/enhanced-demo/landing
 * Landing page data with user statistics
 */
router.get('/landing', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;

        // Fetch user statistics
        const statsQuery = `
            SELECT
                COUNT(*) as total_tools,
                COUNT(CASE WHEN d.status = 'active' THEN 1 END) as active_deployments,
                COALESCE(AVG(
                    CASE WHEN ta.quality_score IS NOT NULL
                    THEN ta.quality_score
                    END
                ), 0) as avg_quality,
                COALESCE(SUM(ta.total_executions), 0) as total_executions
            FROM projects p
            LEFT JOIN deployments d ON p.id = d.project_id
            LEFT JOIN tool_analytics_v2 ta ON p.id = ta.project_id
            WHERE p.user_id = $1
                AND p.metadata->>'pe_version' = '3.5.0'
        `;

        const statsResult = await query(statsQuery, [userId]);
        const stats = statsResult.rows[0];

        res.json({
            success: true,
            data: {
                module: {
                    name: 'PM-Enhanced-Demo',
                    version: '3.5.0',
                    status: 'production',
                    description: 'Revolutionary AI Tool Generation with Self-Optimization'
                },
                statistics: {
                    totalTools: parseInt(stats.total_tools) || 0,
                    activeDeployments: parseInt(stats.active_deployments) || 0,
                    averageQuality: parseFloat(stats.avg_quality) || 0,
                    totalExecutions: parseInt(stats.total_executions) || 0
                },
                capabilities: [
                    // ... capability data (same as existing endpoint)
                ],
                video: {
                    title: '5-Minute Introduction to PE v3.5.0',
                    embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',  // Replace with real video
                    duration: '5:32',
                    topics: [
                        'Understanding multi-layered prompts',
                        'Creating your first enhanced tool',
                        'Monetizing with premium fields',
                        'Deploying and managing tools'
                    ]
                },
                quickActions: [
                    {
                        id: 'create',
                        title: 'Create New Tool',
                        description: 'Build AI tools with advanced architecture',
                        icon: 'plus-circle',
                        url: '/ai-prompt-engineer/enhanced-demo.html',
                        color: 'green'
                    },
                    {
                        id: 'manage',
                        title: 'Manage My Tools',
                        description: 'View, edit, and deploy existing tools',
                        icon: 'cog',
                        url: '/ai-prompt-engineer/tool-manager-pe.html',
                        color: 'purple'
                    },
                    {
                        id: 'tutorial',
                        title: 'Watch Tutorial',
                        description: 'Learn PE v3.5.0 in 5 minutes',
                        icon: 'play-circle',
                        action: 'scroll-to-video',
                        color: 'blue'
                    }
                ]
            }
        });

    } catch (error) {
        logger.error('Landing page error:', error);
        res.status(500).json({
            error: 'Failed to load landing page data',
            message: 'Could not retrieve statistics'
        });
    }
});

// ========================================
// TOOL MANAGEMENT
// ========================================

/**
 * GET /api/prompt-engineer/enhanced-demo/tools
 * List all PE v3.5.0 tools for user with filtering
 */
router.get('/tools', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            page = 1,
            limit = 20,
            search = '',
            category = '',
            status = '',
            sortBy = 'updated',
            sortOrder = 'desc'
        } = req.query;

        const offset = (page - 1) * Math.min(limit, 100);

        // Build WHERE clause
        let whereConditions = ['p.user_id = $1', "p.metadata->>'pe_version' = '3.5.0'"];
        let queryParams = [userId];
        let paramIndex = 2;

        if (search) {
            whereConditions.push(`(p.name ILIKE $${paramIndex} OR p.description ILIKE $${paramIndex})`);
            queryParams.push(`%${search}%`);
            paramIndex++;
        }

        if (category) {
            whereConditions.push(`p.category = $${paramIndex}`);
            queryParams.push(category);
            paramIndex++;
        }

        if (status) {
            whereConditions.push(`p.status = $${paramIndex}`);
            queryParams.push(status);
            paramIndex++;
        }

        // Build ORDER BY clause
        const sortColumns = {
            name: 'p.name',
            created: 'p.created_at',
            updated: 'p.updated_at',
            executions: 'COALESCE(ta.total_executions, 0)'
        };
        const orderColumn = sortColumns[sortBy] || 'p.updated_at';
        const orderDirection = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        // Fetch tools
        const toolsQuery = `
            SELECT
                p.*,
                COUNT(tpl.id) as layer_count,
                COUNT(pf.id) as field_count,
                COUNT(CASE WHEN fp.access_level = 'premium' THEN 1 END) as premium_field_count,
                d.id as deployment_id,
                d.subdomain,
                d.deployed_url,
                d.status as deployment_status,
                d.deployed_at,
                ta.total_executions,
                ta.avg_rating,
                ta.last_executed_at,
                ta.unique_users,
                ta.total_revenue,
                ta.upgrade_rate
            FROM projects p
            LEFT JOIN tool_prompts_layered tpl ON p.id = tpl.project_id AND tpl.is_active = TRUE
            LEFT JOIN project_fields pf ON p.id = pf.project_id
            LEFT JOIN field_permissions fp ON pf.id = fp.field_id
            LEFT JOIN deployments d ON p.id = d.project_id AND d.status = 'active'
            LEFT JOIN tool_analytics_v2 ta ON p.id = ta.project_id
            WHERE ${whereConditions.join(' AND ')}
            GROUP BY p.id, d.id, ta.id
            ORDER BY ${orderColumn} ${orderDirection}
            LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `;

        queryParams.push(Math.min(limit, 100), offset);

        const toolsResult = await query(toolsQuery, queryParams);

        // Get total count
        const countQuery = `
            SELECT COUNT(DISTINCT p.id) as total
            FROM projects p
            WHERE ${whereConditions.join(' AND ')}
        `;
        const countResult = await query(countQuery, queryParams.slice(0, -2));
        const totalItems = parseInt(countResult.rows[0].total);

        // Get summary stats
        const summaryQuery = `
            SELECT
                COUNT(*) as total_tools,
                COUNT(CASE WHEN p.status = 'active' THEN 1 END) as active_tools,
                COUNT(CASE WHEN p.status = 'draft' THEN 1 END) as draft_tools,
                COALESCE(SUM(ta.total_executions), 0) as total_executions,
                COALESCE(SUM(ta.total_revenue), 0) as total_revenue
            FROM projects p
            LEFT JOIN tool_analytics_v2 ta ON p.id = ta.project_id
            WHERE p.user_id = $1 AND p.metadata->>'pe_version' = '3.5.0'
        `;
        const summaryResult = await query(summaryQuery, [userId]);
        const summary = summaryResult.rows[0];

        // Format tools data
        const tools = toolsResult.rows.map(row => ({
            id: row.id,
            name: row.name,
            slug: row.slug,
            description: row.description,
            category: row.category,
            status: row.status,
            version: row.version,
            architecture: {
                totalLayers: parseInt(row.layer_count) || 0,
                layerTypes: [],  // Could query separately if needed
                complexity: row.metadata?.complexity || 3
            },
            fields: {
                total: parseInt(row.field_count) || 0,
                premium: parseInt(row.premium_field_count) || 0,
                required: 0  // Could query separately if needed
            },
            deployment: {
                isDeployed: row.deployment_status === 'active',
                deployedUrl: row.deployed_url,
                deployedAt: row.deployed_at,
                sslStatus: row.deployment_status === 'active' ? 'active' : 'none'
            },
            statistics: {
                totalExecutions: parseInt(row.total_executions) || 0,
                avgRating: parseFloat(row.avg_rating) || 0,
                lastExecuted: row.last_executed_at,
                uniqueUsers: parseInt(row.unique_users) || 0
            },
            monetization: {
                hasPremiumFields: parseInt(row.premium_field_count) > 0,
                revenue: parseFloat(row.total_revenue) || 0,
                upgradeRate: parseFloat(row.upgrade_rate) || 0
            },
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            tags: row.metadata?.tags || []
        }));

        res.json({
            success: true,
            data: {
                tools,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages: Math.ceil(totalItems / limit),
                    totalItems,
                    itemsPerPage: parseInt(limit),
                    hasNext: offset + tools.length < totalItems,
                    hasPrev: page > 1
                },
                summary: {
                    totalTools: parseInt(summary.total_tools) || 0,
                    activeTools: parseInt(summary.active_tools) || 0,
                    draftTools: parseInt(summary.draft_tools) || 0,
                    totalExecutions: parseInt(summary.total_executions) || 0,
                    totalRevenue: parseFloat(summary.total_revenue) || 0
                }
            }
        });

    } catch (error) {
        logger.error('Tools list error:', error);
        res.status(500).json({
            error: 'Failed to retrieve tools',
            message: 'Could not load tool list'
        });
    }
});

/**
 * DELETE /api/prompt-engineer/enhanced-demo/tools/:id
 * Delete tool and all associated data
 */
router.delete('/tools/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Verify ownership
        const ownerCheck = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [id]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found',
                message: 'The requested tool does not exist'
            });
        }

        if (ownerCheck.rows[0].user_id !== userId && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Permission denied',
                message: 'You do not own this tool'
            });
        }

        // Count what will be deleted
        const countsQuery = `
            SELECT
                (SELECT COUNT(*) FROM tool_prompts_layered WHERE project_id = $1) as layers,
                (SELECT COUNT(*) FROM project_fields WHERE project_id = $1) as fields,
                (SELECT COUNT(*) FROM deployments WHERE project_id = $1) as deployments
        `;
        const counts = await query(countsQuery, [id]);
        const deleteCounts = counts.rows[0];

        // Delete project (CASCADE will handle related data)
        await query('DELETE FROM projects WHERE id = $1', [id]);

        logger.info(`Tool deleted: ${id} by user ${userId}`);

        res.json({
            success: true,
            message: 'Tool and all associated data deleted successfully',
            data: {
                deletedProjectId: id,
                deletedLayers: parseInt(deleteCounts.layers),
                deletedFields: parseInt(deleteCounts.fields),
                deletedDeployments: parseInt(deleteCounts.deployments)
            }
        });

    } catch (error) {
        logger.error('Tool deletion error:', error);
        res.status(500).json({
            error: 'Failed to delete tool',
            message: 'Could not delete the tool'
        });
    }
});

/**
 * PATCH /api/prompt-engineer/enhanced-demo/tools/:id/status
 * Update tool status (active/draft/testing)
 */
router.patch('/tools/:id/status', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        const userId = req.user.id;

        // Validate status
        const validStatuses = ['active', 'draft', 'testing'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                error: 'Invalid status',
                message: `Status must be one of: ${validStatuses.join(', ')}`
            });
        }

        // Verify ownership
        const ownerCheck = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [id]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found'
            });
        }

        if (ownerCheck.rows[0].user_id !== userId && req.user.role !== 'superadmin') {
            return res.status(403).json({
                error: 'Permission denied'
            });
        }

        // Update status
        const result = await query(
            'UPDATE projects SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, status, updated_at',
            [status, id]
        );

        res.json({
            success: true,
            message: 'Tool status updated successfully',
            data: result.rows[0]
        });

    } catch (error) {
        logger.error('Status update error:', error);
        res.status(500).json({
            error: 'Failed to update status'
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/tools/:id/deploy
 * Deploy or undeploy tool
 */
router.post('/tools/:id/deploy', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const { action, subdomain, customDomain } = req.body;
        const userId = req.user.id;

        // Verify ownership and get project
        const projectResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (projectResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found or permission denied'
            });
        }

        const project = projectResult.rows[0];

        if (action === 'deploy') {
            // Deploy logic (integrate with deploymentService.js)
            const finalSubdomain = subdomain || project.slug;

            // Check if subdomain already exists
            const existingDeploy = await query(
                'SELECT id FROM deployments WHERE subdomain = $1 AND status = $2',
                [finalSubdomain, 'active']
            );

            if (existingDeploy.rows.length > 0) {
                return res.status(409).json({
                    error: 'Subdomain already in use',
                    message: `The subdomain "${finalSubdomain}" is already deployed`
                });
            }

            // Create deployment record
            const deployResult = await query(
                `INSERT INTO deployments (project_id, user_id, subdomain, deployed_url, status, deployed_at)
                 VALUES ($1, $2, $3, $4, $5, NOW())
                 RETURNING *`,
                [
                    id,
                    userId,
                    finalSubdomain,
                    `https://${finalSubdomain}.tool.prompt-machine.com`,
                    'active'
                ]
            );

            const deployment = deployResult.rows[0];

            // TODO: Integrate with deploymentService.js for actual deployment
            // await deploymentService.deployTool(deployment.id, project, finalSubdomain);

            res.json({
                success: true,
                message: 'Tool deployed successfully',
                data: {
                    deploymentId: deployment.id,
                    deployedUrl: deployment.deployed_url,
                    status: deployment.status,
                    deployedAt: deployment.deployed_at,
                    sslStatus: 'pending'
                }
            });

        } else if (action === 'undeploy') {
            // Undeploy logic
            await query(
                'UPDATE deployments SET status = $1, updated_at = NOW() WHERE project_id = $2 AND user_id = $3',
                ['inactive', id, userId]
            );

            res.json({
                success: true,
                message: 'Tool undeployed successfully',
                data: {
                    status: 'inactive'
                }
            });

        } else {
            return res.status(400).json({
                error: 'Invalid action',
                message: 'Action must be "deploy" or "undeploy"'
            });
        }

    } catch (error) {
        logger.error('Deployment error:', error);
        res.status(500).json({
            error: 'Deployment failed',
            message: error.message
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/tools/:id/duplicate
 * Duplicate an existing tool
 */
router.post('/tools/:id/duplicate', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Get original tool
        const originalResult = await query(
            'SELECT * FROM projects WHERE id = $1 AND user_id = $2',
            [id, userId]
        );

        if (originalResult.rows.length === 0) {
            return res.status(404).json({
                error: 'Tool not found'
            });
        }

        const original = originalResult.rows[0];
        const newId = uuidv4();
        const newSlug = `${original.slug}-copy-${Date.now()}`;

        // Duplicate project
        const newProjectResult = await query(
            `INSERT INTO projects
             (id, user_id, name, slug, description, category, status, version, metadata, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
             RETURNING *`,
            [
                newId,
                userId,
                `${original.name} (Copy)`,
                newSlug,
                original.description,
                original.category,
                'draft',  // Always start as draft
                '1.0.0',
                original.metadata
            ]
        );

        // Duplicate prompt layers
        const layersResult = await query(
            'SELECT * FROM tool_prompts_layered WHERE project_id = $1',
            [id]
        );

        for (const layer of layersResult.rows) {
            await query(
                `INSERT INTO tool_prompts_layered
                 (project_id, layer_type, layer_name, layer_order, prompt_text, system_context,
                  model, temperature, max_tokens, output_format, is_active, metadata)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
                [
                    newId,
                    layer.layer_type,
                    layer.layer_name,
                    layer.layer_order,
                    layer.prompt_text,
                    layer.system_context,
                    layer.model,
                    layer.temperature,
                    layer.max_tokens,
                    layer.output_format,
                    layer.is_active,
                    layer.metadata
                ]
            );
        }

        // Duplicate fields
        const fieldsResult = await query(
            'SELECT * FROM project_fields WHERE project_id = $1',
            [id]
        );

        for (const field of fieldsResult.rows) {
            const newFieldId = uuidv4();
            await query(
                `INSERT INTO project_fields
                 (id, project_id, field_name, field_label, field_type, field_description,
                  field_required, field_order, default_value, validation_rules)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    newFieldId,
                    newId,
                    field.field_name,
                    field.field_label,
                    field.field_type,
                    field.field_description,
                    field.field_required,
                    field.field_order,
                    field.default_value,
                    field.validation_rules
                ]
            );

            // Duplicate field permissions if exists
            const permResult = await query(
                'SELECT * FROM field_permissions WHERE field_id = $1',
                [field.id]
            );

            if (permResult.rows.length > 0) {
                const perm = permResult.rows[0];
                await query(
                    `INSERT INTO field_permissions
                     (field_id, access_level, upgrade_prompt, metadata)
                     VALUES ($1, $2, $3, $4)`,
                    [newFieldId, perm.access_level, perm.upgrade_prompt, perm.metadata]
                );
            }
        }

        logger.info(`Tool duplicated: ${id} -> ${newId} by user ${userId}`);

        res.json({
            success: true,
            message: 'Tool duplicated successfully',
            data: {
                newToolId: newId,
                newSlug: newSlug
            }
        });

    } catch (error) {
        logger.error('Duplication error:', error);
        res.status(500).json({
            error: 'Failed to duplicate tool',
            message: error.message
        });
    }
});

/**
 * PUT /api/prompt-engineer/enhanced-demo/tools/:id
 * Update tool basic information
 */
router.put('/tools/:id', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, category, tags, status, metadata } = req.body;
        const userId = req.user.id;

        // Verify ownership
        const ownerCheck = await query(
            'SELECT user_id, metadata FROM projects WHERE id = $1',
            [id]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Tool not found' });
        }

        if (ownerCheck.rows[0].user_id !== userId && req.user.role !== 'superadmin') {
            return res.status(403).json({ error: 'Permission denied' });
        }

        // Build update
        const updates = [];
        const params = [];
        let paramIndex = 1;
        const updatedFields = [];

        if (name !== undefined) {
            updates.push(`name = $${paramIndex++}`);
            params.push(name);
            updatedFields.push('name');
        }

        if (description !== undefined) {
            updates.push(`description = $${paramIndex++}`);
            params.push(description);
            updatedFields.push('description');
        }

        if (category !== undefined) {
            updates.push(`category = $${paramIndex++}`);
            params.push(category);
            updatedFields.push('category');
        }

        if (status !== undefined) {
            updates.push(`status = $${paramIndex++}`);
            params.push(status);
            updatedFields.push('status');
        }

        if (metadata !== undefined || tags !== undefined) {
            const currentMetadata = ownerCheck.rows[0].metadata || {};
            const newMetadata = {
                ...currentMetadata,
                ...metadata,
                ...(tags !== undefined ? { tags } : {})
            };
            updates.push(`metadata = $${paramIndex++}`);
            params.push(JSON.stringify(newMetadata));
            updatedFields.push('metadata');
        }

        if (updates.length === 0) {
            return res.status(400).json({
                error: 'No updates provided'
            });
        }

        updates.push('updated_at = NOW()');
        params.push(id);

        const updateQuery = `
            UPDATE projects
            SET ${updates.join(', ')}
            WHERE id = $${paramIndex}
            RETURNING id, updated_at
        `;

        const result = await query(updateQuery, params);

        res.json({
            success: true,
            message: 'Tool updated successfully',
            data: {
                id: result.rows[0].id,
                updatedFields,
                updatedAt: result.rows[0].updated_at
            }
        });

    } catch (error) {
        logger.error('Tool update error:', error);
        res.status(500).json({
            error: 'Failed to update tool',
            message: error.message
        });
    }
});

/**
 * PUT /api/prompt-engineer/enhanced-demo/tools/:id/layers/:layerId
 * Update a specific prompt layer
 */
router.put('/tools/:toolId/layers/:layerId', authenticate, async (req, res) => {
    try {
        const { toolId, layerId } = req.params;
        const { layerName, promptText, systemContext, model, temperature, maxTokens, metadata } = req.body;
        const userId = req.user.id;

        // Verify ownership
        const ownerCheck = await query(
            `SELECT p.user_id
             FROM tool_prompts_layered tpl
             JOIN projects p ON tpl.project_id = p.id
             WHERE tpl.id = $1 AND p.id = $2`,
            [layerId, toolId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Layer not found' });
        }

        if (ownerCheck.rows[0].user_id !== userId && req.user.role !== 'superadmin') {
            return res.status(403).json({ error: 'Permission denied' });
        }

        // Build update
        const updates = [];
        const params = [];
        let paramIndex = 1;

        if (layerName !== undefined) {
            updates.push(`layer_name = $${paramIndex++}`);
            params.push(layerName);
        }

        if (promptText !== undefined) {
            updates.push(`prompt_text = $${paramIndex++}`);
            params.push(promptText);
        }

        if (systemContext !== undefined) {
            updates.push(`system_context = $${paramIndex++}`);
            params.push(systemContext);
        }

        if (model !== undefined) {
            updates.push(`model = $${paramIndex++}`);
            params.push(model);
        }

        if (temperature !== undefined) {
            updates.push(`temperature = $${paramIndex++}`);
            params.push(temperature);
        }

        if (maxTokens !== undefined) {
            updates.push(`max_tokens = $${paramIndex++}`);
            params.push(maxTokens);
        }

        if (metadata !== undefined) {
            updates.push(`metadata = $${paramIndex++}`);
            params.push(JSON.stringify(metadata));
        }

        if (updates.length === 0) {
            return res.status(400).json({ error: 'No updates provided' });
        }

        updates.push('updated_at = NOW()');
        params.push(layerId);

        const updateQuery = `
            UPDATE tool_prompts_layered
            SET ${updates.join(', ')}
            WHERE id = $${paramIndex}
            RETURNING id, updated_at
        `;

        const result = await query(updateQuery, params);

        res.json({
            success: true,
            message: 'Prompt layer updated successfully',
            data: {
                layerId: result.rows[0].id,
                updatedAt: result.rows[0].updated_at
            }
        });

    } catch (error) {
        logger.error('Layer update error:', error);
        res.status(500).json({
            error: 'Failed to update layer',
            message: error.message
        });
    }
});

/**
 * POST /api/prompt-engineer/enhanced-demo/tools/:id/test
 * Test tool execution with provided inputs
 */
router.post('/tools/:id/test', authenticate, async (req, res) => {
    try {
        const { id } = req.params;
        const { inputs } = req.body;
        const userId = req.user.id;

        // Verify ownership
        const ownerCheck = await query(
            'SELECT user_id FROM projects WHERE id = $1',
            [id]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Tool not found' });
        }

        if (ownerCheck.rows[0].user_id !== userId && req.user.role !== 'superadmin') {
            return res.status(403).json({ error: 'Permission denied' });
        }

        // Get prompt layers
        const layersResult = await query(
            `SELECT * FROM tool_prompts_layered
             WHERE project_id = $1 AND is_active = TRUE
             ORDER BY layer_order ASC`,
            [id]
        );

        const layers = layersResult.rows;

        if (layers.length === 0) {
            return res.status(400).json({
                error: 'No active prompt layers',
                message: 'Tool must have at least one active layer'
            });
        }

        // Execute each layer
        const layerOutputs = [];
        let totalExecutionTime = 0;
        let totalTokens = 0;
        let previousOutput = null;

        for (const layer of layers) {
            const startTime = Date.now();

            // Replace placeholders in prompt
            let prompt = layer.prompt_text;
            Object.keys(inputs).forEach(key => {
                const regex = new RegExp(`{{${key}}}`, 'g');
                prompt = prompt.replace(regex, inputs[key]);
            });

            // Add previous layer output if exists
            if (previousOutput && layer.depends_on) {
                prompt += `\n\nPrevious Analysis:\n${previousOutput}`;
            }

            // Execute with Claude
            try {
                const response = await anthropic.messages.create({
                    model: layer.model || MODEL,
                    max_tokens: layer.max_tokens || MAX_TOKENS,
                    temperature: layer.temperature || 0.7,
                    system: layer.system_context || '',
                    messages: [{
                        role: 'user',
                        content: prompt
                    }]
                });

                const output = response.content[0].text;
                const executionTime = Date.now() - startTime;

                layerOutputs.push({
                    layerName: layer.layer_name,
                    output,
                    executionTime
                });

                totalExecutionTime += executionTime;
                totalTokens += response.usage.input_tokens + response.usage.output_tokens;
                previousOutput = output;

            } catch (error) {
                logger.error(`Layer execution error (${layer.layer_name}):`, error);

                layerOutputs.push({
                    layerName: layer.layer_name,
                    error: error.message,
                    executionTime: Date.now() - startTime
                });
            }
        }

        // Calculate cost (Claude pricing)
        const inputCostPer1k = 0.003;   // Sonnet pricing
        const outputCostPer1k = 0.015;
        const estimatedCost = (totalTokens / 1000) * ((inputCostPer1k + outputCostPer1k) / 2);

        res.json({
            success: true,
            data: {
                executionId: uuidv4(),
                results: {
                    layerOutputs,
                    finalOutput: previousOutput,
                    totalExecutionTime,
                    tokensUsed: totalTokens,
                    estimatedCost
                }
            }
        });

    } catch (error) {
        logger.error('Test execution error:', error);
        res.status(500).json({
            error: 'Test failed',
            message: error.message
        });
    }
});
```

---

## 6. INTEGRATION POINTS

### 6.1 Navigation Integration

**Update:** `/opt/prompt-machine/frontend/ai-prompt-engineer/index.html`

Add new card for Enhanced Demo:

```html
<!-- PM-Enhanced-Demo v3.5.0 Card -->
<div class="builder-card relative bg-white rounded-2xl shadow-lg p-8 border-2 border-transparent hover:border-purple-400">
    <div class="badge bg-gradient-to-r from-purple-600 to-indigo-600">
        <i class="fas fa-star mr-1"></i>ADVANCED
    </div>

    <div class="text-center mb-6">
        <div class="w-20 h-20 mx-auto mb-4 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-full flex items-center justify-center">
            <i class="fas fa-brain text-3xl text-white"></i>
        </div>
        <h2 class="text-2xl font-bold text-gray-900 mb-2">PM-Enhanced-Demo</h2>
        <p class="text-sm text-purple-600 italic font-semibold">v3.5.0 Production</p>
        <p class="text-xs text-gray-500 mt-1">"Revolutionary AI with Self-Optimization"</p>
    </div>

    <div class="space-y-4 mb-8">
        <div class="flex items-start">
            <i class="fas fa-check-circle text-purple-500 mt-1 mr-3"></i>
            <div>
                <p class="text-sm font-semibold text-gray-900">Multi-Layered Prompts</p>
                <p class="text-xs text-gray-600">Sophisticated AI architectures</p>
            </div>
        </div>
        <div class="flex items-start">
            <i class="fas fa-check-circle text-purple-500 mt-1 mr-3"></i>
            <div>
                <p class="text-sm font-semibold text-gray-900">Self-Optimization</p>
                <p class="text-xs text-gray-600">AI improves its own prompts</p>
            </div>
        </div>
        <div class="flex items-start">
            <i class="fas fa-check-circle text-purple-500 mt-1 mr-3"></i>
            <div>
                <p class="text-sm font-semibold text-gray-900">Premium Monetization</p>
                <p class="text-xs text-gray-600">Field-level access control</p>
            </div>
        </div>
    </div>

    <div class="space-y-2">
        <a href="/ai-prompt-engineer/pe-landing.html"
           class="block w-full text-center px-6 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg font-semibold hover:from-purple-700 hover:to-indigo-700 transition shadow-md">
            <i class="fas fa-rocket mr-2"></i>Get Started
        </a>
    </div>

    <div class="mt-4 pt-4 border-t border-gray-200">
        <div class="flex items-center justify-between text-xs text-gray-500">
            <span><i class="fas fa-clock mr-1"></i>5-10 min setup</span>
            <span><i class="fas fa-layer-group mr-1"></i>Multi-layered</span>
        </div>
    </div>
</div>
```

### 6.2 Breadcrumb Integration

**All new pages should include breadcrumbs:**

```html
<!-- pe-landing.html -->
<div id="breadcrumbContainer" data-breadcrumbs='[
    {"label": "Dashboard", "url": "/user/"},
    {"label": "AI Prompt Engineer", "url": "/ai-prompt-engineer/"},
    {"label": "PM-Enhanced-Demo v3.5.0", "url": "/ai-prompt-engineer/pe-landing.html"}
]'></div>

<!-- tool-manager-pe.html -->
<div id="breadcrumbContainer" data-breadcrumbs='[
    {"label": "Dashboard", "url": "/user/"},
    {"label": "AI Prompt Engineer", "url": "/ai-prompt-engineer/"},
    {"label": "PM-Enhanced-Demo", "url": "/ai-prompt-engineer/pe-landing.html"},
    {"label": "Tool Manager", "url": "/ai-prompt-engineer/tool-manager-pe.html"}
]'></div>

<!-- tool-editor-pe.html -->
<div id="breadcrumbContainer" data-breadcrumbs='[
    {"label": "Dashboard", "url": "/user/"},
    {"label": "AI Prompt Engineer", "url": "/ai-prompt-engineer/"},
    {"label": "PM-Enhanced-Demo", "url": "/ai-prompt-engineer/pe-landing.html"},
    {"label": "Tool Manager", "url": "/ai-prompt-engineer/tool-manager-pe.html"},
    {"label": "Edit Tool", "url": "#"}
]'></div>
```

### 6.3 Security Integration

**Permissions Required:**

- **Landing Page**: Any authenticated user
- **Tool Manager**: Any authenticated user (sees only their own tools)
- **Tool Editor**: Tool owner OR superadmin
- **Delete Tool**: Tool owner OR superadmin (with double confirmation)
- **Deploy Tool**: Tool owner OR superadmin (requires active subscription if monetization enabled)

**Security-architect should:**
1. Define role-based access control for each endpoint
2. Implement package-based feature gating (if PE v3.5.0 requires premium subscription)
3. Add audit logging for destructive operations (delete, deploy)
4. Implement rate limiting for AI test executions
5. Add CSRF protection for state-changing operations

### 6.4 Database Integration

**All database operations use existing tables:**

- `projects` - Tool metadata
- `tool_prompts_layered` - Multi-layered prompts
- `project_fields` - Input fields
- `field_permissions` - Premium field access
- `deployments` - Deployment records
- `tool_analytics_v2` - Usage analytics
- `ai_optimization_metrics` - Performance metrics

**No new tables required** - everything integrates with existing schema.

---

## 7. FILE DELIVERABLES

### 7.1 New Files to Create

```
/opt/prompt-machine/frontend/ai-prompt-engineer/
├── pe-landing.html           [NEW] - Landing page
├── tool-manager-pe.html      [NEW] - Tool management interface
└── tool-editor-pe.html       [NEW] - Tool editor

/opt/prompt-machine/api/src/routes/
└── enhanced-demo.js          [UPDATE] - Add new endpoints
```

### 7.2 Files to Update

```
/opt/prompt-machine/frontend/ai-prompt-engineer/
└── index.html                [UPDATE] - Add PE v3.5.0 card

/opt/prompt-machine/api/src/
└── index.js                  [VERIFY] - Route already mounted
```

---

## 8. TESTING STRATEGY

### 8.1 Frontend Testing

**Landing Page:**
- [ ] Loads statistics correctly
- [ ] All capability cards render
- [ ] Video embed works
- [ ] Action cards navigate correctly
- [ ] First-time user modal triggers
- [ ] Responsive design on mobile/tablet

**Tool Manager:**
- [ ] Tools list loads with pagination
- [ ] Filters work (search, category, status)
- [ ] Sorting works (all columns)
- [ ] Edit button navigates to editor
- [ ] Deploy/Undeploy toggles correctly
- [ ] Delete requires double confirmation
- [ ] Duplicate creates new tool
- [ ] Empty state shows when no tools

**Tool Editor:**
- [ ] Loads tool data correctly
- [ ] All tabs display data
- [ ] Layer editing modal works
- [ ] Field editing works
- [ ] Test execution displays results
- [ ] Save changes persists data
- [ ] Unsaved changes warning triggers
- [ ] Breadcrumb navigation works

### 8.2 Backend Testing

**API Endpoints:**
- [ ] `/landing` returns correct statistics
- [ ] `/tools` paginates correctly
- [ ] `/tools` filters work (all parameters)
- [ ] `/tools/:id` returns complete data
- [ ] `DELETE /tools/:id` removes all related data
- [ ] `PATCH /tools/:id/status` validates status
- [ ] `POST /tools/:id/deploy` creates deployment
- [ ] `POST /tools/:id/duplicate` copies all layers
- [ ] `PUT /tools/:id` updates basic info
- [ ] `PUT /tools/:id/layers/:layerId` updates layer
- [ ] `POST /tools/:id/test` executes all layers

**Security Testing:**
- [ ] Non-owners cannot access other's tools
- [ ] Superadmin can access all tools
- [ ] CSRF protection works
- [ ] Rate limiting prevents abuse
- [ ] SQL injection prevented (parameterized queries)
- [ ] XSS prevented (sanitized outputs)

### 8.3 Integration Testing

**Full User Journey:**
1. User logs in → Dashboard
2. Clicks "AI Prompt Engineer" → Module selection
3. Clicks "PM-Enhanced-Demo" → Landing page
4. Views statistics and capabilities → Data loads
5. Clicks "Manage My Tools" → Tool manager
6. Filters tools by category → List updates
7. Clicks "Edit" on a tool → Editor loads
8. Modifies a prompt layer → Changes save
9. Tests tool execution → Results display
10. Deploys tool → Deployment succeeds
11. Returns to manager → Status shows "Deployed"
12. Clicks "Create New Tool" → Enhanced demo
13. Generates new tool → Success
14. Tool appears in manager → List updated

---

## 9. RECOMMENDATIONS

### 9.1 For security-architect

**Priority Tasks:**

1. **Endpoint Permissions** - Define RBAC for all new endpoints
2. **Audit Logging** - Log all destructive operations (delete, deploy, undeploy)
3. **Rate Limiting** - Prevent abuse of AI test execution endpoint
4. **Package Gating** - Determine if PE v3.5.0 requires premium subscription
5. **CSRF Protection** - Ensure all POST/PUT/PATCH/DELETE endpoints are protected
6. **Input Validation** - Add express-validator rules for all request bodies

**Security Considerations:**

```javascript
// Example permission check for delete
router.delete('/tools/:id', authenticate, async (req, res) => {
    // 1. Verify ownership
    const ownerCheck = await verifyToolOwnership(req.params.id, req.user.id);
    if (!ownerCheck && req.user.role !== 'superadmin') {
        return res.status(403).json({ error: 'Permission denied' });
    }

    // 2. Log audit event
    await auditLog.create({
        userId: req.user.id,
        action: 'DELETE_TOOL',
        resourceId: req.params.id,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
    });

    // 3. Proceed with deletion
    // ...
});
```

### 9.2 For gui-developer

**Priority Tasks:**

1. **Create Landing Page** (`pe-landing.html`)
   - Use existing `enhanced-demo.html` as design reference
   - Implement all sections from architecture
   - Ensure mobile responsiveness

2. **Create Tool Manager** (`tool-manager-pe.html`)
   - Table/grid layout with filters
   - Action buttons with tooltips
   - Pagination controls
   - Empty state handling

3. **Create Tool Editor** (`tool-editor-pe.html`)
   - Tab-based interface
   - Modal for layer editing
   - Test modal with results display
   - Auto-save functionality

4. **Update Index** (`index.html`)
   - Add PM-Enhanced-Demo card
   - Ensure consistent styling

**Design Guidelines:**

- **Color Scheme**: Purple gradient (#667eea to #764ba2)
- **Typography**: System fonts with Tailwind classes
- **Icons**: Font Awesome 6.4.0
- **Spacing**: Consistent with existing pages (p-4, m-6, gap-8)
- **Animations**: Subtle hover effects (transition-all duration-300)
- **Responsive**: Mobile-first approach (sm:, md:, lg: breakpoints)

**Component Reuse:**

- Use existing header component (`/components/header.js`)
- Use existing breadcrumb component (`/components/breadcrumb.js`)
- Use existing auto-init component (`/components/auto-init.js`)
- Follow existing card patterns from other pages

### 9.3 For backend-developer

**Priority Tasks:**

1. **Implement New Endpoints** in `enhanced-demo.js`:
   - `/landing` - Statistics and module info
   - `/tools` - List with filters/pagination
   - `/tools/:id` - Get single tool (already exists, verify)
   - `DELETE /tools/:id` - Delete tool
   - `PATCH /tools/:id/status` - Update status
   - `POST /tools/:id/deploy` - Deploy/undeploy
   - `POST /tools/:id/duplicate` - Duplicate tool
   - `PUT /tools/:id` - Update basic info
   - `PUT /tools/:id/layers/:layerId` - Update layer
   - `POST /tools/:id/test` - Test execution

2. **Database Query Optimization**:
   - Add indexes if needed (check `tool_prompts_layered`, `deployments`)
   - Use JOINs efficiently in tools list query
   - Consider caching for statistics queries

3. **Integration with deploymentService.js**:
   - Complete the deploy/undeploy logic
   - Handle subdomain validation
   - SSL certificate generation (if not already implemented)

**Code Quality:**

- Use parameterized queries (already done in examples)
- Add comprehensive error handling
- Log important events with winston logger
- Include JSDoc comments for all functions
- Validate inputs with express-validator

---

## 10. SUCCESS CRITERIA

### 10.1 Functional Requirements

- [ ] Landing page loads without errors
- [ ] Statistics display correctly
- [ ] Tool manager lists all user's PE v3.5.0 tools
- [ ] Filtering and sorting work correctly
- [ ] Edit, deploy, duplicate, delete operations succeed
- [ ] Tool editor loads complete tool data
- [ ] Layer editing persists changes
- [ ] Test execution works for all layers
- [ ] Deployment creates valid subdomain URLs
- [ ] Breadcrumbs navigate correctly

### 10.2 Non-Functional Requirements

- [ ] Pages load in < 2 seconds
- [ ] Mobile responsive (tested on 320px, 768px, 1024px)
- [ ] Cross-browser compatible (Chrome, Firefox, Safari, Edge)
- [ ] Accessible (WCAG 2.1 Level AA)
- [ ] SEO-friendly (meta tags, semantic HTML)
- [ ] No console errors or warnings
- [ ] Consistent with existing design system

### 10.3 Security Requirements

- [ ] RBAC enforced on all endpoints
- [ ] CSRF protection active
- [ ] SQL injection prevented
- [ ] XSS prevented
- [ ] Rate limiting configured
- [ ] Audit logging implemented
- [ ] Input validation active

---

## 11. DEPLOYMENT PLAN

### Phase 1: Backend Development
1. Implement all new API endpoints
2. Test with Postman/curl
3. Verify database operations
4. Add logging and error handling

### Phase 2: Frontend Development
1. Create pe-landing.html
2. Create tool-manager-pe.html
3. Create tool-editor-pe.html
4. Update index.html

### Phase 3: Integration
1. Connect frontend to backend APIs
2. Test all user flows
3. Fix bugs and edge cases
4. Verify security measures

### Phase 4: Testing
1. Run manual QA tests
2. Test on multiple devices/browsers
3. Performance testing
4. Security testing

### Phase 5: Production Deployment
1. Merge to main branch
2. Deploy to production
3. Monitor logs for errors
4. Collect user feedback

---

## 12. MAINTENANCE & FUTURE ENHANCEMENTS

### Future Features (Post-MVP)

1. **Bulk Operations**
   - Select multiple tools for batch delete/deploy
   - Export tools as templates

2. **Advanced Analytics Dashboard**
   - Charts showing tool usage over time
   - Performance metrics per layer
   - User engagement analytics

3. **Template Marketplace**
   - Share tools as templates
   - Browse community templates
   - One-click template installation

4. **Version Control**
   - Track tool version history
   - Rollback to previous versions
   - Compare versions side-by-side

5. **Collaboration Features**
   - Share tools with team members
   - Real-time collaborative editing
   - Comment threads on layers

6. **A/B Testing Interface**
   - Visual A/B test setup
   - Results comparison
   - Automatic winner selection

7. **API Access**
   - Generate API keys for tools
   - Programmatic tool execution
   - Webhook integrations

---

## APPENDIX A: API ENDPOINT SUMMARY

```
┌─────────────────────────────────────────────────────────────────┐
│                    API ENDPOINTS SUMMARY                         │
├──────────────┬─────────────────────────────────────────────────┤
│ METHOD       │ ENDPOINT                                         │
├──────────────┼─────────────────────────────────────────────────┤
│ GET          │ /api/prompt-engineer/enhanced-demo/landing       │
│ GET          │ /api/prompt-engineer/enhanced-demo/tools         │
│ GET          │ /api/prompt-engineer/enhanced-demo/tools/:id     │
│ DELETE       │ /api/prompt-engineer/enhanced-demo/tools/:id     │
│ PATCH        │ /api/prompt-engineer/enhanced-demo/tools/:id/... │
│              │   .../status                                     │
│ POST         │ /api/prompt-engineer/enhanced-demo/tools/:id/... │
│              │   .../deploy                                     │
│ POST         │ /api/prompt-engineer/enhanced-demo/tools/:id/... │
│              │   .../duplicate                                  │
│ POST         │ /api/prompt-engineer/enhanced-demo/tools/:id/... │
│              │   .../test                                       │
│ PUT          │ /api/prompt-engineer/enhanced-demo/tools/:id     │
│ PUT          │ /api/prompt-engineer/enhanced-demo/tools/:id/... │
│              │   .../layers/:layerId                            │
└──────────────┴─────────────────────────────────────────────────┘
```

---

## APPENDIX B: DATABASE QUERIES REFERENCE

### Get User's PE v3.5.0 Tools Count
```sql
SELECT COUNT(*)
FROM projects
WHERE user_id = $1
  AND metadata->>'pe_version' = '3.5.0';
```

### Get Tool with All Layers and Fields
```sql
-- Projects
SELECT * FROM projects WHERE id = $1;

-- Layers
SELECT * FROM tool_prompts_layered
WHERE project_id = $1
  AND is_active = TRUE
ORDER BY layer_order ASC;

-- Fields
SELECT pf.*, fp.access_level, fp.upgrade_prompt
FROM project_fields pf
LEFT JOIN field_permissions fp ON pf.id = fp.field_id
WHERE pf.project_id = $1
ORDER BY pf.field_order ASC;

-- Deployment
SELECT * FROM deployments
WHERE project_id = $1
  AND status = 'active'
ORDER BY deployed_at DESC
LIMIT 1;

-- Analytics
SELECT * FROM tool_analytics_v2
WHERE project_id = $1;
```

### Delete Tool and All Related Data
```sql
-- Cascade delete handles this automatically
DELETE FROM projects WHERE id = $1;

-- Manual cleanup if cascade not configured:
DELETE FROM tool_prompts_layered WHERE project_id = $1;
DELETE FROM field_permissions WHERE field_id IN (
    SELECT id FROM project_fields WHERE project_id = $1
);
DELETE FROM project_fields WHERE project_id = $1;
DELETE FROM deployments WHERE project_id = $1;
DELETE FROM tool_analytics_v2 WHERE project_id = $1;
DELETE FROM ai_optimization_metrics WHERE project_id = $1;
```

---

## APPENDIX C: COMPONENT CODE SNIPPETS

### Loading Spinner
```html
<div class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center" id="loadingOverlay">
    <div class="bg-white rounded-2xl p-8 text-center">
        <i class="fas fa-spinner fa-spin text-6xl text-purple-600 mb-4"></i>
        <p class="text-xl font-semibold text-gray-900">Loading...</p>
    </div>
</div>
```

### Success Toast
```html
<div class="fixed top-4 right-4 bg-green-100 border border-green-400 text-green-800 px-6 py-4 rounded-lg shadow-lg z-50" id="successToast">
    <div class="flex items-center">
        <i class="fas fa-check-circle text-2xl mr-3"></i>
        <div>
            <p class="font-semibold">Success!</p>
            <p class="text-sm">Operation completed successfully</p>
        </div>
    </div>
</div>
```

### Error Toast
```html
<div class="fixed top-4 right-4 bg-red-100 border border-red-400 text-red-800 px-6 py-4 rounded-lg shadow-lg z-50" id="errorToast">
    <div class="flex items-center">
        <i class="fas fa-exclamation-circle text-2xl mr-3"></i>
        <div>
            <p class="font-semibold">Error</p>
            <p class="text-sm">Something went wrong</p>
        </div>
    </div>
</div>
```

### Confirmation Modal
```html
<div class="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center hidden" id="confirmModal">
    <div class="bg-white rounded-2xl p-8 max-w-md">
        <div class="text-center mb-6">
            <i class="fas fa-exclamation-triangle text-6xl text-yellow-500 mb-4"></i>
            <h3 class="text-2xl font-bold text-gray-900 mb-2">Are you sure?</h3>
            <p class="text-gray-600">This action cannot be undone.</p>
        </div>
        <div class="flex gap-4">
            <button onclick="closeConfirmModal()" class="flex-1 px-6 py-3 bg-gray-200 text-gray-800 rounded-lg font-semibold hover:bg-gray-300">
                Cancel
            </button>
            <button onclick="confirmAction()" class="flex-1 px-6 py-3 bg-red-600 text-white rounded-lg font-semibold hover:bg-red-700">
                Confirm
            </button>
        </div>
    </div>
</div>
```

---

## DOCUMENT METADATA

**Version:** 1.0
**Created:** October 18, 2025
**Author:** AI Agent Architect
**Status:** Ready for Implementation
**Estimated Development Time:**
- Backend: 12-16 hours
- Frontend: 16-20 hours
- Testing: 8-12 hours
- **Total: 36-48 hours**

**Dependencies:**
- Existing Prompt Machine v4.0.1 infrastructure
- PostgreSQL database with migration-enhanced-demo-v3.5.0.sql applied
- Anthropic Claude API access
- Node.js + Express backend
- Tailwind CSS frontend

**Review Required By:**
- [ ] security-architect - Security and permissions
- [ ] gui-developer - UI/UX implementation
- [ ] backend-developer - API implementation
- [ ] qa-tester - Testing strategy validation

---

**END OF ARCHITECTURE DOCUMENT**
