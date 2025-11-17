# InstaVibe Admin Guide
**Version:** v1.0.0-rc
**Last Updated:** November 11, 2025

---

## Quick Start for Super Admins

### Accessing Admin Mode

1. **Navigate to My Apps:**
   - Go to `/instavibe/my-apps.html`
   - Or click "My Apps" from `/instavibe/index.html`

2. **Enable Admin Mode:**
   - Look for purple "Admin Mode" toggle in top-right section
   - Click the toggle switch to enable
   - Page subtitle updates to: "Viewing all users' apps (Admin Mode)"
   - All users' projects now visible

3. **View Owner Information:**
   - Each app card shows purple highlight box with:
     - Owner name
     - Owner email address
   - Use this to identify whose app you're managing

---

## Admin Features

### What You Can Do in Admin Mode

**View All Projects:**
- See every InstaVibe project across all users
- Filter by type, status, visibility
- Sort by name, date created, date updated
- Toggle between grid and list view

**Manage Any Project:**
- **Preview:** View app in browser (read-only)
- **Edit:** Open in builder to modify code
- **Deploy:** Launch app to subdomain
- **Delete:** Permanently remove app (requires confirmation)

**Access Analytics:**
- View platform-wide statistics
- Real-time user activity
- Performance metrics (Core Web Vitals)
- Revenue estimates across all apps

---

## Common Admin Tasks

### Task 1: Find a User's App

1. Enable admin mode
2. Use search/filter (if available) or scroll through projects
3. Look for purple owner box with user's name/email
4. Click app card to view details

### Task 2: Deploy a User's App

1. Find the user's app (see Task 1)
2. Click app card to open modal
3. Click "Deploy" button
4. Confirm subdomain name (auto-generated or custom)
5. Click "Confirm" to deploy
6. App goes live at: `{subdomain}.tool.prompt-machine.com`

### Task 3: Delete a Problem App

1. Find the problematic app
2. Click app card to open modal
3. Click "Delete" button
4. **⚠️ WARNING:** This is irreversible!
5. Confirm deletion
6. App and all associated data removed

### Task 4: View Platform Statistics

**My Apps Dashboard (Admin Mode):**
- Total apps across all users
- Total views across all apps
- Total deployed apps
- Revenue estimates

**Analytics Dashboard:**
- Go to `/instavibe/analytics.html`
- View platform-wide metrics
- Real-time activity tracking
- Performance metrics

**Achievements Dashboard:**
- Go to `/instavibe/achievements.html`
- View leaderboard of top creators
- See achievement distribution

---

## Security & Permissions

### What Admin Mode Does

**Backend Enforcement:**
- Only works if your user has `role: 'super_admin'` in database
- Regular users cannot access admin mode even if they try
- All API calls verify your role server-side
- Cannot be bypassed via browser dev tools

**Frontend Protection:**
- Toggle only visible if you're super_admin
- Admin mode parameter only sent if verified
- All requests include your JWT authentication token
- Ownership still tracked for audit purposes

### What Admin Mode Does NOT Do

**❌ Cannot:**
- Access other admin features (user management, permissions)
- See other modules' data (PE2, AI Prompt Engineer)
- Modify user accounts
- Change permissions
- Access system settings

**✅ Limited to:**
- InstaVibe projects only
- Read/edit/delete operations on projects
- Analytics and statistics viewing
- Template management

---

## Best Practices

### Do's ✅

- **Enable admin mode only when needed** - Use regular mode for your own work
- **Document why you're making changes** - Add notes in any edits you make
- **Communicate with users** - Let users know if you modify/delete their apps
- **Check owner info before deleting** - Make sure you're deleting the right app
- **Use preview before deploy** - Verify app works before making it public

### Don'ts ❌

- **Don't delete apps without reason** - Only remove spam, ToS violations, etc.
- **Don't edit without permission** - Unless fixing critical bugs
- **Don't leave admin mode on** - Toggle off when done to avoid accidents
- **Don't bypass safeguards** - Confirmation dialogs exist for a reason
- **Don't share admin access** - Keep super_admin credentials secure

---

## Troubleshooting

### Problem: Admin toggle not visible

**Cause:** Your account doesn't have super_admin role

**Solution:**
1. Check database: `SELECT role FROM users WHERE email = 'your-email';`
2. If role is not 'super_admin', update it:
   ```sql
   UPDATE users SET role = 'super_admin' WHERE email = 'your-email';
   ```
3. Logout and login again to refresh JWT token
4. Admin toggle should now appear

### Problem: Admin mode shows empty

**Cause:** No InstaVibe projects exist in database

**Solution:**
1. This is normal for new installations
2. Create test apps using the builder
3. Or import sample data from seed file
4. Projects will appear once created

### Problem: Can't delete a user's app

**Cause:** App is currently deployed

**Solution:**
1. Undeploy the app first (if backend supports it)
2. Or delete anyway - deployment files will remain but DB record removed
3. Consider adding "undeploy" feature in future version

### Problem: Owner information not showing

**Cause:** Missing user join in database query

**Solution:**
1. This should be fixed in v1.0.0-rc
2. Check that backend includes `LEFT JOIN users` in query
3. Restart API if recently updated
4. Clear browser cache (service worker v1.0.4)

---

## API Endpoints for Admins

### Admin Mode Endpoint

**Get All Projects (Admin):**
```bash
GET /api/instavibe/projects?admin_mode=true
Authorization: Bearer {your-super-admin-token}
```

**Response:**
```json
{
  "success": true,
  "projects": [
    {
      "id": "uuid",
      "name": "App Name",
      "owner_name": "John Doe",
      "owner_email": "john@example.com",
      "status": "deployed",
      "deployment_status": "active",
      ...
    }
  ],
  "total": 25,
  "admin_mode": true
}
```

### Other Useful Endpoints

**Platform Statistics:**
```bash
GET /api/instavibe/stats
```

**Leaderboard:**
```bash
GET /api/instavibe/leaderboard?limit=20
```

**All Email Subscribers:**
```bash
GET /api/instavibe/email-subscribers
Authorization: Bearer {your-super-admin-token}
```

---

## Monitoring & Reporting

### Key Metrics to Watch

**Daily:**
- Total apps created (growth rate)
- Total deployments (activation rate)
- Error rates in API logs
- User complaints about missing apps

**Weekly:**
- Top creators (leaderboard)
- Most popular app types
- Average views per app
- Revenue generation (AdSense)

**Monthly:**
- Platform growth trends
- User retention rates
- Feature usage (templates, deployments)
- Performance metrics (page load times)

### Where to Find Logs

**API Logs:**
- `/var/log/prompt-machine-api.log`
- Search for: `InstaVibe`, `instavibe`, `projects`

**Frontend Errors:**
- Browser console (F12 developer tools)
- Service worker logs
- Network tab for failed requests

**Database Queries:**
- Check slow query log for performance issues
- Monitor `instavibe_projects` table size
- Check for orphaned records (no user_id)

---

## Future Enhancements

### Planned Features (v1.1.0)

- **User Search:** Find apps by owner name/email
- **Bulk Actions:** Select multiple apps for deploy/delete
- **Activity Logs:** Track admin actions for audit trail
- **Undeploy Feature:** Remove app from production without deleting
- **Version History:** View and restore previous app versions
- **Impersonation Mode:** View platform as specific user (read-only)

### Requested Features

- Export user's apps to ZIP file
- Clone app to different user
- Transfer app ownership
- Schedule deployments
- Approval workflow for public apps

---

## Support

### Getting Help

**Technical Issues:**
- Check this guide first
- Review production readiness report
- Search API documentation
- Contact development team

**User Complaints:**
- Document the issue in detail
- Check if it's a widespread problem
- Test in admin mode to reproduce
- Escalate to development team if needed

**Feature Requests:**
- Collect user feedback
- Document use cases
- Prioritize based on impact
- Submit to product roadmap

---

## Appendix: Field Reference

### Project Status Values

- `draft` - Created but not yet generated
- `building` - AI is generating code
- `ready` - Code generated, ready to deploy
- `deployed` - Live on subdomain
- `error` - Generation or deployment failed
- `archived` - Soft-deleted by user

### Deployment Status Values

- `pending` - Deployment initiated but not complete
- `active` - Successfully deployed and accessible
- `failed` - Deployment encountered error
- `null` - Not deployed

### App Types

- `productivity` - Task managers, note-taking, etc.
- `utility` - Converters, calculators, tools
- `entertainment` - Games, quizzes, fun apps
- `game` - Interactive games
- `calculator` - Math/finance calculators
- `converter` - Unit converters
- `generator` - Random generators, name generators
- `educational` - Learning tools, flashcards

### Permissions

- `instavibe:view` - View own projects
- `instavibe:create` - Create new projects
- `instavibe:edit` - Edit own projects
- `instavibe:delete` - Delete own projects
- `instavibe:deploy` - Deploy projects to production

**Note:** Admin mode bypasses ownership checks but still requires permissions.

---

**Last Updated:** November 11, 2025
**Maintained By:** Lead Developer Agent
**Version:** v1.0.0-rc
