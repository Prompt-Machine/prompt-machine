# PWA Icons - INSTALLED ✅

## Status: Complete

All required icon files have been created and are ready to use.

## Required Icons

1. **icon-192.png** (192x192 pixels)
   - Main app icon for Android home screen
   - Used for push notifications
   - Referenced in manifest.json

2. **icon-512.png** (512x512 pixels)
   - High-resolution app icon
   - Used for splash screens
   - Referenced in manifest.json

3. **badge-72.png** (72x72 pixels)
   - Notification badge icon
   - Monochrome/transparent background recommended
   - Shows in notification tray

## Temporary Workaround

Until icons are created, the PWA features will work but notifications won't display custom icons. The browser will use default notification icons.

## Creating Icons

### Using Existing Logo

If you have an existing logo/brand image:

```bash
# Using ImageMagick to resize
convert your-logo.png -resize 192x192 icon-192.png
convert your-logo.png -resize 512x512 icon-512.png
convert your-logo.png -resize 72x72 -colorspace Gray badge-72.png
```

### Using Online Tools

- https://realfavicongenerator.net/
- https://www.favicon-generator.org/
- https://favicon.io/

### Design Requirements

**icon-192.png & icon-512.png:**
- Square dimensions (192x192, 512x512)
- PNG format with transparency
- Bright, recognizable design
- Clear at small sizes
- Brand colors

**badge-72.png:**
- Square 72x72 pixels
- Monochrome or single color
- Simple silhouette/glyph
- Transparent background
- High contrast

## Installation

Place the generated files in this directory:
```
/opt/prompt-machine/frontend/images/
```

The PWA features will automatically use them once they're in place.

## Manifest.json

Also create `/opt/prompt-machine/frontend/manifest.json`:

```json
{
    "name": "Prompt Machine",
    "short_name": "Prompt Machine",
    "description": "AI-Powered Tool Creation Platform",
    "start_url": "/",
    "display": "standalone",
    "background_color": "#ffffff",
    "theme_color": "#7c3aed",
    "icons": [
        {
            "src": "/images/icon-192.png",
            "sizes": "192x192",
            "type": "image/png",
            "purpose": "any maskable"
        },
        {
            "src": "/images/icon-512.png",
            "sizes": "512x512",
            "type": "image/png",
            "purpose": "any maskable"
        }
    ]
}
```

Then add to all HTML pages:
```html
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#7c3aed">
```
