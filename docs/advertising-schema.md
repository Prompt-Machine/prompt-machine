# Advertising Settings Schema

## Overview
This document defines the advertising settings structure for Prompt Machine tools. Advertising can be controlled independently for different page types where tools appear.

## Page Types

### 1. Main Tool Page (`main_tool_page`)
The deployed tool page where users interact with the tool directly.
- URL format: `https://[subdomain].tool.prompt-machine.com` or custom domain
- User interaction: Form inputs, generate outputs

### 2. Gallery Output Page (`gallery_output_page`)
Individual shared output pages in the gallery system.
- URL format: `https://app.prompt-machine.com/o/[share-token]`
- User interaction: View shared output, engage (vote, share, favorite)

### 3. Gallery Feed Page (`gallery_feed_page`)
The main gallery feed showing multiple outputs (stories format).
- URL format: `https://app.prompt-machine.com/gallery` or tool-specific gallery
- User interaction: Browse outputs, navigate between stories

## Schema Structure

Advertising settings are stored in the project `metadata` JSONB field under the `advertising` key:

```json
{
  "advertising": {
    "main_tool_page": {
      "enabled": true,
      "topAdCode": "",
      "bottomAdCode": "",
      "sidebarAdCode": ""
    },
    "gallery_output_page": {
      "enabled": true,
      "topAdCode": "",
      "bottomAdCode": ""
    },
    "gallery_feed_page": {
      "enabled": false,
      "overlayAdCode": ""
    }
  }
}
```

## Field Definitions

### `enabled` (boolean)
- Controls whether ads are displayed on this page type
- Default: `false`
- When `false`, all ad codes for this page type are ignored

### Ad Code Fields (string)
Contains HTML/JavaScript ad code snippets from ad networks (Google AdSense, etc.)

#### Main Tool Page Positions:
- **`topAdCode`**: Appears above the tool form
- **`bottomAdCode`**: Appears below the output section
- **`sidebarAdCode`**: Appears in sidebar (desktop only)

#### Gallery Output Page Positions:
- **`topAdCode`**: Appears above the output content
- **`bottomAdCode`**: Appears below engagement buttons

#### Gallery Feed Page Positions:
- **`overlayAdCode`**: Appears as an interstitial between story cards

## Default Values

When no advertising settings exist in metadata:
```json
{
  "advertising": {
    "main_tool_page": {
      "enabled": false,
      "topAdCode": "",
      "bottomAdCode": "",
      "sidebarAdCode": ""
    },
    "gallery_output_page": {
      "enabled": false,
      "topAdCode": "",
      "bottomAdCode": ""
    },
    "gallery_feed_page": {
      "enabled": false,
      "overlayAdCode": ""
    }
  }
}
```

## Security Considerations

1. **XSS Prevention**: Ad codes are inserted as-is into pages. Only tool owners can configure ads.
2. **Content Security Policy**: Ad networks may require CSP adjustments
3. **Sanitization**: Ad codes should not be sanitized (they contain intentional scripts)
4. **Validation**:
   - Ensure ad codes don't break page layout
   - Warn users about malicious code risks
   - Consider whitelisting trusted ad networks

## Implementation Notes

### Backend
- Store in `projects.metadata` JSONB field
- API endpoint: `PUT /api/projects/:id/advertising`
- Requires tool owner authentication

### Frontend - Admin UI
- Located in Prompt Engineer/Enhanced Demo
- Separate sections for each page type
- Live preview of ad placements
- Copy/paste ad code from networks

### Frontend - Display Pages
1. **Deployment Service**: Include ad code in generated tool HTML
2. **Gallery Output Page**: Check advertising settings, inject ads dynamically
3. **Gallery Feed Page**: Show ads between story transitions

### Ad Code Rendering
```javascript
// Example: Inject top ad on gallery output page
const project = /* ... fetch project ... */;
const adSettings = project.metadata?.advertising?.gallery_output_page;

if (adSettings?.enabled && adSettings.topAdCode) {
    const adContainer = document.getElementById('top-ad-container');
    adContainer.innerHTML = adSettings.topAdCode;
}
```

## Future Enhancements

1. **A/B Testing**: Test different ad placements
2. **Analytics Integration**: Track ad impressions and clicks
3. **Revenue Tracking**: Link to ad network earnings
4. **Ad Network Templates**: Pre-configured templates for popular networks
5. **Ad Scheduling**: Time-based ad display
6. **Geo-targeting**: Show different ads based on user location
7. **Additional Page Types**:
   - Tool marketplace listing pages
   - Tool preview pages in builder
   - API documentation pages

## Example Use Cases

### Use Case 1: Blog-style Tool with AdSense
```json
{
  "advertising": {
    "main_tool_page": {
      "enabled": true,
      "topAdCode": "<!-- AdSense banner -->",
      "bottomAdCode": "",
      "sidebarAdCode": "<!-- AdSense skyscraper -->"
    },
    "gallery_output_page": {
      "enabled": true,
      "topAdCode": "",
      "bottomAdCode": "<!-- AdSense rectangle -->"
    }
  }
}
```

### Use Case 2: Viral Content Tool with Native Ads
```json
{
  "advertising": {
    "main_tool_page": {
      "enabled": false
    },
    "gallery_output_page": {
      "enabled": true,
      "topAdCode": "",
      "bottomAdCode": "<!-- Native ad widget -->"
    },
    "gallery_feed_page": {
      "enabled": true,
      "overlayAdCode": "<!-- Interstitial ad every 5 stories -->"
    }
  }
}
```

## Version History
- v1.0 (2025-10-23): Initial schema design
