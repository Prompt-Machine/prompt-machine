# PE2 Testing Guide

## 🔧 Quick Fix for Dashboard Card Not Showing

The PE2 module card has been added to the dashboard but may not appear due to browser caching.

### Solution: Hard Refresh

**On Chrome/Edge/Firefox**:
- Windows: `Ctrl + Shift + R` or `Ctrl + F5`
- Mac: `Cmd + Shift + R`

**Or**:
1. Open DevTools (F12)
2. Right-click the refresh button
3. Select "Empty Cache and Hard Reload"

### What You Should See After Refresh:

The **Prompt Engineer 2 v1.0.0-beta** card should appear at the TOP of your modules list with:
- 🤖 Robot icon
- Blue/purple gradient background
- "Beta" badge (blue)
- "NEW" badge (purple, pulsing animation)
- Description: "🤖 Next-Gen AI Tool Builder - AI Chat Collaboration, Smart Field Intelligence, Live Prompt Optimization"

---

## ✅ Testing Checklist

### 1. Dashboard Card (After Hard Refresh)
- [ ] PE2 card appears at top of module list
- [ ] Card shows "NEW" badge (purple, animated)
- [ ] Card shows "Beta" status badge (blue)
- [ ] Clicking card goes to `/pe2/builder.html`

### 2. PE2 Builder - Step 1
- [ ] Page loads without errors
- [ ] Hero banner displays with PE2 branding
- [ ] Progress indicator shows "Step 1 of 3"
- [ ] AI chat assistant shows welcome message
- [ ] Form has: Tool Name, Description, Target Audience
- [ ] Can type in chat and send messages
- [ ] "Analyze with AI" button works

**Test Inputs**:
```
Tool Name: Story Idea Generator
Description: A tool that helps writers generate creative story ideas based on genre, theme, and target audience
Target Audience: Professional
```

### 3. PE2 Builder - Step 2 (After AI Analysis)
- [ ] AI analysis summary displays
- [ ] Suggested fields appear with checkboxes
- [ ] Can select/deselect fields
- [ ] Each field shows: name, type, required status
- [ ] "AI Suggest More Fields" button works
- [ ] Can add/edit/delete fields
- [ ] "Continue to Generation" proceeds to Step 3

### 4. PE2 Builder - Step 3
- [ ] System prompt preview displays
- [ ] Execution template preview displays
- [ ] Performance prediction shows (tokens, cost, time)
- [ ] Test field inputs render correctly
- [ ] "AI Optimize" button works
- [ ] "Generate AI Test Data" populates fields
- [ ] "Run Test" executes and shows results
- [ ] "Save Project" saves to database

### 5. PE2 Manager
- [ ] Navigate to `/pe2/manager.html`
- [ ] Created project appears in grid
- [ ] Project card shows: name, description, field count, test count
- [ ] "Edit" button opens builder with project loaded
- [ ] "Test" button goes to Step 3
- [ ] "Delete" button removes project (with confirmation)
- [ ] Empty state shows if no projects

### 6. End-to-End Flow
- [ ] Create tool from scratch → Step 1 → Step 2 → Step 3 → Save
- [ ] Project appears in manager
- [ ] Edit existing project → Make changes → Save
- [ ] Changes persist
- [ ] Delete project → Confirms → Removes from list

---

## 🐛 Known Issues & Solutions

### Issue: Dashboard card not appearing
**Solution**: Hard refresh browser (Ctrl+Shift+R)

### Issue: "Failed to fetch" errors
**Check**:
1. API is running: `pm2 status`
2. Database connection in `.env` is correct
3. Auth token is valid (check localStorage in DevTools)

### Issue: AI features not working
**Check**:
1. `ANTHROPIC_API_KEY` is set in `.env`
2. Check API logs: `pm2 logs prompt-machine-api --lines 50`
3. Network tab in DevTools for error details

### Issue: Module card component errors
**Fix**: The component has been updated to support custom badges
**Verify**: Check `/components/module-card.js` line 14-15 includes `badge` and `badgeColor` parameters

---

## 📊 Expected API Calls

When using PE2, you should see these API calls in Network tab:

**Step 1**:
- `POST /api/pe2/chat` - AI chat messages
- `POST /api/pe2/analyze` - Tool analysis

**Step 2**:
- `POST /api/pe2/suggest-more-fields` - Additional field suggestions
- `POST /api/pe2/suggest-field-type` - Field type detection

**Step 3**:
- `POST /api/pe2/optimize-prompt` - Prompt optimization
- `POST /api/pe2/generate-test-data` - Test data generation
- `POST /api/pe2/projects` - Save project
- `POST /api/pe2/projects/:id/test` - Run test

**Manager**:
- `GET /api/pe2/projects` - List projects
- `GET /api/pe2/projects/:id` - Get project details
- `DELETE /api/pe2/projects/:id` - Delete project

---

## 🎯 Success Criteria

PE2 is working correctly if:
1. ✅ Dashboard shows PE2 card (after hard refresh)
2. ✅ Can complete full workflow (describe → design → generate → save)
3. ✅ AI features respond (chat, suggestions, optimization)
4. ✅ Projects save and load correctly
5. ✅ Manager shows all created projects
6. ✅ Can edit and delete projects
7. ✅ No console errors (except Tailwind CDN warning - that's expected)

---

## 🚀 Quick Start Test

**Fastest way to verify PE2 is working**:

1. Hard refresh dashboard (Ctrl+Shift+R)
2. Click "Prompt Engineer 2 v1.0.0-beta" card
3. Fill in:
   - Name: "Test Tool"
   - Description: "A simple test"
   - Keep defaults
4. Click "Analyze with AI"
5. Wait 2-4 seconds
6. If Step 2 loads with suggested fields → **PE2 is working!** ✅

---

## 📞 Need Help?

If PE2 still isn't showing or working:

1. **Check browser console** (F12 → Console tab)
2. **Check API logs**: `pm2 logs prompt-machine-api --lines 100`
3. **Verify files exist**:
   ```bash
   ls -lh /opt/prompt-machine/frontend/pe2/
   ls -lh /opt/prompt-machine/api/src/routes/pe2.js
   ```
4. **Test API directly**:
   ```bash
   curl https://api.prompt-machine.com/api/pe2/projects \
     -H "Authorization: Bearer YOUR_TOKEN"
   ```

---

**PE2 is fully built and ready to use! Just need a hard refresh to clear cache.** 🎊
