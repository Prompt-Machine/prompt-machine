# Universal PDF and Image Generation System

**Version:** 4.0.0
**Date:** October 31, 2025
**Status:** Production Ready (PDF), Planned (Image)

---

## Overview

Prompt Machine includes a universal system for generating downloadable PDFs and images from any tool's output. This feature allows tool creators to offer downloadable files to end users, with automatic storage for logged-in users.

### Key Features

✅ **Universal PDF Generation** - Any tool can output PDFs
✅ **User Storage Integration** - 10MB free storage per account
✅ **Anonymous Support** - Temporary downloads for non-logged-in users
✅ **Template System** - Multiple PDF templates (simple, detailed, branded, report)
✅ **Specialized Generators** - Custom PDF generators for specific tool types
🔄 **Image Generation** - Planned (DALL-E, Stable Diffusion integration)

---

## How It Works

### For Tool Creators

When creating a tool via Prompt Engineer, you can enable PDF and/or Image output:

**Step 1: Enable Output Formats**
```javascript
// In the tool creation form or database:
output_formats: {
  "pdf": true,      // Enable PDF generation
  "image": false,   // Enable image generation (coming soon)
  "gif": false,     // Enable GIF generation (future)
  "video": false    // Enable video generation (future)
}
```

**Step 2: Choose PDF Template** (if PDF enabled)
```javascript
pdf_template: 'simple'  // Options: simple, detailed, branded, report
enable_watermark: false  // Add "Powered by Prompt Machine" watermark
```

**That's it!** The system automatically generates PDFs when users run your tool.

### For End Users

**Logged-In Users:**
- PDFs are automatically saved to their account
- Downloads count against 10MB storage limit
- Can manage files in "My Files" section
- Files persist indefinitely (unless deleted or storage full)

**Anonymous Users:**
- Get temporary download links
- Files stored for 24 hours then deleted
- See message: "Login to save PDFs permanently to your account"

---

## Architecture

### Database Schema

**projects table:**
```sql
output_formats    JSONB DEFAULT '{"pdf": false, "image": false, "gif": false, "video": false}'
pdf_template      VARCHAR(50) DEFAULT 'simple'
enable_watermark  BOOLEAN DEFAULT false
```

**generated_files table:**
```sql
CREATE TABLE generated_files (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    project_id UUID REFERENCES projects(id),
    file_type VARCHAR(10),  -- 'pdf', 'image', 'gif', 'video'
    file_path TEXT,
    original_filename VARCHAR(255),
    mime_type VARCHAR(100),
    file_size_bytes BIGINT,
    metadata JSONB,
    created_at TIMESTAMP DEFAULT NOW()
);
```

**users table storage tracking:**
```sql
storage_used_mb    NUMERIC(10,2) DEFAULT 0
storage_limit_mb   NUMERIC(10,2) DEFAULT 10  -- 10MB free per account
```

### Code Flow

**File:** `/opt/prompt-machine/api/src/routes/tools.js`

**Execution Flow:**
1. User submits tool form → API executes tool
2. AI generates text output
3. **Check `output_formats.pdf`**:
   - If `true` → Generate PDF
   - If `false` → Skip PDF generation
4. **PDF Generation**:
   - Check for specialized generator (e.g., pumpkinPdfService)
   - Fall back to universal `pdfGenerator` service
5. **Storage**:
   - **Logged-in users:** Save to `generated_files` table, update storage usage
   - **Anonymous users:** Save to temp directory, provide download link
6. **Response:**
   ```json
   {
     "success": true,
     "result": "AI-generated text output...",
     "pdf": {
       "file_id": "uuid",  // Only for logged-in users
       "download_url": "/api/storage/download/uuid",
       "filename": "tool-output-123.pdf",
       "size_bytes": 45678,
       "saved_to_account": true  // true for logged-in, false for anonymous
     }
   }
   ```

---

## PDF Generation Services

### 1. Universal PDF Generator

**File:** `/opt/prompt-machine/api/src/services/pdfGenerator.js`

**Purpose:** Generate PDFs for any tool type using predefined templates

**Templates:**

#### Simple Template
- Clean, minimalist design
- Title, output content, timestamp
- Best for: Text-based outputs, simple tools

#### Detailed Template
- Structured sections
- Metadata display (inputs, settings)
- Table of contents (for long outputs)
- Best for: Complex analysis tools, reports

#### Branded Template
- Prominent Prompt Machine branding
- Purple gradient header/footer
- Professional appearance
- Best for: Public-facing outputs, demos

#### Report Template
- Executive summary
- Sections with headings
- Charts/graphs support (future)
- Best for: Business tools, assessments

**Usage:**
```javascript
const pdfGenerator = require('../services/pdfGenerator');

const pdfResult = await pdfGenerator.generatePDF({
    userId: req.user?.id || 'anonymous',
    toolId: tool.id,
    toolName: tool.name,
    output: aiResponse.result,
    template: 'simple',  // or 'detailed', 'branded', 'report'
    includeWatermark: false,
    metadata: {
        inputs: { field1: 'value1' },
        tool_category: 'utility'
    }
});

// Returns:
// {
//   filename: 'output-123.pdf',
//   relativePath: 'generated/user123/output-123.pdf',
//   absolutePath: '/opt/prompt-machine/user-files/...',
//   fileSize: 45678,
//   mimeType: 'application/pdf'
// }
```

### 2. Specialized PDF Generators

**Purpose:** Custom PDF layouts for specific tool types

**Example: Pumpkin Carving Template**

**File:** `/opt/prompt-machine/api/src/services/pumpkinPdfService.js`

**Features:**
- 3-page PDF: Cover, Template, Instructions
- Scaled template box matching user dimensions
- Corner alignment markers
- Safety tips and carving instructions

**When to Create Specialized Generators:**
- Tool output requires specific layout (not generic text)
- Visual templates needed (forms, templates, designs)
- Industry-specific formatting (invoices, contracts, certificates)

**How to Add:**
```javascript
// 1. Create service file:
//    /opt/prompt-machine/api/src/services/mySpecialPdfService.js

// 2. In tools.js execution endpoint:
if (tool.slug.includes('my-special-tool')) {
    const mySpecialPdfService = require('../services/mySpecialPdfService');
    pdfResult = await mySpecialPdfService.generate({ ... });
} else {
    // Use universal generator
    pdfResult = await pdfGenerator.generatePDF({ ... });
}
```

---

## Storage Management

### User Storage Limits

**Default Allocation:**
- **Free Tier:** 10MB per account
- **Premium Plans:** Can increase via subscription

**Storage Tracking:**
```sql
-- Check user storage
SELECT
    storage_used_mb,
    storage_limit_mb,
    (storage_limit_mb - storage_used_mb) as available_mb
FROM users
WHERE id = $1;

-- List user's files
SELECT
    file_type,
    original_filename,
    file_size_bytes,
    created_at
FROM generated_files
WHERE user_id = $1
ORDER BY created_at DESC;
```

### File Management API

**Endpoints:**

**Download File (Logged-In Users):**
```http
GET /api/storage/download/:file_id
Authorization: Bearer <jwt_token>
```

**Download Temp File (Anonymous):**
```http
GET /api/tools/download-temp-pdf?path=<encoded_path>
```

**Delete File:**
```http
DELETE /api/storage/delete/:file_id
Authorization: Bearer <jwt_token>
```

**List My Files:**
```http
GET /api/storage/my-files
Authorization: Bearer <jwt_token>
```

### Cleanup Jobs

**Temporary Files Cleanup:**
```bash
# Run daily via cron
node api/src/jobs/cleanupTempFiles.js
```

**What it does:**
- Deletes files in `generated/anonymous/` older than 24 hours
- Removes orphaned files (no database record)
- Logs cleanup statistics

---

## Image Generation (Planned)

### Current Status
⏳ Infrastructure ready, AI integration pending

### Planned Implementation

**Option 1: DALL-E Integration**
```javascript
// /opt/prompt-machine/api/src/services/imageGenerator.js
const OpenAI = require('openai');

async function generateImage(options) {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const response = await openai.images.generate({
        model: "dall-e-3",
        prompt: options.output,  // AI-generated description
        size: "1024x1024",
        quality: "standard",
        n: 1
    });

    // Download and save image
    // Return file info like pdfGenerator
}
```

**Option 2: Stable Diffusion**
```javascript
// Self-hosted or via API (e.g., Stability AI, Replicate)
```

**Option 3: Midjourney**
```javascript
// Via API (when available)
```

### Enabling Image Generation

**Step 1:** Set up AI image API credentials
```bash
# In .env
OPENAI_API_KEY=sk-...
# or
STABILITY_API_KEY=...
```

**Step 2:** Implement `imageGenerator.js` service

**Step 3:** Update tools.js to call image generator:
```javascript
if (outputFormats.image === true) {
    const imageGenerator = require('../services/imageGenerator');
    const imageResult = await imageGenerator.generateImage({
        userId: req.user?.id || 'anonymous',
        toolId: tool.id,
        output: aiResponse.result,  // Use AI output as prompt
        style: tool.image_style || 'realistic',
        size: tool.image_size || '1024x1024'
    });

    // Save to storage (same logic as PDF)
}
```

**Step 4:** Add UI to frontend for image display/download

---

## Frontend Integration

### Tool Creation UI

When creating a tool, show checkboxes:

```html
<div class="output-formats">
    <h3>Output Formats</h3>
    <label>
        <input type="checkbox" name="pdf_enabled" value="true">
        Enable PDF Download
    </label>

    <div id="pdf-options" class="hidden">
        <label>PDF Template:</label>
        <select name="pdf_template">
            <option value="simple">Simple</option>
            <option value="detailed">Detailed</option>
            <option value="branded">Branded</option>
            <option value="report">Report</option>
        </select>

        <label>
            <input type="checkbox" name="enable_watermark" value="true">
            Include Watermark
        </label>
    </div>

    <label>
        <input type="checkbox" name="image_enabled" value="true" disabled>
        Enable Image Generation (Coming Soon)
    </label>
</div>
```

### Tool Output Display

**Show Download Buttons:**

```javascript
// In tool.js (frontend)
if (response.pdf) {
    const pdfInfo = response.pdf;

    const downloadBtn = document.createElement('a');
    downloadBtn.href = pdfInfo.download_url;
    downloadBtn.className = 'btn btn-primary';
    downloadBtn.innerHTML = `
        <i class="fas fa-file-pdf"></i>
        Download PDF (${formatBytes(pdfInfo.size_bytes)})
    `;
    downloadBtn.target = '_blank';

    resultContainer.appendChild(downloadBtn);

    // Show storage message
    if (pdfInfo.saved_to_account) {
        showMessage('PDF saved to your account', 'success');
    } else if (pdfInfo.note) {
        showMessage(pdfInfo.note, 'info');
    }
}
```

**My Files Page:**

Display user's generated files with:
- Filename
- Tool name
- File size
- Created date
- Download button
- Delete button
- Storage usage indicator

---

## Testing

### Test PDF Generation

**1. Enable PDF for a test tool:**
```sql
UPDATE projects
SET output_formats = '{"pdf": true, "image": false}'::jsonb,
    pdf_template = 'simple'
WHERE slug = 'your-test-tool';
```

**2. Execute tool via API:**
```bash
curl -X POST https://api.prompt-machine.com/api/tools/execute \
  -H "Content-Type: application/json" \
  -d '{
    "tool_id": "tool-uuid",
    "inputs": { "field": "value" }
  }'
```

**3. Check response for PDF object:**
```json
{
  "pdf": {
    "download_url": "...",
    "filename": "...",
    "saved_to_account": false
  }
}
```

**4. Test with authenticated user:**
```bash
curl -X POST https://api.prompt-machine.com/api/tools/execute \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <jwt_token>" \
  -d '{ ... }'
```

**5. Verify storage tracking:**
```sql
SELECT storage_used_mb FROM users WHERE id = 'user-uuid';
SELECT * FROM generated_files WHERE user_id = 'user-uuid';
```

### Test Storage Limits

**Simulate storage full:**
```sql
-- Set user's storage to near limit
UPDATE users SET storage_used_mb = 9.9 WHERE id = 'test-user';

-- Try generating PDF (should fail or warn if over limit)
```

---

## Troubleshooting

### PDF Not Generating

**Check:**
1. `output_formats.pdf` is `true` in database
2. Tool execution successful (AI output exists)
3. File storage directory has write permissions: `/opt/prompt-machine/user-files/`
4. PDFKit installed: `npm list pdfkit`

**Logs:**
```bash
pm2 logs prompt-machine-api | grep -i pdf
```

### Storage Not Updating

**Check:**
1. `generated_files` record created
2. `storage_used_mb` updated in `users` table
3. File size calculation correct (bytes → MB)

**Query:**
```sql
SELECT
    u.id,
    u.storage_used_mb,
    COUNT(gf.id) as file_count,
    SUM(gf.file_size_bytes) / (1024*1024) as calculated_mb
FROM users u
LEFT JOIN generated_files gf ON gf.user_id = u.id
WHERE u.id = 'user-uuid'
GROUP BY u.id;
```

### Download Links Not Working

**Anonymous users:**
- Check temp file exists: `ls generated/anonymous/`
- Verify download endpoint: `GET /api/tools/download-temp-pdf`

**Logged-in users:**
- Check `generated_files` record exists
- Verify file_id is valid UUID
- Check storage download endpoint: `GET /api/storage/download/:file_id`

---

## Future Enhancements

### Phase 1: Image Generation (Q1 2026)
- [ ] Integrate DALL-E 3 API
- [ ] Add image style options (realistic, cartoon, abstract)
- [ ] Size options (512x512, 1024x1024, 1024x1792)
- [ ] Frontend image display with zoom/download

### Phase 2: Advanced Features (Q2 2026)
- [ ] GIF generation (animated outputs)
- [ ] Video generation (short clips)
- [ ] Batch PDF generation (multiple outputs)
- [ ] PDF editing (merge, split, annotate)

### Phase 3: Storage Tiers (Q2 2026)
- [ ] Premium storage plans (50MB, 100MB, 1GB)
- [ ] Storage management UI (sort, search, bulk delete)
- [ ] File sharing (share generated files with others)
- [ ] Version history (keep multiple versions)

### Phase 4: Templates Marketplace (Q3 2026)
- [ ] User-created PDF templates
- [ ] Template marketplace
- [ ] Custom branding (upload logos, colors)
- [ ] Template preview before generation

---

## API Reference

### Tool Execution Response

```typescript
interface ToolExecutionResponse {
    success: boolean;
    result: string;  // AI-generated output
    tool_name: string;
    timestamp: string;

    // PDF output (if enabled)
    pdf?: {
        file_id?: string;  // UUID (logged-in users only)
        download_url: string;
        filename: string;
        size_bytes: number;
        saved_to_account: boolean;
        note?: string;  // Message for anonymous users
    };

    // Image output (if enabled - future)
    image?: {
        file_id?: string;
        download_url: string;
        filename: string;
        size_bytes: number;
        saved_to_account: boolean;
        width: number;
        height: number;
    };

    // Errors (non-fatal)
    pdf_error?: string;
    image_error?: string;
}
```

### Project Output Formats

```typescript
interface ProjectOutputFormats {
    pdf: boolean;     // Enable PDF generation
    image: boolean;   // Enable image generation
    gif: boolean;     // Enable GIF generation (future)
    video: boolean;   // Enable video generation (future)
}

interface Project {
    id: string;
    name: string;
    output_formats: ProjectOutputFormats;
    pdf_template: 'simple' | 'detailed' | 'branded' | 'report';
    enable_watermark: boolean;
    // ... other fields
}
```

---

## Conclusion

The Universal PDF and Image Generation System provides a powerful, flexible way for tool creators to offer downloadable outputs without writing any additional code. Simply enable the output format during tool creation, and the system handles generation, storage, and delivery automatically.

**Key Benefits:**
- ✅ No code required for tool creators
- ✅ Automatic storage management
- ✅ Works for both logged-in and anonymous users
- ✅ Multiple PDF templates
- ✅ Extensible for future formats (images, GIFs, videos)

For questions or issues, contact the development team or file a GitHub issue.

---

**Last Updated:** October 31, 2025
**Version:** 4.0.0
**Maintained By:** Prompt Machine Development Team
