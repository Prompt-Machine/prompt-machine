# PE2 Export System - Quick Start Guide

## 5-Minute Setup

### Prerequisites
- Prompt Machine installed and running
- PostgreSQL database access
- Node.js API server running

---

## Installation

### Step 1: Install NPM Packages (30 seconds)
```bash
cd /opt/prompt-machine/api
npm install pdfkit glob
```

### Step 2: Run Database Migration (1 minute)
```bash
# Run the migration
psql -U pm_user -d prompt_machine -f /opt/prompt-machine/database/migration-pe2-export-files.sql

# Verify it worked
psql -U pm_user -d prompt_machine -c "SELECT COUNT(*) FROM generated_files;"
```

Expected output: `0` (table exists but empty)

### Step 3: Configure Environment (1 minute)
```bash
# Edit .env file
nano /opt/prompt-machine/api/.env

# Add these lines (OpenAI key optional, only needed for image generation):
OPENAI_API_KEY=sk-your-key-here
STABILITY_API_KEY=sk-your-key-here
IMAGE_GENERATION_PROVIDER=openai
FILE_STORAGE_DIR=/opt/prompt-machine/user-files
```

Save and exit (Ctrl+X, Y, Enter)

### Step 4: Restart API (30 seconds)
```bash
# If using PM2
pm2 restart prompt-machine-api

# If using systemd
systemctl restart prompt-machine-api

# Verify it's running
curl http://localhost:5000/api/health
```

### Step 5: Test It Works (2 minutes)
```bash
# Test PDF generation (anonymous)
curl -X POST http://localhost:5000/api/pe2-runtime/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{
    "project_id": 1,
    "project_name": "Test Tool",
    "inputs": {"test": "value"},
    "output": "This is a test output from the PE2 tool.",
    "save_to_files": false
  }'
```

Expected response:
```json
{
  "success": true,
  "pdf": {
    "filename": "pe2-output-1-*.pdf",
    "fileSize": 12345,
    "downloadUrl": "/api/pe2-runtime/download-temp/..."
  }
}
```

**Done!** 🎉

---

## Quick Usage Examples

### Example 1: Download PDF (Frontend)
```javascript
async function downloadPDF() {
  const response = await fetch(`${apiUrl}/api/pe2-runtime/generate-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      project_id: 123,
      project_name: "My Tool",
      inputs: { field1: "value1" },
      output: "AI generated result here...",
      save_to_files: false
    })
  });

  const data = await response.json();
  // Auto-download
  const a = document.createElement('a');
  a.href = `${apiUrl}${data.pdf.downloadUrl}`;
  a.download = data.pdf.filename;
  a.click();
}
```

### Example 2: Generate Image (Frontend)
```javascript
async function generateImage() {
  const response = await fetch(`${apiUrl}/api/pe2-runtime/generate-image`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // Important for auth
    body: JSON.stringify({
      project_id: 123,
      project_name: "My Tool",
      tool_output: "A magical fantasy castle...",
      save_to_files: true
    })
  });

  const data = await response.json();
  // Display image
  document.getElementById('image').src = `${apiUrl}${data.image.imageUrl}`;
}
```

### Example 3: Enable in PE2 Builder
```javascript
// When creating/editing a PE2 project:
{
  name: "My Amazing Tool",
  enable_pdf_export: true,        // Shows PDF button
  enable_image_generation: true   // Shows image button
  // ... other settings
}
```

---

## Troubleshooting

### Error: "Cannot find module 'pdfkit'"
```bash
cd /opt/prompt-machine/api
npm install pdfkit
pm2 restart prompt-machine-api
```

### Error: "Table generated_files does not exist"
```bash
psql -U pm_user -d prompt_machine -f /opt/prompt-machine/database/migration-pe2-export-files.sql
```

### Error: "Authentication required" for images
Images require authentication. Make sure:
1. User is logged in
2. Request includes `credentials: 'include'`
3. Session cookie is valid

### Error: "Storage quota exceeded"
```sql
-- Check user quota
SELECT storage_quota_bytes, storage_used_bytes
FROM users WHERE id = 'user-uuid-here';

-- Increase quota (10MB = 10485760 bytes)
UPDATE users
SET storage_quota_bytes = 52428800  -- 50MB
WHERE id = 'user-uuid-here';
```

---

## File Locations

**Services:**
- `/opt/prompt-machine/api/src/services/pe2PdfService.js`
- `/opt/prompt-machine/api/src/services/pe2ImageService.js`
- `/opt/prompt-machine/api/src/services/pe2FileStorageService.js`

**Routes:**
- `/opt/prompt-machine/api/src/routes/pe2-runtime.js`

**Deployment:**
- `/opt/prompt-machine/api/src/services/pe2DeploymentService.js`

**Database:**
- `/opt/prompt-machine/database/migration-pe2-export-files.sql`

**Docs:**
- `/opt/prompt-machine/docs/PE2_EXPORT_SYSTEM.md` (detailed)
- `/opt/prompt-machine/docs/PE2_EXPORT_IMPLEMENTATION_SUMMARY.md` (summary)
- `/opt/prompt-machine/docs/PE2_EXPORT_QUICKSTART.md` (this file)

---

## Next Steps

1. **Test with Real PE2 Tool:**
   - Create a PE2 tool
   - Enable PDF export
   - Deploy it
   - Test PDF download
   - If authenticated, test save to files

2. **Configure Image Generation:**
   - Add OpenAI API key to .env
   - Create tool with image generation enabled
   - Test image generation

3. **Monitor Usage:**
   ```sql
   -- View recent files
   SELECT * FROM generated_files ORDER BY created_at DESC LIMIT 10;

   -- Check storage by user
   SELECT * FROM user_pe2_storage_summary;
   ```

4. **Read Full Documentation:**
   - See `/opt/prompt-machine/docs/PE2_EXPORT_SYSTEM.md`

---

## Common Tasks

### View All PE2 Files
```sql
SELECT
  id,
  file_type,
  original_filename,
  file_size_bytes,
  metadata->>'pe2_project_name' as tool_name,
  created_at
FROM generated_files
WHERE metadata->>'source' = 'pe2'
ORDER BY created_at DESC
LIMIT 20;
```

### Clean Up Old Files
```sql
-- Mark files for expiration
UPDATE generated_files
SET expires_at = NOW() + INTERVAL '30 days'
WHERE created_at < NOW() - INTERVAL '90 days';

-- Run cleanup
SELECT cleanup_expired_files();
```

### Check Project Statistics
```sql
SELECT * FROM get_pe2_project_file_stats(123);
```

### Increase User Quota
```sql
UPDATE users
SET storage_quota_bytes = 104857600  -- 100MB
WHERE email = 'user@example.com';
```

---

## API Reference (Quick)

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /api/pe2-runtime/generate-pdf` | No | Generate PDF |
| `POST /api/pe2-runtime/generate-image` | **Yes** | Generate image |
| `GET /api/pe2-runtime/user-files` | **Yes** | List user files |
| `GET /api/pe2-runtime/download/:id` | Depends | Download file |
| `DELETE /api/pe2-runtime/user-files/:id` | **Yes** | Delete file |

---

## Default Settings

- **Storage Quota:** 10MB per user
- **Image Provider:** OpenAI DALL-E
- **File Location:** `/opt/prompt-machine/user-files`
- **PDF Size:** US Letter (8.5" x 11")
- **Image Size:** 1024x1024 (default)

---

## Support

**Issues?**
1. Check API logs: `pm2 logs prompt-machine-api`
2. Check database: `psql -U pm_user -d prompt_machine`
3. Review full docs: `/opt/prompt-machine/docs/PE2_EXPORT_SYSTEM.md`

**Need Help?**
Contact Prompt Machine development team.

---

**Setup Time:** 5 minutes
**Status:** Production Ready
**Version:** 1.0.0
