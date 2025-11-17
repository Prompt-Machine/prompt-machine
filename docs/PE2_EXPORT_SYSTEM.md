# PE2 Export & File Management System
**Complete Documentation for PDF/Image Export and Saved Files Integration**

## Table of Contents
1. [Overview](#overview)
2. [Features](#features)
3. [Architecture](#architecture)
4. [Services](#services)
5. [API Endpoints](#api-endpoints)
6. [User Interface](#user-interface)
7. [Database Schema](#database-schema)
8. [Usage Examples](#usage-examples)
9. [Configuration](#configuration)
10. [Testing](#testing)
11. [Deployment](#deployment)

---

## Overview

The PE2 Export System provides comprehensive file generation and management capabilities for PE2 (Prompt Engineer v2) tools, allowing users to:

- **Export tool results as professional PDFs** (anonymous + authenticated users)
- **Generate AI images** from tool outputs (authenticated users only)
- **Save files to personal file storage** (authenticated users only)
- **Share files** via unique tokens
- **Manage storage quotas** per user

### Key Benefits
- Professional PDF exports with branding and formatting
- AI-powered image generation from text outputs
- Seamless integration with user file management
- Storage quota enforcement
- Public sharing capabilities
- Complete audit trail

---

## Features

### 1. PDF Export

#### For Anonymous Users:
- Download professionally formatted PDFs
- Includes:
  - Tool name and branding
  - User inputs (all submitted fields)
  - AI-generated output
  - Timestamp
  - PE2 branding/watermark
  - Professional formatting

#### For Authenticated Users:
- Everything anonymous users get, PLUS:
- "Save to My Files" button
- Permanent storage in user's account
- Metadata tracking (tool name, date, inputs)
- Download history
- Share via unique tokens

### 2. Image Generation

**Authentication Required**

- AI-powered image generation from tool outputs
- Support for multiple providers:
  - OpenAI DALL-E (dall-e-2, dall-e-3)
  - Stability AI (Stable Diffusion)
  - Midjourney (coming soon)
- Automatic prompt enhancement using Claude
- Customizable styles and parameters
- Direct download or save to files
- Image embedding in PDF exports

### 3. Saved Files Integration

**Authentication Required**

#### Backend:
- Connects to existing file storage system
- Tracks PE2-specific metadata
- Enforces storage quotas
- Automatic cleanup of expired files

#### Frontend:
- Detects authentication status
- Shows "Save to My Files" when logged in
- Handles auth redirects gracefully
- Success/error notifications

#### User Dashboard:
- View all PE2-generated files
- Filter by type (PDF/Image)
- Filter by source tool
- Download or delete files
- View storage usage

---

## Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                     PE2 Deployed Tool UI                     │
│  (HTML/JavaScript in pe2DeploymentService.js)               │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────┐
│              PE2 Runtime API Endpoints                       │
│         (routes/pe2-runtime.js)                             │
│                                                              │
│  • POST /api/pe2-runtime/generate-pdf                       │
│  • POST /api/pe2-runtime/generate-image                     │
│  • POST /api/pe2-runtime/save-result                        │
│  • GET  /api/pe2-runtime/download/:fileId                   │
│  • GET  /api/pe2-runtime/download-temp/:filename            │
│  • GET  /api/pe2-runtime/user-files                         │
│  • DELETE /api/pe2-runtime/user-files/:fileId               │
└──────────────┬──────────────────┬──────────────┬────────────┘
               │                  │              │
               ▼                  ▼              ▼
┌──────────────────┐  ┌──────────────┐  ┌─────────────────┐
│ pe2PdfService    │  │ pe2ImageSvc  │  │ pe2FileStorage  │
│                  │  │              │  │     Service     │
│ • Generate PDFs  │  │ • OpenAI     │  │ • Save to DB    │
│ • Add images     │  │ • Stability  │  │ • Quota check   │
│ • Save option    │  │ • Midjourney │  │ • File mgmt     │
└──────────────────┘  └──────────────┘  └─────────────────┘
               │                  │              │
               └──────────────────┴──────────────┘
                                  │
                                  ▼
                ┌──────────────────────────────────┐
                │      generated_files table        │
                │  • File metadata                  │
                │  • Storage tracking               │
                │  • Share tokens                   │
                └──────────────────────────────────┘
```

### Data Flow

1. **User generates result** in PE2 tool
2. **Tool stores** result, inputs, and stats
3. **User clicks** "Download PDF" or "Generate Image"
4. **Frontend calls** appropriate API endpoint
5. **Service layer** generates file (PDF/Image)
6. **If save requested**, file stored in database
7. **Storage quota** checked and updated
8. **File returned** to user (download or display)

---

## Services

### 1. pe2PdfService.js

**Location:** `/opt/prompt-machine/api/src/services/pe2PdfService.js`

#### Main Function: `generateToolOutputPDF(options)`

**Parameters:**
```javascript
{
  projectName: string,        // Tool name
  inputs: object,             // User inputs
  output: string,             // AI-generated output
  stats: object,              // Execution stats (optional)
  userId: string,             // User UUID
  projectId: number,          // PE2 Project ID
  generatedImage: string,     // Path to image (optional)
  saveToFiles: boolean        // Save to user files? (optional)
}
```

**Returns:**
```javascript
{
  filename: string,
  relativePath: string,
  absolutePath: string,
  fileSize: number,
  mimeType: string,
  projectId: number,
  projectName: string,
  savedToFiles: boolean,
  savedFileId: string,        // If saved
  shareUrl: string,           // If saved
  downloadUrl: string         // If saved
}
```

**Features:**
- US Letter size (8.5" x 11")
- Cover page with inputs summary
- Multi-page output formatting
- Optional image page
- Professional branding
- Auto-save to user files option

---

### 2. pe2ImageService.js

**Location:** `/opt/prompt-machine/api/src/services/pe2ImageService.js`

#### Main Function: `generateImage(options)`

**Parameters:**
```javascript
{
  prompt: string,             // Image generation prompt
  projectName: string,        // Tool name
  projectId: number,          // PE2 Project ID
  userId: string,             // User UUID
  style: object,              // Style parameters (optional)
  provider: string            // 'openai', 'stability', 'midjourney'
}
```

**Style Parameters:**
```javascript
{
  // OpenAI DALL-E
  size: '1024x1024',          // '256x256', '512x512', '1024x1024', etc.
  quality: 'hd',              // 'standard' or 'hd'
  model: 'dall-e-3',          // 'dall-e-2' or 'dall-e-3'

  // Stability AI
  width: 1024,
  height: 1024,
  steps: 30,
  cfgScale: 7.0,
  engine: 'stable-diffusion-xl-1024-v1-0'
}
```

**Returns:**
```javascript
{
  filename: string,
  relativePath: string,
  absolutePath: string,
  fileSize: number,
  mimeType: string,
  metadata: {
    provider: string,
    originalPrompt: string,
    enhancedPrompt: string,
    style: object,
    projectName: string
  }
}
```

**Features:**
- AI prompt enhancement via Claude
- Multiple provider support
- Customizable styles
- Professional output
- Metadata tracking

#### Helper Function: `generateFromToolOutput(options)`

Analyzes tool output and creates appropriate image prompt automatically.

**Parameters:**
```javascript
{
  toolOutput: string,         // The text to visualize
  projectName: string,
  projectId: number,
  userId: string,
  inputs: object
}
```

---

### 3. pe2FileStorageService.js

**Location:** `/opt/prompt-machine/api/src/services/pe2FileStorageService.js`

#### Main Function: `saveToUserFiles(options)`

**Parameters:**
```javascript
{
  userId: string,             // User UUID
  projectId: number,          // PE2 Project ID
  projectName: string,        // Tool name
  fileType: string,           // 'pdf', 'image', etc.
  fileData: Buffer|string,    // File data or path
  filename: string,           // Desired filename
  metadata: object,           // Additional metadata
  inputs: object              // User inputs
}
```

**Returns:**
```javascript
{
  id: string,                 // File UUID
  filename: string,
  filePath: string,
  absolutePath: string,
  fileSize: number,
  fileType: string,
  mimeType: string,
  shareToken: string,         // If public
  shareUrl: string,
  downloadUrl: string,
  createdAt: timestamp,
  metadata: object
}
```

**Features:**
- Storage quota enforcement
- Automatic metadata tracking
- Share token generation
- File organization by user
- Download tracking

#### Other Functions:

**`getUserStorageSummary(userId)`**
```javascript
{
  quotaBytes: number,
  usedBytes: number,
  availableBytes: number,
  usedPercent: number,
  totalFiles: number,
  pdfFiles: number,
  imageFiles: number,
  pe2Files: number
}
```

**`getUserPE2Files(userId, filters)`**

Filters:
- `fileType`: 'pdf' or 'image'
- `projectId`: Filter by specific project
- `limit`: Results per page (default 50)
- `offset`: Pagination offset

**`deleteUserFile(userId, fileId)`**

Removes file from database and filesystem.

---

## API Endpoints

### POST /api/pe2-runtime/generate-pdf

Generate PDF from PE2 tool result.

**Request:**
```json
{
  "project_id": 123,
  "project_name": "Story Generator",
  "inputs": {
    "character": "Alice",
    "genre": "Fantasy"
  },
  "output": "Once upon a time...",
  "stats": {
    "execution_time_ms": 2500,
    "tokens_used": 1234,
    "cost_incurred": 0.0234
  },
  "generated_image_path": "/path/to/image.png",
  "save_to_files": true
}
```

**Response:**
```json
{
  "success": true,
  "pdf": {
    "filename": "pe2-output-123-1234567890-abc123.pdf",
    "fileSize": 245760,
    "downloadUrl": "/api/pe2-runtime/download-temp/pe2-output-123-1234567890-abc123.pdf",
    "savedToFiles": true,
    "savedFileId": "uuid-here",
    "shareUrl": "/api/pe2-runtime/download/share-token-here"
  }
}
```

---

### POST /api/pe2-runtime/generate-image

Generate AI image for PE2 tool. **Requires authentication.**

**Request:**
```json
{
  "project_id": 123,
  "project_name": "Story Generator",
  "prompt": "A magical fantasy castle in the clouds",
  "tool_output": "Alternative: provide output instead of prompt",
  "style": {
    "size": "1024x1024",
    "quality": "hd",
    "artisticStyle": "digital art"
  },
  "provider": "openai",
  "save_to_files": true
}
```

**Response:**
```json
{
  "success": true,
  "image": {
    "filename": "pe2-image-123-1234567890-xyz789.png",
    "fileSize": 524288,
    "imageUrl": "/api/pe2-runtime/download-temp/pe2-image-123-1234567890-xyz789.png",
    "savedToFiles": true,
    "savedFileId": "uuid-here",
    "shareUrl": "/api/pe2-runtime/download/share-token-here",
    "metadata": {
      "provider": "openai",
      "model": "dall-e-3",
      "revisedPrompt": "Enhanced prompt used..."
    }
  }
}
```

---

### POST /api/pe2-runtime/save-result

Save existing file to user's files. **Requires authentication.**

**Request:**
```json
{
  "project_id": 123,
  "project_name": "Story Generator",
  "file_type": "pdf",
  "file_path": "/path/to/existing/file.pdf",
  "inputs": {...},
  "metadata": {...}
}
```

---

### GET /api/pe2-runtime/download/:fileId

Download a file by ID (auth required) or share token (public).

**URL Parameters:**
- `fileId`: UUID (authenticated) or share token (public)

**Response:** File stream with appropriate headers

---

### GET /api/pe2-runtime/download-temp/:filename

Download temporary file (for anonymous users).

**URL Parameters:**
- `filename`: The temporary filename

**Response:** File stream

---

### GET /api/pe2-runtime/user-files

Get user's PE2-generated files. **Requires authentication.**

**Query Parameters:**
- `file_type`: Filter by type (pdf, image)
- `project_id`: Filter by project
- `limit`: Results per page (default 50)
- `offset`: Pagination offset

**Response:**
```json
{
  "success": true,
  "files": [
    {
      "id": "uuid",
      "fileType": "pdf",
      "filename": "story-generator-output.pdf",
      "fileSize": 245760,
      "mimeType": "application/pdf",
      "metadata": {...},
      "createdAt": "2025-11-01T12:00:00Z",
      "downloadCount": 3,
      "isPublic": false,
      "shareToken": "abc123...",
      "downloadUrl": "/api/pe2-runtime/download/uuid",
      "shareUrl": "/api/pe2-runtime/download/abc123..."
    }
  ],
  "storage": {
    "quotaBytes": 10485760,
    "usedBytes": 524288,
    "availableBytes": 9961472,
    "usedPercent": 5.0,
    "totalFiles": 3,
    "pdfFiles": 2,
    "imageFiles": 1,
    "pe2Files": 3
  },
  "total": 3
}
```

---

### DELETE /api/pe2-runtime/user-files/:fileId

Delete a user's file. **Requires authentication.**

**URL Parameters:**
- `fileId`: UUID of file to delete

**Response:**
```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

---

## User Interface

### Deployed Tool Buttons

```html
<!-- Download PDF -->
<button onclick="exportToPDF()">
  <i class="fas fa-file-pdf"></i> Download PDF
</button>

<!-- Save PDF (authenticated only) -->
<button onclick="savePDFToFiles()">
  <i class="fas fa-save"></i> Save PDF to Files
</button>

<!-- Generate Image (authenticated only) -->
<button onclick="generateImage()">
  <i class="fas fa-magic"></i> Generate Image
</button>

<!-- Download Image -->
<button onclick="downloadImage()">
  <i class="fas fa-download"></i> Download Image
</button>

<!-- Save Image (authenticated only) -->
<button onclick="saveImageToFiles()">
  <i class="fas fa-save"></i> Save to My Files
</button>
```

### Authentication Detection

The tool automatically:
1. Checks auth status on page load
2. Shows/hides "Save" buttons accordingly
3. Displays auth notice for anonymous users
4. Redirects to login when needed

### Notifications

Professional toast notifications for:
- ✅ Success (green)
- ❌ Error (red)
- ℹ️ Info (blue)

---

## Database Schema

### Table: generated_files

```sql
CREATE TABLE generated_files (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
    file_type VARCHAR(50) NOT NULL,
    file_path TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    original_filename TEXT,
    mime_type VARCHAR(100),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    download_count INTEGER DEFAULT 0,
    is_public BOOLEAN DEFAULT FALSE,
    share_token VARCHAR(32) UNIQUE
);
```

### PE2 Metadata Structure

```json
{
  "source": "pe2",
  "pe2_project_id": 123,
  "pe2_project_name": "Story Generator",
  "pe2_inputs": {
    "character": "Alice",
    "genre": "Fantasy"
  },
  "hasImage": true,
  "generatedAt": "2025-11-01T12:00:00Z"
}
```

### Storage Quota Columns

Added to `users` table:
```sql
ALTER TABLE users ADD COLUMN storage_quota_bytes BIGINT DEFAULT 10485760;
ALTER TABLE users ADD COLUMN storage_used_bytes BIGINT DEFAULT 0;
```

### Views

**user_pe2_storage_summary:**
```sql
CREATE OR REPLACE VIEW user_pe2_storage_summary AS
SELECT
    u.id AS user_id,
    u.email,
    u.storage_quota_bytes,
    COALESCE(u.storage_used_bytes, 0) AS storage_used_bytes,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2') AS pe2_total_files,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2' AND gf.file_type = 'pdf') AS pe2_pdf_files,
    COUNT(gf.id) FILTER (WHERE gf.metadata->>'source' = 'pe2' AND gf.file_type = 'image') AS pe2_image_files
FROM users u
LEFT JOIN generated_files gf ON gf.user_id = u.id
GROUP BY u.id;
```

---

## Usage Examples

### Example 1: Anonymous User Downloads PDF

```javascript
// User generates result
const result = "AI-generated story...";

// User clicks "Download PDF"
const response = await fetch(`${apiUrl}/api/pe2-runtime/generate-pdf`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    project_id: 123,
    project_name: "Story Generator",
    inputs: { character: "Alice" },
    output: result,
    save_to_files: false  // Anonymous, don't save
  })
});

const data = await response.json();
// PDF is downloaded automatically
```

### Example 2: Authenticated User Saves PDF

```javascript
// Same as above, but with save_to_files: true
const response = await fetch(`${apiUrl}/api/pe2-runtime/generate-pdf`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  credentials: 'include',  // Include session cookie
  body: JSON.stringify({
    project_id: 123,
    project_name: "Story Generator",
    inputs: { character: "Alice" },
    output: result,
    save_to_files: true  // Save to user's files
  })
});

// PDF is saved and user receives file ID and share URL
```

### Example 3: Generate and Save Image

```javascript
// User clicks "Generate Image"
const response = await fetch(`${apiUrl}/api/pe2-runtime/generate-image`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  credentials: 'include',
  body: JSON.stringify({
    project_id: 123,
    project_name: "Story Generator",
    tool_output: "Once upon a time in a magical kingdom...",
    style: {
      quality: 'hd',
      size: '1024x1024'
    },
    provider: 'openai',
    save_to_files: true
  })
});

const data = await response.json();
// Image is generated, displayed, and saved to user's files
```

### Example 4: View User's Files

```javascript
// Get all PE2 PDFs
const response = await fetch(
  `${apiUrl}/api/pe2-runtime/user-files?file_type=pdf&limit=20`,
  { credentials: 'include' }
);

const data = await response.json();
console.log(`You have ${data.files.length} PDFs`);
console.log(`Storage used: ${data.storage.usedPercent}%`);
```

---

## Configuration

### Environment Variables

```bash
# File Storage
FILE_STORAGE_DIR=/opt/prompt-machine/user-files

# Image Generation Providers
OPENAI_API_KEY=sk-...
STABILITY_API_KEY=sk-...
IMAGE_GENERATION_PROVIDER=openai  # default provider

# Storage Quotas (optional overrides)
DEFAULT_STORAGE_QUOTA_BYTES=10485760  # 10MB
MAX_FILE_SIZE_BYTES=5242880           # 5MB
```

### PE2 Project Configuration

Enable features in PE2 builder:

```javascript
{
  enable_pdf_export: true,
  enable_image_generation: true
}
```

These are stored in the `pe2_projects` table and control UI display.

---

## Testing

### Manual Testing Checklist

#### PDF Export
- [ ] Anonymous user can download PDF
- [ ] PDF includes all inputs
- [ ] PDF includes output text
- [ ] PDF includes timestamp
- [ ] PDF has PE2 branding
- [ ] Authenticated user sees "Save to Files" button
- [ ] Saving PDF creates database record
- [ ] Saved PDF appears in user files list
- [ ] Download from user files works
- [ ] PDF with image includes image page

#### Image Generation
- [ ] Anonymous user is prompted to log in
- [ ] Authenticated user can generate image
- [ ] Image appears in UI
- [ ] Image download works
- [ ] Save to files creates database record
- [ ] Image appears in user files list
- [ ] OpenAI provider works (if configured)
- [ ] Stability AI provider works (if configured)
- [ ] Prompt enhancement works

#### Storage Management
- [ ] Storage quota is enforced
- [ ] File deletion frees up quota
- [ ] Storage summary is accurate
- [ ] User can view all files
- [ ] Filtering by type works
- [ ] Filtering by project works
- [ ] Pagination works

#### Sharing
- [ ] Share token is generated
- [ ] Public files download without auth
- [ ] Private files require auth
- [ ] Share URL is correct

### Automated Testing

```javascript
// Test PDF generation
describe('PE2 PDF Service', () => {
  it('should generate PDF for anonymous user', async () => {
    const result = await pe2PdfService.generateToolOutputPDF({
      projectName: 'Test Tool',
      inputs: { test: 'value' },
      output: 'Test output',
      userId: 'anon-uuid',
      projectId: 1,
      saveToFiles: false
    });

    expect(result.filename).toMatch(/^pe2-output-1-/);
    expect(result.fileSize).toBeGreaterThan(0);
  });
});

// Test image generation
describe('PE2 Image Service', () => {
  it('should generate image with OpenAI', async () => {
    const result = await pe2ImageService.generateImage({
      prompt: 'A test image',
      projectName: 'Test Tool',
      projectId: 1,
      userId: 'user-uuid',
      provider: 'openai'
    });

    expect(result.filename).toMatch(/^pe2-image-1-/);
    expect(result.metadata.provider).toBe('openai');
  });
});
```

---

## Deployment

### Step 1: Run Database Migration

```bash
psql -U pm_user -d prompt_machine -f /opt/prompt-machine/database/migration-pe2-export-files.sql
```

Verify:
```sql
SELECT * FROM generated_files LIMIT 1;
SELECT * FROM user_pe2_storage_summary LIMIT 1;
```

### Step 2: Install Dependencies

```bash
cd /opt/prompt-machine/api
npm install pdfkit  # For PDF generation
npm install glob    # For temp file lookup
```

### Step 3: Configure Environment

Add to `.env`:
```bash
OPENAI_API_KEY=your-key-here
STABILITY_API_KEY=your-key-here
IMAGE_GENERATION_PROVIDER=openai
FILE_STORAGE_DIR=/opt/prompt-machine/user-files
```

### Step 4: Restart API Server

```bash
pm2 restart prompt-machine-api
```

### Step 5: Test Endpoints

```bash
# Test PDF generation
curl -X POST http://localhost:5000/api/pe2-runtime/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{
    "project_id": 1,
    "project_name": "Test",
    "output": "Test output",
    "save_to_files": false
  }'

# Test user files (with auth)
curl http://localhost:5000/api/pe2-runtime/user-files \
  -H "Cookie: session_id=your-session"
```

### Step 6: Deploy Updated Frontend

PE2 deployment service updates are automatic - just redeploy affected tools:

```javascript
// Re-deploy a PE2 tool
await deployPE2Tool(deploymentId, pe2Project, subdomain);
```

---

## Troubleshooting

### Common Issues

**PDF Generation Fails**
- Check file permissions on `/opt/prompt-machine/user-files`
- Ensure pdfkit is installed
- Verify userId is valid UUID

**Image Generation Fails**
- Verify API key is set: `echo $OPENAI_API_KEY`
- Check API quota/billing
- Review error logs for provider-specific messages

**Storage Quota Exceeded**
- Check user quota: `SELECT storage_quota_bytes, storage_used_bytes FROM users WHERE id = 'uuid'`
- Delete old files or increase quota
- Run cleanup: `SELECT cleanup_expired_files()`

**Files Not Saving**
- Verify user is authenticated
- Check database trigger is working: `\df update_user_storage_usage`
- Ensure `generated_files` table exists

---

## Future Enhancements

### Planned Features
- [ ] Midjourney integration
- [ ] Video generation support
- [ ] Batch export (multiple results)
- [ ] Custom PDF templates
- [ ] Image style presets
- [ ] Team file sharing
- [ ] Advanced analytics dashboard

### API Improvements
- [ ] Webhook notifications for file ready
- [ ] Async processing for large files
- [ ] CDN integration for file delivery
- [ ] Compression options for PDFs

---

## Support & Feedback

For issues or questions:
- Check logs: `/opt/prompt-machine/logs/`
- Review database: `SELECT * FROM generated_files ORDER BY created_at DESC LIMIT 10`
- Contact: Prompt Machine Development Team

---

**Last Updated:** 2025-11-01
**Version:** 1.0.0
**Status:** Production Ready
