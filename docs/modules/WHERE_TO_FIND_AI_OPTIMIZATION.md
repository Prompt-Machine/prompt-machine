# 🎯 Where to Find AI Optimization Features

## Quick Navigation Guide

---

## 🔧 **For Users (Tool Owners)**

### **Optimize Individual Tools**

**Path 1: Via System Tool Manager** (Recommended)
1. Go to: **[System Tool Manager](/system-tool-manager.html)**
2. Find the tool you want to optimize
3. Click the **"Optimize AI"** button on the tool card
4. Enter test inputs and run optimization test
5. Review recommendations and apply the best model

**What You'll See:**
- A prominent **purple/pink gradient banner** at the top announcing the new feature
- Each tool card now has an **"Optimize AI" button** (indigo-colored)
- Click "Quick Start Guide" in the banner for detailed instructions

**Direct Link to Optimization Dashboard:**
- `/tools/optimize.html?tool={TOOL_ID}` (requires tool ID)

---

## 👨‍💼 **For Administrators**

### **Global AI Optimization Settings**

**Path 1: Via Settings Page** (Primary)
1. Go to: **[Settings](/settings.html)**
2. Look for "Platform Settings" section (admin/superadmin only)
3. You'll see a **highlighted box** titled "AI Optimization Settings" with:
   - Purple gradient border
   - Feature checklist
   - **"Manage AI Settings"** button
4. Click the button to access global settings

**Path 2: Direct Link**
- Go directly to: **[AI Optimization Settings](/ai-optimization-settings.html)**
- Bookmark this page for quick access

**What You Can Configure:**
- ✅ Enable/disable optimizer globally
- ✅ Set default AI provider (Anthropic/OpenAI)
- ✅ Configure fallback strategy (auto/fail/none)
- ✅ Manage response caching (enable/disable, TTL)
- ✅ View optimization statistics
- ✅ Reset to defaults

---

## 📚 **Documentation & Help**

### **Quick Start Guide**
**Location:** [AI Optimization Quick Start Guide](/ai-optimization-guide.html)

**How to Access:**
1. From **System Tool Manager**: Click "Quick Start Guide" button in the banner
2. Direct link: `/ai-optimization-guide.html`

**What's Inside:**
- Step-by-step user guide
- Admin configuration instructions
- Benefits overview
- Quick links to all features

### **Technical Documentation**
**Location:** [AI_OPTIMIZATION_SYSTEM.md](/AI_OPTIMIZATION_SYSTEM.md)

**Contains:**
- Complete feature overview (400+ lines)
- API endpoint documentation
- Database schema details
- Algorithm explanations
- Best practices
- Troubleshooting guide

---

## 🗺️ **Visual Navigation Map**

```
Homepage
│
├─ Settings (/settings.html)
│  │
│  └─ [Admin Only] Platform Settings
│     │
│     └─ AI Optimization Settings Button
│        │
│        └─ Global AI Settings Page (/ai-optimization-settings.html)
│           ├─ Enable/Disable Optimizer
│           ├─ Select Provider
│           ├─ Configure Fallback
│           ├─ Manage Caching
│           └─ View Statistics
│
└─ System Tool Manager (/system-tool-manager.html)
   │
   ├─ [NEW BANNER] AI Optimization Feature Announcement
   │  │
   │  └─ Quick Start Guide Button → Guide Page
   │
   └─ Tool Cards
      │
      └─ [NEW BUTTON] "Optimize AI" on each tool
         │
         └─ Optimization Dashboard (/tools/optimize.html?tool=ID)
            ├─ Test Configuration
            ├─ Run Tests (speed/cost/availability)
            ├─ View Recommendations
            │  ├─ Fastest Model
            │  ├─ Best Balance (Recommended)
            │  └─ Cheapest Model
            ├─ Detailed Comparison Table
            ├─ Unavailable Models (with enable guides)
            └─ Apply Optimization (one click)
```

---

## 🎨 **Visual Cues to Look For**

### In System Tool Manager:
- **Purple/Pink Gradient Banner** at the top (hard to miss!)
- **"NEW" badge** in white on the banner
- **"Optimize AI" buttons** on tool cards (indigo background)
- **"Quick Start Guide" button** in the banner (white background)

### In Settings Page (Admin):
- **Purple gradient box** in Platform Settings section
- **Checklist with green checkmarks**
- **"Manage AI Settings" button** (purple gradient)

### In AI Settings Page:
- **Toggle switches** for enable/disable
- **Radio buttons** for provider and fallback strategy
- **Range slider** for cache TTL
- **Statistics cards** at the top (blue, green, purple)

---

## 🚀 **Quick Links Summary**

| Feature | URL | Access Level |
|---------|-----|--------------|
| Tool Manager | `/system-tool-manager.html` | All Users |
| Optimize Tool | `/tools/optimize.html?tool=ID` | Tool Owner |
| AI Settings | `/ai-optimization-settings.html` | Admin/Superadmin |
| Quick Start Guide | `/ai-optimization-guide.html` | All Users |
| Settings Page | `/settings.html` | All Users |
| Documentation | `/AI_OPTIMIZATION_SYSTEM.md` | All Users |

---

## ✅ **Checklist: Have I Found Everything?**

- [ ] Can see the **purple banner** in System Tool Manager
- [ ] Can see **"Optimize AI" button** on tool cards
- [ ] Clicked "Quick Start Guide" and read the instructions
- [ ] **[Admin]** Found AI Optimization Settings in Settings page
- [ ] **[Admin]** Accessed global AI settings page
- [ ] Bookmarked the pages I'll use frequently
- [ ] Read the documentation for technical details

---

## 🆘 **Still Can't Find It?**

If you still can't locate the features:

1. **Clear your browser cache** and refresh the page
2. **Check your role**: Some features are admin-only
3. **Look for the visual cues** described above
4. **Use direct links** provided in this document
5. **Check that you're on** `/system-tool-manager.html` (not an old tool manager page)

---

**Last Updated:** October 20, 2025
**Version:** 4.0.0 - AI Optimization Release
