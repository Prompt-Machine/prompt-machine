# Package Manager - Current State & Requirements

**Date:** 2025-11-13
**Status:** ⚠️ Database Ready, UI Needs Enhancement

---

## System Architecture ✅

The database is properly structured for a complete package-based monetization system:

### Database Tables (All Present)

```
monetization_packages (✅ Complete)
├── Package details (name, slug, pricing, trial)
├── Configuration (is_customizable, allow_module_selection)
└── Sorting and status

modules (✅ Complete)
├── Module definitions (InstaVibe, Prompt Engineer, Analytics, etc.)
└── Module metadata

module_features (✅ Complete)
├── Feature definitions per module
├── Feature types and settings
└── Default values in JSONB

package_modules (✅ Present, Simple)
├── Links packages to modules
└── is_enabled flag only

package_features (✅ Complete - THIS IS KEY)
├── Links packages to specific features
├── feature_value (stores limits/config)
└── WHERE THE LIMITS ARE STORED
```

---

## How It Works (User Perspective)

### Current Flow ✅

1. **User gets assigned a package** (Free, Professional, Enterprise)
2. **System checks user's package**
3. **Gets features from `package_features`**
4. **Reads feature limits** (e.g., project_limit = 100)
5. **Enforces limits** in the application

**Example:**
```sql
-- User has "Free" package
-- Free package has InstaVibe module
-- InstaVibe "Project Limit" feature = 100

SELECT feature_value
FROM package_features pf
JOIN module_features mf ON mf.id = pf.feature_id
WHERE pf.package_id = 'free-package-id'
AND mf.slug = 'project_limit'

-- Returns: 100
```

---

## Current Admin UI (Limitations)

### ✅ What Works

**Package CRUD:**
- ✅ Create new packages
- ✅ Edit package details (name, description, pricing)
- ✅ Set package flags (active, default, customizable)
- ✅ Delete packages

**Module Assignment:**
- ✅ View all available modules
- ✅ Select modules to include in package (checkbox)
- ✅ Save package with selected modules

### ❌ What's Missing (Critical Gap)

**Feature Configuration:**
- ❌ **CANNOT set feature limits when adding modules**
- ❌ No UI to configure module features
- ❌ No way to set:
  - Project limits
  - Usage quotas
  - Feature toggles (enable/disable specific features)
  - Custom values per package

**Current Package Modal Only Shows:**
```html
<input type="checkbox" name="package-module" value="module-id">
<span>Module Name</span>
```

**What It SHOULD Show:**
```html
<div class="module-config">
  <input type="checkbox" name="package-module" value="module-id">
  <span>InstaVibe Module</span>

  <!-- When checked, expand to show features: -->
  <div class="module-features">
    <div class="feature">
      <label>Project Limit</label>
      <input type="number" value="100">
    </div>
    <div class="feature">
      <label>Conversational Builder</label>
      <input type="checkbox" checked>
    </div>
    <div class="feature">
      <label>Advanced Code Generation</label>
      <input type="checkbox">
    </div>
  </div>
</div>
```

---

## Example: InstaVibe Features

### Current Module Features in Database

| Feature                  | Slug                     | Type    | Default Settings                                      |
|--------------------------|--------------------------|---------|-------------------------------------------------------|
| Conversational Builder   | conversational_builder   | boolean | `{"default": true, "is_premium": false}`             |
| Advanced Code Generation | advanced_code_generation | boolean | `{"default": false, "is_premium": true}`             |
| Project Limit            | project_limit            | numeric | `{"free": 3, "pro": 50, "enterprise": -1}`           |
| SEO Optimization         | seo_optimization         | boolean | `{"default": false, "is_premium": true}`             |
| Premium Templates        | premium_templates        | boolean | `{"default": false, "is_premium": true}`             |

### Current Package Features Configuration

| Package      | Feature          | Value |
|--------------|------------------|-------|
| Free         | Project Limit    | 100   |
| Free         | Conversational Builder | true |
| Professional | Project Limit    | 50    |
| Professional | Advanced Code    | true  |
| Professional | SEO Optimization | true  |
| Enterprise   | Project Limit    | -1 (unlimited) |

---

## Required UI Enhancements

### Phase 1: Enhanced Package Modal

**Location:** `/frontend/monetization/packages.html`

**Add:** Expandable module configuration section

```javascript
// When admin selects a module
function onModuleSelected(moduleId, isChecked) {
    if (isChecked) {
        // Load module features
        const features = await loadModuleFeatures(moduleId);

        // Show feature configuration UI
        showFeatureConfig(moduleId, features);
    } else {
        // Hide feature config
        hideFeatureConfig(moduleId);
    }
}

// Feature configuration UI
function showFeatureConfig(moduleId, features) {
    const html = `
        <div class="module-features ml-8 mt-2 p-4 bg-gray-50 rounded">
            <h4 class="font-semibold mb-3">Configure Features:</h4>
            ${features.map(f => renderFeatureInput(f)).join('')}
        </div>
    `;
    // Insert after module checkbox
}

function renderFeatureInput(feature) {
    // Render appropriate input based on feature type:
    // - boolean: checkbox
    // - numeric: number input
    // - json: text area or custom UI
    // - enum: dropdown
}
```

### Phase 2: Feature Management Interface

**Location:** `/frontend/monetization/packages.html` (Features Tab)

Currently shows module features in read-only mode. Need to add:
- ✅ View features by module
- ❌ **Add:** Edit feature default settings
- ❌ **Add:** Create new features for modules
- ❌ **Add:** Set feature types and validation rules

### Phase 3: Bulk Operations

**Add to Packages Tab:**
- Clone package (copy all modules and features)
- Compare packages (show differences)
- Bulk feature updates across packages

---

## API Endpoints (Already Exist)

### ✅ Working Endpoints

```javascript
// Packages
GET    /api/packages              // List packages
GET    /api/packages/:id          // Get package details
POST   /api/packages              // Create package
PUT    /api/packages/:id          // Update package
DELETE /api/packages/:id          // Delete package

// Modules
GET    /api/modules               // List modules
GET    /api/modules/:id/features  // Get module features

// Features (Read-only via modules)
GET    /api/modules/:id/features  // Get features for module
```

### ❌ May Need Additional Endpoints

```javascript
// Package-Feature Management
POST   /api/packages/:id/features           // Add features to package with values
PUT    /api/packages/:id/features/:featureId // Update feature value for package
DELETE /api/packages/:id/features/:featureId // Remove feature from package

// Or batch endpoint:
PUT    /api/packages/:id/features           // Update all features at once
```

---

## Implementation Priority

### 🔴 Critical (Must Have)

1. **Enhanced Package Modal with Feature Configuration**
   - When selecting a module, show its features
   - Allow admin to set feature values/limits
   - Save feature config to `package_features` table

2. **API Endpoint for Batch Feature Updates**
   - Update multiple features for a package in one request
   - Validate feature values based on type

### 🟡 Important (Should Have)

3. **Feature Management Tab Enhancement**
   - Edit feature default values
   - Create new features for modules
   - Set feature metadata (type, validation, display)

4. **Package Comparison UI**
   - Side-by-side package comparison
   - Highlight differences in modules and features

### 🟢 Nice to Have

5. **Package Cloning**
   - Clone package with all settings
   - Useful for creating tiered packages

6. **Feature Templates**
   - Pre-built feature sets for common scenarios
   - "Gaming package", "Business package", etc.

---

## Data Flow Diagram

```
┌──────────────────┐
│  Admin creates   │
│  Package         │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ Selects Modules  │◄─── Currently implemented ✅
│ (checkboxes)     │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ Configure        │
│ Module Features  │◄─── NEEDS IMPLEMENTATION ❌
│ (limits, toggles)│
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ Save to DB:      │
│ - package_modules│
│ - package_features│◄─── Database ready ✅
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ User assigned    │
│ package          │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ App checks       │
│ tierService      │◄─── Currently working ✅
│ for limits       │
└──────────────────┘
```

---

## Current Workaround

Until the UI is enhanced, admins must manually edit `package_features` via SQL:

```sql
-- Example: Set InstaVibe project limit for Professional package

-- 1. Find IDs
SELECT id, name FROM monetization_packages WHERE slug = 'professional';
SELECT id, slug FROM module_features WHERE slug = 'project_limit';

-- 2. Insert/Update feature
INSERT INTO package_features (package_id, feature_id, feature_value)
VALUES (
    'professional-package-id',
    'project-limit-feature-id',
    '50'
)
ON CONFLICT (package_id, feature_id)
DO UPDATE SET feature_value = EXCLUDED.feature_value;
```

---

## Summary

✅ **Database:** Fully ready for package-based limits
✅ **Backend Logic:** tierService correctly reads package features
✅ **Enforcement:** Application enforces limits properly
❌ **Admin UI:** Cannot configure feature limits when creating packages

**Critical Gap:** Need to enhance package modal to show and configure module features with their limits/values when admin selects modules for a package.

---

## Next Steps

1. **Decide on UI approach:**
   - Inline expansion (expand features under each module)
   - Step-by-step wizard (select modules → configure features)
   - Separate features tab after creating package

2. **Implement feature configuration UI**
3. **Add/enhance API endpoints for batch feature updates**
4. **Test complete workflow:** Create package → Add modules → Set limits → Assign to user → Verify limits work

---

**Status:** ⏸️ **Waiting for Direction** - Database ready, need UI enhancement
**Estimated Effort:** 4-6 hours for full feature configuration UI
**Priority:** High - Core monetization functionality
