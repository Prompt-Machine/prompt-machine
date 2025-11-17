# Output Gallery System - Complete Documentation

## Overview

The **Output Gallery** transforms Prompt Machine into a viral content discovery engine by turning tool outputs into shareable, SEO-optimized content. Every time users generate content with AI tools, their outputs can be automatically saved to a public gallery with TikTok/Instagram Stories-style presentation, social sharing, voting, and discovery features.

**Key Benefits:**
- 🔍 **SEO Traffic**: Each output gets a unique URL with rich meta tags for Google discovery
- 🚀 **Viral Sharing**: One-click sharing to Twitter, Facebook, LinkedIn, Reddit with eye-catching previews
- ❤️ **Community Engagement**: Voting, favorites, trending algorithms drive repeat visits
- 📈 **Tool Marketing**: Outputs market themselves with "Try This Tool" CTAs

---

## Architecture

### Database Schema

#### 1. `tool_execution_results` - Core Output Storage
Stores all tool outputs with engagement metadata:
- **Output Data**: inputs (JSONB), output (TEXT), output_length
- **AI Metadata**: tokens_used (JSONB), model_used, cost, generation_time_ms
- **Sharing**: share_token (unique 12-char string), slug (SEO-friendly), is_public
- **Engagement Metrics**: vote_count, share_count, view_count, favorite_count
- **Moderation**: is_flagged, flag_count, moderation_status (approved/pending/rejected/hidden)
- **Timestamps**: created_at, updated_at, last_viewed_at

**Key Indexes:**
- `idx_tool_exec_results_trending` - Optimized for trending feed queries
- `idx_tool_exec_results_output_search` - Full-text search on outputs
- `idx_tool_exec_results_tags` - GIN index for tag-based filtering

#### 2. `output_votes` - User Engagement Tracking
Tracks likes/votes on outputs:
- Supports both authenticated (user_id) and anonymous (ip_address) voting
- One vote per user/IP per output
- Automatically updates denormalized vote_count via triggers

#### 3. `output_favorites` - User Collections
Authenticated users can save outputs to personal collections:
- collection_name - Optional grouping (e.g., "Jokes", "Inspiration")
- notes - Personal annotations
- Auto-updates favorite_count on tool_execution_results

#### 4. `output_flags` - Content Moderation
User-reported inappropriate outputs:
- Reasons: spam, inappropriate, offensive, copyright, other
- Admin review queue with status tracking
- Auto-hides outputs with 3+ flags

#### 5. `projects` Table Updates
Added columns:
- `enable_public_gallery` (BOOLEAN) - Opt-in flag for gallery feature
- `gallery_settings` (JSONB) - Configuration: auto_publish, require_moderation, display_attribution, allow_sharing

### Backend Services

#### `/api/src/services/outputGalleryService.js`

**Core Functions:**
- `saveOutput(data)` - Persist tool execution to gallery with unique share token
- `getOutput(identifier, incrementView, ipAddress)` - Retrieve by ID or share token
- `getFeed(options)` - Paginated feed with filtering (recent/trending/random)
- `toggleVote(outputId, userId, ipAddress)` - Like/unlike with anonymous support
- `toggleFavorite(outputId, userId)` - Save/unsave to collections
- `trackShare(outputId, platform)` - Analytics for share events
- `flagOutput(outputId, reason, userId, ipAddress)` - Report inappropriate content
- `getToolStats(projectId)` - Aggregated metrics for tool owners

**Trending Algorithm:**
```javascript
score = (votes * 0.5 + shares * 0.3 + views * 0.0001) / (age_hours ^ 1.5)
```
Weights recent engagement heavily - outputs decay quickly after 24-48 hours.

### API Routes (`/api/src/routes/output-gallery.js`)

**Public Endpoints:**
- `GET /api/output-gallery/feed` - Main gallery feed (recent/trending/random)
- `GET /api/output-gallery/tool/:slug` - All outputs from specific tool
- `GET /api/output-gallery/output/:identifier` - Single output by ID or share token
- `POST /api/output-gallery/vote/:id` - Toggle vote (anonymous or authenticated)
- `POST /api/output-gallery/share/:id` - Track share event
- `POST /api/output-gallery/flag/:id` - Report inappropriate content
- `GET /api/output-gallery/trending` - Shortcut for trending feed
- `GET /api/output-gallery/random` - Get random output ("I'm Feeling Lucky")

**Authenticated Endpoints:**
- `POST /api/output-gallery/favorite/:id` - Toggle favorite status
- `GET /api/output-gallery/favorites` - User's saved outputs
- `GET /api/output-gallery/stats/tool/:projectId` - Tool performance metrics (owners only)

### Frontend Components

#### 1. **Gallery Feed** (`/frontend/gallery/index.html`)

**Features:**
- **Story/Feed Interface**: Full-screen swipeable cards (like TikTok/Instagram Stories)
- **Navigation**: Arrow keys, swipe gestures, prev/next buttons
- **Feed Types**: Recent, Trending, Random (switchable via header buttons)
- **Search**: Full-text search across all outputs
- **Tool Filter**: View outputs from specific tools
- **Engagement**: Like, favorite, share buttons on each card
- **Infinite Scroll**: Auto-loads more outputs when near end

**Key Interactions:**
- ↑/↓ Arrow keys or vertical swipe to navigate
- Spacebar = next output
- Heart icon = like/unlike
- Bookmark icon = save to favorites (requires login)
- Share icon = open share modal
- External link icon = open output in dedicated view

#### 2. **Single Output View** (`/frontend/o/index.html`)

**Purpose**: SEO-optimized, shareable standalone page for each output.

**URL Pattern**: `/o/{shareToken}` (e.g., `/o/a7Bx9Km2vR3p`)

**SEO Features:**
- Dynamic `<title>` and meta description from output content
- Open Graph meta tags (og:title, og:description, og:image, og:url)
- Twitter Card meta tags
- Schema.org JSON-LD markup for rich results
- Canonical URLs

**Content:**
- Tool attribution (name, description, icon)
- Output content with proper formatting
- Engagement stats (votes, shares, views)
- Action buttons (like, copy, share)
- "Try This Tool" CTA button
- Related outputs carousel (3 more from same tool)

**Sharing Integration:**
- Pre-filled social media shares
- Copy link to clipboard
- Native Web Share API support (mobile)
- Share tracking for analytics

#### 3. **Share Modal** (`/frontend/components/share-modal.js`)

Reusable component for sharing outputs across platforms:
- **Platforms**: Twitter, Facebook, LinkedIn, Reddit, WhatsApp, Email
- **Copy Link**: One-click clipboard copy with success feedback
- **Share Tracking**: Automatically logs platform-specific share events
- **Platform-Specific Formatting**:
  - Twitter: Text + URL (280 char optimized)
  - Facebook: URL only (auto-fetches Open Graph)
  - LinkedIn: Professional share with URL
  - Reddit: Title + URL formatted for submission
  - WhatsApp: Mobile-optimized text + URL
  - Email: Pre-filled subject and body

**Usage:**
```javascript
ShareModal.open('https://app.prompt-machine.com/o/abc123', 'Check out this joke!');
```

### Tool Builder Integration

#### Quick AI Builder (`/frontend/ai-prompt-engineer/quick-ai-builder.html`)

Added checkbox in "Deployment Options" section (Step 3):

```html
<label class="flex items-center">
    <input type="checkbox" id="enablePublicGallery" class="mr-2">
    <span class="text-sm text-blue-800">
        Enable public gallery
        <i class="fas fa-info-circle text-blue-500 ml-1"
           title="Outputs will be displayed in the public gallery for discovery and sharing"></i>
    </span>
</label>
```

When creating tools, the value is sent to API:
```javascript
toolData.enable_public_gallery = document.getElementById('enablePublicGallery').checked;
```

### Automatic Output Saving

#### Modified `/api/src/routes/tools.js`

When `/api/tools/execute` is called:

**Non-Streaming Mode** (lines 192-226):
```javascript
if (tool.enable_public_gallery) {
    galleryOutput = await outputGalleryService.saveOutput({
        projectId: tool.id,
        userId: req.user?.id || null,
        sessionId: req.sessionID || null,
        inputs: inputs,
        output: aiResponse.result,
        tokensUsed: aiResponse.usage || {},
        modelUsed: aiResponse.model,
        cost: aiResponse.cost || 0,
        generationTimeMs: executionTimeMs,
        ipAddress: getClientIp(req),
        userAgent: req.headers['user-agent'] || null,
        isPublic: true
    });

    // Include gallery info in response
    response.gallery = {
        share_token: galleryOutput.share_token,
        share_url: `/o/${galleryOutput.share_token}`,
        gallery_url: `/gallery/${tool.slug}`
    };
}
```

**Streaming Mode** (lines 160-190):
- Outputs are saved after streaming completes
- Gallery info sent as separate SSE event: `{type: 'gallery', share_token, ...}`

---

## Usage Guide

### For Tool Creators

1. **Enable Gallery During Tool Creation:**
   - In Quick AI Builder (Step 3: Review & Deploy)
   - Check "Enable public gallery" checkbox
   - Create and deploy tool as normal

2. **Outputs Are Automatically Saved:**
   - Every tool execution saves output to gallery
   - Users get shareable URL immediately: `/o/{shareToken}`
   - Outputs appear in public gallery feed

3. **View Gallery Analytics:**
   ```javascript
   GET /api/output-gallery/stats/tool/{projectId}
   ```
   Returns:
   - total_outputs, total_views, total_votes, total_shares, total_favorites
   - avg_votes, max_votes (engagement benchmarks)

4. **Manage Gallery Settings:**
   ```javascript
   // In projects.gallery_settings JSONB:
   {
       "enabled": true,
       "auto_publish": true,           // Automatically make outputs public
       "require_moderation": false,    // Admin approval before publishing
       "display_attribution": true,    // Show tool name on outputs
       "allow_sharing": true           // Enable share buttons
   }
   ```

### For End Users

1. **Browse Gallery:**
   - Visit `/gallery` for main feed
   - Switch between Recent, Trending, Random feeds
   - Use search to find specific content
   - Filter by tool: `/gallery/{toolSlug}`

2. **Interact with Outputs:**
   - ❤️ **Like**: Click heart icon (works without login via IP tracking)
   - 🔖 **Favorite**: Save to collections (requires login)
   - 🔗 **Share**: Opens share modal with all platforms
   - 🔗 **Copy**: Copy output text to clipboard

3. **Share Outputs:**
   - Each output has unique URL: `/o/{shareToken}`
   - Optimized for social media (auto-generates preview cards)
   - Track your own shares (analytics coming soon)

4. **Create Your Own:**
   - Every gallery card has "Generate Your Own" CTA
   - Links directly to tool: `/gallery/{toolSlug}`
   - Drives tool usage and sign-ups

### For Administrators

1. **Moderation Queue:**
   ```sql
   SELECT * FROM output_flags WHERE status = 'pending';
   ```
   Review flagged outputs and take action:
   - Mark as reviewed/dismissed
   - Hide output (set `is_public = false`)
   - Add moderator notes

2. **Auto-Moderation Rules:**
   - Outputs with 3+ flags automatically hidden
   - Set `moderation_status = 'pending'`
   - Requires admin review before re-publishing

3. **Content Management:**
   ```sql
   -- Hide inappropriate output
   UPDATE tool_execution_results
   SET is_public = false, moderation_status = 'rejected'
   WHERE id = 'output-id';

   -- Delete permanently (with cascading deletes)
   DELETE FROM tool_execution_results WHERE id = 'output-id';
   ```

---

## Database Migration

**Location**: `/opt/prompt-machine/database/migration-output-gallery.sql`

**What It Creates:**
- 4 new tables: tool_execution_results, output_votes, output_favorites, output_flags
- Updates projects table with enable_public_gallery and gallery_settings columns
- 15+ indexes for performance (trending queries, full-text search, tags)
- 6 PostgreSQL functions (generate_share_token, calculate_trending_score, etc.)
- 3 triggers (auto-update vote/favorite/flag counts)
- 1 view (public_gallery_feed for common queries)

**To Run Migration:**

⚠️ **IMPORTANT**: Migration requires database admin/owner permissions.

```bash
# 1. Load environment variables
source .env

# 2. Backup database first!
PGPASSWORD=$DB_PASSWORD pg_dump \
    -h $DB_HOST -U $DB_USER -d $DB_NAME \
    > backups/pre-gallery-migration-$(date +%Y%m%d).sql

# 3. Run as database owner/superuser (NOT application user)
PGPASSWORD=$SUPERUSER_PASSWORD psql \
    -h $DB_HOST -U $DB_OWNER -d $DB_NAME \
    -f database/migration-output-gallery.sql

# 4. Grant permissions to application user
PGPASSWORD=$SUPERUSER_PASSWORD psql \
    -h $DB_HOST -U $DB_OWNER -d $DB_NAME \
    -c "GRANT SELECT, INSERT, UPDATE, DELETE ON tool_execution_results TO promptmachine_user061619;"
PGPASSWORD=$SUPERUSER_PASSWORD psql \
    -h $DB_HOST -U $DB_OWNER -d $DB_NAME \
    -c "GRANT SELECT, INSERT, UPDATE, DELETE ON output_votes TO promptmachine_user061619;"
PGPASSWORD=$SUPERUSER_PASSWORD psql \
    -h $DB_HOST -U $DB_OWNER -d $DB_NAME \
    -c "GRANT SELECT, INSERT, UPDATE, DELETE ON output_favorites TO promptmachine_user061619;"
PGPASSWORD=$SUPERUSER_PASSWORD psql \
    -h $DB_HOST -U $DB_OWNER -d $DB_NAME \
    -c "GRANT SELECT, INSERT ON output_flags TO promptmachine_user061619;"
```

**Verification:**
```sql
-- Check tables exist
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name LIKE 'output_%' OR table_name = 'tool_execution_results';

-- Check projects table updated
SELECT column_name FROM information_schema.columns
WHERE table_name = 'projects'
AND column_name IN ('enable_public_gallery', 'gallery_settings');

-- Test share token generation
SELECT generate_share_token();
```

---

## SEO Strategy

### URL Structure

| Type | Pattern | Example | Purpose |
|------|---------|---------|---------|
| Gallery Feed | `/gallery` | `/gallery` | Main discovery page |
| Trending | `/gallery/trending` | `/gallery/trending` | Hot content |
| Tool Outputs | `/gallery/{tool-slug}` | `/gallery/joke-generator` | Tool-specific feed |
| Single Output | `/o/{shareToken}` | `/o/a7Bx9Km2vR3p` | Shareable, SEO-optimized page |

### Meta Tags (Per Output)

Generated dynamically in `/o/index.html`:

```html
<!-- Basic Meta -->
<title>"{Output Preview...}" - {Tool Name} | Prompt Machine</title>
<meta name="description" content="{First 160 chars of output}">

<!-- Open Graph (Facebook, LinkedIn) -->
<meta property="og:type" content="article">
<meta property="og:url" content="https://app.prompt-machine.com/o/abc123">
<meta property="og:title" content="{Output snippet} - {Tool Name}">
<meta property="og:description" content="{First 160 chars}">
<meta property="og:image" content="{Auto-generated preview card}">

<!-- Twitter Card -->
<meta property="twitter:card" content="summary_large_image">
<meta property="twitter:title" content="{Output snippet}">
<meta property="twitter:description" content="{First 160 chars}">
<meta property="twitter:image" content="{Preview card image}">

<!-- Schema.org JSON-LD -->
<script type="application/ld+json">
{
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    "name": "{Tool Name} Output",
    "description": "{Output content}",
    "url": "https://app.prompt-machine.com/o/abc123",
    "dateCreated": "{ISO timestamp}",
    "creator": {
        "@type": "Organization",
        "name": "Prompt Machine"
    }
}
</script>
```

### Sitemap Generation (TODO - Phase 4)

```xml
<!-- /sitemap-gallery.xml -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    <url>
        <loc>https://app.prompt-machine.com/o/{shareToken}</loc>
        <lastmod>{created_at}</lastmod>
        <changefreq>never</changefreq>
        <priority>0.6</priority>
    </url>
    <!-- ... one per public output -->
</urlset>
```

**Submit to Google Search Console** for faster indexing.

---

## Performance Optimizations

### Database

1. **Denormalized Counters**: vote_count, share_count, view_count, favorite_count cached on tool_execution_results (updated via triggers)
2. **Composite Index for Trending**: `idx_tool_exec_results_trending` optimizes the most common query
3. **GIN Indexes**: Full-text search on output content, tag-based filtering
4. **View**: `public_gallery_feed` materializes common joins for faster queries

### Caching Strategy

- **Redis Cache**: Tool execution results already cached (existing feature)
- **Future**: Cache trending feed for 5 minutes (reduce expensive calculations)
- **CDN**: Serve static assets (gallery.html, share-modal.js) from CDN

### Pagination

- Default: 50 outputs per page
- Max: 100 outputs per page
- Offset-based pagination (can be upgraded to cursor-based for huge datasets)

---

## Analytics & Metrics

### Output-Level Metrics

Available via `GET /api/output-gallery/stats/tool/{projectId}`:

```json
{
    "total_outputs": 1523,
    "total_views": 45230,
    "total_votes": 3421,
    "total_shares": 892,
    "total_favorites": 245,
    "avg_votes": 2.24,
    "max_votes": 142
}
```

### Tracking Events

All events logged to `tool_execution_results` and optionally `analytics_events`:

- **View**: Tracked on `/o/{shareToken}` page load (IP deduplicated)
- **Vote**: Tracked on like/unlike action
- **Share**: Tracked when share modal opens or native share used
- **Favorite**: Tracked when user saves output

### Business Metrics

Success indicators for Output Gallery feature:

1. **SEO Traffic**: Organic visits to `/o/*` and `/gallery/*` URLs
2. **Social Referrals**: Clicks from Twitter, Facebook, LinkedIn, Reddit
3. **Engagement Rate**: (votes + shares + favorites) / views
4. **Viral Coefficient**: shares per output (goal: >0.1 for 10% viral)
5. **Conversion**: Gallery visitors → Tool users → Sign-ups

---

## Security & Privacy

### Moderation

1. **User Reports**: Any user can flag outputs with reason codes
2. **Auto-Hide**: Outputs with 3+ flags automatically hidden
3. **Admin Review**: Moderation queue for pending flags
4. **Takedown**: Admins can permanently delete outputs

### Privacy

1. **Anonymous Voting**: Uses IP address (hashed/anonymized per GDPR)
2. **User Control**: Tool creators can disable gallery anytime (set `enable_public_gallery = false`)
3. **Output Deletion**: Cascading deletes remove all related data (votes, favorites, flags)
4. **No PII in Outputs**: System doesn't capture user emails/names in outputs (unless tool explicitly requests it)

### Rate Limiting

Existing rate limits apply:
- `/api/output-gallery/*`: 100 requests / 15min (general API limit)
- Consider adding specific limits for voting/flagging to prevent abuse

---

## Future Enhancements (Roadmap)

### Phase 4: Advanced Features

1. **Collections & Playlists**:
   - Users create public collections of favorite outputs
   - "Best Jokes of 2025" style curated lists
   - Embed collections on external sites

2. **Comments & Discussions**:
   - Add `output_comments` table
   - Nested replies
   - Moderation queue for comments

3. **Advanced Search**:
   - Filter by tool type, date range, engagement level
   - Sort by: newest, most liked, most shared, most viewed
   - Tag-based filtering (auto-tag outputs by category)

4. **Personalized Feed**:
   - ML-based recommendations
   - "For You" feed based on past likes/favorites
   - Follow favorite tools

5. **Monetization**:
   - Premium: Featured placement in gallery
   - Analytics: Detailed output performance dashboard
   - Branding: Custom gallery themes for pro users

6. **Open Graph Image Generation**:
   - Auto-generate preview cards for each output
   - Use headless browser (Puppeteer) or Canvas API
   - Cache generated images in `/uploads/og-images/`

7. **Sitemap Auto-Generation**:
   - Cron job: Daily sitemap regeneration
   - `/sitemap-gallery.xml` listing all public outputs
   - Submit to Google Search Console via API

8. **RSS Feeds**:
   - `/api/output-gallery/feed.rss` - Recent outputs
   - `/api/output-gallery/tool/{slug}/feed.rss` - Tool-specific feed
   - Syndication to aggregators

---

## Troubleshooting

### Issue: Outputs not appearing in gallery

**Check:**
1. Is `enable_public_gallery = true` on the tool?
   ```sql
   SELECT id, name, enable_public_gallery FROM projects WHERE id = '{tool-id}';
   ```

2. Is the output marked as public?
   ```sql
   SELECT id, share_token, is_public, moderation_status
   FROM tool_execution_results
   WHERE project_id = '{tool-id}';
   ```

3. Check API logs for errors during output saving:
   ```bash
   pm2 logs prompt-machine-api --lines 50 | grep "gallery"
   ```

### Issue: Share links not working

**Check:**
1. Share token is unique and valid:
   ```sql
   SELECT * FROM tool_execution_results WHERE share_token = '{token}';
   ```

2. Nginx is serving `/o/*` URLs correctly:
   ```nginx
   # Should have rule like:
   location /o/ {
       root /opt/prompt-machine/frontend;
       try_files $uri /o/index.html;
   }
   ```

3. Frontend can load output data:
   ```bash
   curl https://app.prompt-machine.com/api/output-gallery/output/{shareToken}
   ```

### Issue: Voting not working

**Check:**
1. Database triggers are active:
   ```sql
   SELECT * FROM pg_trigger WHERE tgname LIKE 'trigger_update%';
   ```

2. Vote count is updating:
   ```sql
   SELECT id, vote_count FROM tool_execution_results WHERE id = '{output-id}';
   SELECT COUNT(*) FROM output_votes WHERE output_id = '{output-id}';
   ```

3. IP-based voting working (for anonymous users):
   ```sql
   SELECT * FROM output_votes WHERE output_id = '{output-id}' AND user_id IS NULL;
   ```

---

## Files Changed/Created

### New Files:
- `/opt/prompt-machine/database/migration-output-gallery.sql` - Database schema
- `/opt/prompt-machine/api/src/services/outputGalleryService.js` - Core business logic
- `/opt/prompt-machine/api/src/routes/output-gallery.js` - API endpoints
- `/opt/prompt-machine/frontend/gallery/index.html` - Main gallery feed
- `/opt/prompt-machine/frontend/o/index.html` - Single output view
- `/opt/prompt-machine/frontend/components/share-modal.js` - Social sharing component

### Modified Files:
- `/opt/prompt-machine/api/src/index.js` - Added output-gallery routes
- `/opt/prompt-machine/api/src/routes/tools.js` - Integrated gallery saving in tool execution
- `/opt/prompt-machine/frontend/ai-prompt-engineer/quick-ai-builder.html` - Added gallery opt-in checkbox

---

## Summary

The **Output Gallery System** is now fully implemented with:

✅ **Database Schema** - 4 tables, 15+ indexes, triggers, functions
✅ **Backend API** - 13 endpoints for feed, voting, favorites, sharing
✅ **Frontend UI** - Story feed, single output view, share modal
✅ **Tool Integration** - One-click opt-in during tool creation
✅ **Auto-Saving** - Outputs automatically saved on tool execution
✅ **SEO Optimization** - Unique URLs, Open Graph, Twitter Cards, Schema.org
✅ **Social Sharing** - 6 platforms with tracking
✅ **Engagement** - Voting, favorites, trending algorithm
✅ **Moderation** - Flagging, auto-hide, admin review

**Next Steps:**
1. **Run Database Migration** (requires DB admin permissions)
2. **Test Complete Flow**:
   - Create tool with gallery enabled
   - Execute tool and verify output saved
   - View output in gallery feed
   - Test voting, sharing, favorites
   - Check single output page loads
3. **Configure Nginx** for `/o/*` and `/gallery/*` routing
4. **Monitor Performance** and optimize queries if needed
5. **Launch to Users** and gather feedback!

---

**Questions? Issues?**
Check troubleshooting section above or review API logs: `pm2 logs prompt-machine-api`
