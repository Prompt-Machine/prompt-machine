# Advertising & Affiliate Marketing System - Quick Start Guide

## ✅ SYSTEM READY FOR REVENUE GENERATION!

Your Prompt Machine platform now has a comprehensive advertising and affiliate marketing system installed and ready to start generating revenue.

## 🎯 What's Been Installed

### 1. Database Tables (3 new tables)
- **`advertising_providers`** - Stores all advertising/affiliate networks
- **`tool_advertising`** - Per-tool advertising configuration
- **`advertising_analytics`** - Tracks impressions, clicks, revenue

### 2. Providers Available (10 total)

#### 🎯 Real Revenue Providers (Require Approval)
1. **Google AdSense** - Display advertising network
2. **Amazon Associates** - Product affiliate links
3. **Lenovo Affiliate** - Hardware affiliate program
4. **Media.net** - Yahoo/Bing contextual ads
5. **Custom Code** - Any HTML/JS provider

#### 🎨 Demo Providers (For Platform Approval - NO credentials needed)
6. **Demo AdSense** - Realistic Google AdSense placeholders
7. **Demo Amazon** - Realistic Amazon affiliate placeholders
8. **Demo Banner** - Generic banner ad placeholders
9. **Demo Affiliate** - Generic affiliate link placeholders
10. **Demo Native** - Native advertising placeholders

## 🚀 Quick Start: Get Approved by Ad Networks

### Step 1: Add Demo Ads to Your Tools

Use demo providers to show ad networks you have a real platform:

```bash
# Example: Add Demo AdSense to a tool
curl -X POST "https://app.prompt-machine.com/api/advertising/tool/TOOL_ID_HERE" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "provider_slug": "demo-adsense",
    "provider_config": {},
    "placements": {
      "header": {"enabled": true},
      "footer": {"enabled": true},
      "content": {"enabled": true}
    },
    "enabled": true
  }'
```

### Step 2: Deploy Your Tool

Deploy or redeploy your tool to show the demo ads:

```bash
# Your tool will now show realistic placeholder ads at:
https://your-tool.tool.prompt-machine.com
```

### Step 3: Apply for Ad Networks

Now you can apply with confidence:

1. **Google AdSense**: https://www.google.com/adsense/start/
   - Show them your deployed tools with demo ads
   - They'll see professional ad placements

2. **Amazon Associates**: https://affiliate-program.amazon.com/
   - Show product recommendation placements
   - Demo affiliate links look real

3. **Other Networks**: Use demo providers to show professional integration

### Step 4: Switch to Real Ads (Once Approved!)

Once approved, simply update the configuration:

```bash
# Example: Switch from Demo to Real Google AdSense
curl -X POST "https://app.prompt-machine.com/api/advertising/tool/TOOL_ID_HERE" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "provider_slug": "google-adsense",
    "provider_config": {
      "client_id": "ca-pub-YOUR-PUBLISHER-ID",
      "slot_id": "YOUR-AD-SLOT-ID"
    },
    "placements": {
      "header": {"enabled": true, "slot_id": "HEADER_SLOT_ID"},
      "footer": {"enabled": true, "slot_id": "FOOTER_SLOT_ID"},
      "content": {"enabled": true, "slot_id": "CONTENT_SLOT_ID"}
    },
    "enabled": true
  }'
```

Then redeploy - you're now earning revenue!

## 📊 API Endpoints

### Get All Providers
```
GET /api/advertising/providers
GET /api/advertising/providers?category=advertising
GET /api/advertising/providers?category=affiliate
```

### Configure Tool Advertising
```
POST /api/advertising/tool/:toolId
GET /api/advertising/tool/:toolId
DELETE /api/advertising/tool/:toolId
```

### Analytics
```
GET /api/advertising/analytics/:toolId
POST /api/advertising/track  (public endpoint - called from deployed tools)
```

## 💡 Revenue Generation Strategy

### Phase 1: Platform Approval (Week 1)
1. Deploy 3-5 tools with Demo AdSense
2. Apply to Google AdSense with live demo
3. Apply to Amazon Associates with demo affiliate links
4. Wait for approval (usually 2-7 days)

### Phase 2: Start Earning (Week 2+)
1. Get approved ✅
2. Update tools with real credentials
3. Redeploy all tools
4. Start earning immediately!

### Phase 3: Scale Revenue (Month 2+)
1. Create more AI tools
2. Add advertising to all tools
3. Experiment with different ad placements
4. Track analytics to optimize revenue

## 🎨 Demo Ad Examples

When you deploy a tool with demo ads, users will see:

**Demo AdSense (Header)**:
```
┌─────────────────────────────────────┐
│          Advertisement               │
│    🎯 Your Ad Could Be Here         │
│  Premium advertising space available │
│  Demo Ad - Google AdSense Placeholder│
└─────────────────────────────────────┘
```

**Demo Amazon (Sidebar)**:
```
┌─────────────────────────────┐
│ Amazon Recommended Products │
│ ┌─────────────────────────┐ │
│ │  🎁 Featured Product    │ │
│ │  Top recommendations    │ │
│ └─────────────────────────┘ │
│   [View on Amazon]          │
│ Demo - Amazon Associates    │
└─────────────────────────────┘
```

These look realistic to ad networks but don't require any credentials!

## 🔧 Technical Details

### Provider Configuration Schema

Each provider defines required fields in `config_schema`:

```json
{
  "client_id": {
    "type": "string",
    "label": "AdSense Client ID",
    "placeholder": "ca-pub-xxxxxxxxxxxxxxx",
    "required": true,
    "help": "Your Google AdSense publisher ID"
  }
}
```

### Ad Placement System

Placements are stored as JSON:

```json
{
  "header": {"enabled": true, "slot_id": "123456"},
  "footer": {"enabled": true, "slot_id": "789012"},
  "content": {"enabled": true, "slot_id": "345678"},
  "sidebar": {"enabled": false}
}
```

### Template System

Providers use templates with variable substitution:

```html
<!-- Header Template -->
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={{client_id}}"></script>

<!-- Ad Unit Template -->
<ins class="adsbygoogle"
     data-ad-client="{{client_id}}"
     data-ad-slot="{{slot_id}}"
     data-ad-format="{{format}}"></ins>
```

Variables are replaced during deployment!

## 📈 Next Steps

1. **Deploy demo ads now** - Apply to ad networks this week
2. **Track your applications** - Usually 2-7 day approval
3. **Get approved** - Update to real credentials
4. **Start earning** - Revenue begins immediately!

## 🆘 Troubleshooting

### Demo ads not showing?
- Check tool is deployed
- Verify `enabled: true` in configuration
- Check browser console for errors

### Real ads not showing after approval?
- Verify correct publisher ID format
- Check ad slots are created in AdSense dashboard
- Allow 24-48 hours for ads to activate

### Analytics not tracking?
- Analytics are automatic once ads are enabled
- Check `/api/advertising/analytics/:toolId` endpoint

## 📞 Support

For issues or questions about the advertising system:
- Check deployment logs
- Verify API responses
- Test with demo providers first

---

## Summary

You now have a production-ready advertising & affiliate marketing system that:

✅ Supports 5 real revenue providers
✅ Includes 5 demo providers for platform approval
✅ Tracks impressions, clicks, and revenue
✅ Works with ALL your AI tools
✅ Ready to start generating income TODAY

**Action Item**: Deploy demo ads to 3-5 tools and apply to Google AdSense this week!
