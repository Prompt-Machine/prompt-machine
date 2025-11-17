# Open Graph Images for Prompt Machine

This directory contains Open Graph (OG) images used for social media sharing across the Prompt Machine platform.

## Required Images

### Critical Images (Must Create)

1. **og-default.jpg** (1200x630px)
   - Default fallback image for output gallery single pages
   - Used when dynamic OG image generation fails
   - Should feature Prompt Machine branding and purple gradient

2. **gallery-og.jpg** (1200x630px)
   - Gallery feed landing page image
   - Should showcase "AI Output Gallery" with trending content preview
   - Purple gradient background with sample AI outputs

3. **og-home.jpg** (1200x630px)
   - Main landing page (index.html)
   - Should feature: "AI That Uses AI to Build Anything"
   - Purple gradient with AI tool icons/illustrations

4. **og-signup.jpg** (1200x630px)
   - Registration/sign-up page
   - Should feature: "Join Prompt Machine - Build AI Tools Without Coding"
   - Inviting visual with CTA elements

### Optional Images

5. **logo.png** (512x512px)
   - Prompt Machine logo for Schema.org markup
   - Transparent background PNG
   - Purple rocket icon or custom logo

6. **screenshot.jpg** (1200x800px)
   - Dashboard or tool builder screenshot
   - Used in Schema.org SoftwareApplication markup

## Design Guidelines

### Dimensions
- **Primary OG Images**: 1200x630px (Facebook/LinkedIn optimal)
- **Twitter Large Card**: Same as OG (1200x630px)
- **Logo**: 512x512px minimum

### Color Scheme
- **Primary Gradient**: Purple to Indigo (#667eea to #764ba2)
- **Background**: Purple-50 to Indigo-100 gradient
- **Text**: White or high-contrast for readability

### Typography
- Use bold, modern sans-serif fonts
- Ensure text is readable at small sizes (mobile preview)
- Minimum font size: 40px for main text, 60px+ for headlines

### Branding
- Include Prompt Machine logo/icon in corner
- Maintain consistent visual identity across all images
- Use rocket icon (fas fa-rocket) as brand element

## Tools for Creation

### Recommended Design Tools
1. **Canva** (easiest, has OG templates)
   - Use "Facebook Post" template (1200x630px)
   - Free tier available

2. **Figma** (professional, free)
   - Create custom designs
   - Export as JPG at 1200x630px

3. **Adobe Photoshop/Illustrator** (professional)
   - Full control over design
   - Export for web (optimized JPG)

### Quick CSS-based Image Generator
```html
<!-- Create HTML file with this content, screenshot at 1200x630 -->
<!DOCTYPE html>
<html>
<head>
<style>
body {
    margin: 0;
    width: 1200px;
    height: 630px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
.container {
    text-align: center;
    color: white;
    padding: 60px;
}
h1 {
    font-size: 72px;
    font-weight: bold;
    margin: 0 0 20px 0;
    text-shadow: 0 4px 8px rgba(0,0,0,0.3);
}
p {
    font-size: 36px;
    margin: 0;
    opacity: 0.95;
}
.logo {
    font-size: 80px;
    margin-bottom: 20px;
}
</style>
</head>
<body>
<div class="container">
    <div class="logo">🚀</div>
    <h1>Prompt Machine</h1>
    <p>AI That Uses AI to Build Anything</p>
</div>
</body>
</html>
```

## File Size Optimization

- Keep file sizes under 1MB for fast loading
- Use JPG format (better compression for photos/gradients)
- Use PNG only for logos with transparency
- Compress images: https://tinypng.com or https://squoosh.app

## Testing Your Images

### Social Media Debuggers
1. **Facebook Sharing Debugger**: https://developers.facebook.com/tools/debug/
2. **Twitter Card Validator**: https://cards-dev.twitter.com/validator
3. **LinkedIn Post Inspector**: https://www.linkedin.com/post-inspector/

### Testing Process
1. Upload images to `/opt/prompt-machine/frontend/images/`
2. Ensure images are accessible at `https://app.prompt-machine.com/images/[filename]`
3. Test each page URL in the social media debuggers above
4. Verify images display correctly and are the right size

## Current Status

✅ SEO meta tags implemented for:
- Output gallery single pages (/o/{token})
- Gallery feed page (/gallery)
- Main landing page (index.html)
- Authentication pages (login.html, register.html)
- AI Tool Builder page

⚠️ **ACTION REQUIRED**: Create the OG image files listed above and upload to this directory.

## Fallback Behavior

If images are missing, pages will still function but:
- Social media previews may use default platform images
- Sharing may look less professional
- Click-through rates may be lower

Dynamic OG images are generated server-side for individual outputs at:
`/api/output-gallery/og-image/{shareToken}`

This is already implemented in the backend and should work automatically.
