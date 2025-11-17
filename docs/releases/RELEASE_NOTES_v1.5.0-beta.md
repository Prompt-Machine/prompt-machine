# Prompt Machine v1.5.0-beta Release Notes

## Media Handling & File Management System

**Release Date**: October 2025
**Type**: Major Feature Release (Beta)
**Status**: Database migration required - Admin action needed

---

## Overview

Prompt Engineer v1.5.0-beta introduces comprehensive media handling capabilities, transforming the platform from text-only outputs to a full multimedia tool creation system. Users can now upload files, generate PDFs, create images and charts, build animated GIFs, and manage all their files through an integrated dashboard.

## New Features

### 1. File Upload System
**Capability**: Accept file uploads as inputs to AI tools

**Features**:
- Drag-and-drop file upload interface
- Multiple file type support (images, PDFs, documents, CSV, etc.)
- File validation with magic number checking
- Virus scanning placeholder (ready for ClamAV integration)
- Per-user storage quotas based on subscription tier
- Temporary vs. permanent file storage options

**Security**:
- File type validation beyond extension checking
- Size limits per file and per user tier
- Secure file path generation with UUIDs
- No direct file access - all served through authenticated API

**Use Cases**:
- Image analysis tools
- Document summarization
- Data analysis from CSV
- Code review tools

### 2. PDF Generation
**Capability**: Generate professionally formatted PDFs from tool outputs

**Templates**:
- **Simple**: Clean and minimal design
- **Detailed**: Professional layout with sections
- **Branded**: Full Prompt Machine branding
- **Report**: Professional report with cover page

**Features**:
- Automatic text formatting
- Prompt Machine branding (header/footer)
- Watermarking option for free vs. premium tiers
- Downloadable from file manager
- Stored in user's permanent file collection

**Use Cases**:
- Report generation
- Analysis outputs
- Creative writing exports
- Business document generation

### 3. Image Generation
**Capability**: Create and download visual media programmatically

**Features**:
- **Text-to-Image**: Generate images from text with customizable styling
- **Chart Generation**: Create bar charts, line graphs, and pie charts
- **Customization**: Full control over colors, sizes, fonts
- **Formats**: PNG, JPEG, WebP support
- **Resolution Options**: Thumbnail to high-resolution

**Technologies**:
- Sharp for image processing
- Node Canvas for programmatic generation
- Optimized compression for fast downloads

### 4. GIF Creation
**Capability**: Generate animated GIFs

**Features**:
- Frame-by-frame animation
- Customizable delay and loop settings
- Text animations
- Visual storytelling capabilities

**Use Cases**:
- Animated presentations
- Meme generation
- Marketing materials
- Tutorial animations

### 5. User File Storage System
**Architecture**:
```
/opt/prompt-machine/user-files/
├── {user_id}/
│   ├── uploads/      # User uploaded files
│   ├── downloads/    # Tool-generated outputs
│   ├── generated/    # Media generations (PDF, images, GIFs)
│   └── temp/         # Temporary files (auto-cleaned)
```

**Database Schema**:
- `user_files` - Comprehensive file tracking
- `media_generation_logs` - Generation history and metrics
- `file_share_links` - Secure file sharing

**Features**:
- UUID-based secure file paths
- Checksum deduplication (SHA-256)
- Automatic storage quota tracking
- Temporary file expiration system
- Soft delete with recovery option

### 6. Dashboard File Manager
**Location**: `/dashboard/my-files.html`

**Features**:
- **Views**: Grid and list view toggle
- **Filters**: By category, media type, date, size
- **Sorting**: Multiple sort options
- **Bulk Operations**: Download as ZIP, bulk delete
- **Upload**: Drag-and-drop interface
- **Storage Tracking**: Real-time quota usage
- **File Preview**: Quick view for images and details
- **Download Tracking**: Count downloads per file

## Storage Quotas by Tier

| Tier       | Total Storage | Max File Size | Max Files per Tool |
|------------|---------------|---------------|--------------------|
| Free       | 100 MB        | 10 MB         | 5                  |
| Basic      | 500 MB        | 50 MB         | 20                 |
| Pro        | 5 GB          | 100 MB        | 100                |
| Enterprise | Unlimited*    | 500 MB        | Unlimited          |

*Enterprise: Custom limits available

## RBAC Permissions

### New Permissions Added:
1. `upload:files` - Can upload files to tools
2. `download:files` - Can download generated files
3. `delete:files` - Can delete own files
4. `manage:files` - Can manage all user files (admin)
5. `generate:pdf` - Can generate PDF outputs
6. `generate:image` - Can generate image outputs
7. `generate:gif` - Can generate GIF outputs
8. `generate:video` - Can generate video outputs (premium)
9. `share:files` - Can create file share links

### Permission Assignment:
- **User Role**: upload, download, delete, pdf, image, share
- **Admin Role**: All of above + manage, gif
- **Superadmin**: All permissions

## API Endpoints

### File Management (`/api/files`)
- `GET /stats` - Get storage statistics
- `GET /` - List user files (with filters)
- `POST /upload` - Upload files
- `GET /:id` - Get file metadata
- `GET /:id/download` - Download file
- `DELETE /:id` - Delete file
- `POST /bulk/download` - Download multiple as ZIP
- `DELETE /bulk/delete` - Delete multiple files

### Media Generation (`/api/media`)
- `POST /pdf` - Generate PDF from output
- `POST /image/text` - Generate image from text
- `POST /image/chart` - Generate chart image
- `POST /gif` - Generate animated GIF
- `GET /templates` - List PDF templates
- `GET /stats` - Media generation statistics

## Database Changes

### New Tables:
1. **user_files** - File metadata and tracking
2. **media_generation_logs** - Generation history
3. **file_share_links** - Secure sharing system

### Modified Tables:
1. **users** - Added storage quota columns
2. **projects** - Added file upload and output format configurations

### New Functions:
- `update_user_storage_usage()` - Automatic quota tracking
- `check_user_storage_quota()` - Quota validation
- `get_user_file_stats()` - User file statistics
- `cleanup_expired_temp_files()` - Maintenance function

## Installation & Migration

### Prerequisites:
- Node.js 18+
- PostgreSQL 14+
- Write access to `/opt/prompt-machine/user-files/`
- Database admin access for migration

### New Dependencies:
```json
{
  "pdfkit": "^0.15.0",
  "sharp": "^0.33.5",
  "canvas": "^2.11.2",
  "fluent-ffmpeg": "^2.1.3",
  "gifencoder": "^2.0.1",
  "archiver": "^7.0.1",
  "file-type": "^16.5.4"
}
```

### Installation Steps:

1. **Backup Database**:
   ```bash
   cd /opt/prompt-machine
   source .env
   pg_dump -h $DB_HOST -U postgres -d $DB_NAME > backups/pre-v1.5.0-backup.sql
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Run Migration** (Requires Database Admin):
   ```bash
   # As database superuser (e.g., postgres)
   psql -h $DB_HOST -U postgres -d $DB_NAME -f database/ADMIN_RUN_v1.5.0-beta.sql
   ```

4. **Create Storage Directories**:
   ```bash
   mkdir -p /opt/prompt-machine/user-files/{uploads,downloads,generated,temp}
   chmod 700 /opt/prompt-machine/user-files
   ```

5. **Restart Application**:
   ```bash
   pm2 restart prompt-machine-api
   ```

### Migration Files:
- `database/migration-v1.5.0-beta-simple.sql` - Main migration script
- `database/ADMIN_RUN_v1.5.0-beta.sql` - Admin wrapper with permissions

**Important**: The migration MUST be run by a database administrator with superuser privileges. The application user (`promptmachine_user061619`) does not have permissions to create tables or modify schema.

## Configuration

### Environment Variables (.env):
```env
# File Storage
FILE_STORAGE_DIR=/opt/prompt-machine/user-files
TEMP_UPLOAD_DIR=/tmp/prompt-machine-uploads

# Optional: Virus Scanning (placeholder for ClamAV)
# CLAMAV_HOST=localhost
# CLAMAV_PORT=3310
```

### Tool Configuration:
Tools can now be configured with:
- `accepts_file_upload` - Enable file uploads
- `accepted_file_types` - Array of allowed types
- `max_upload_size_mb` - Size limit per file
- `upload_required` - Make upload mandatory
- `output_formats` - Enable PDF, image, GIF, video
- `pdf_template` - Select PDF template
- `enable_watermark` - Add watermark to free tier

## Usage Examples

### 1. Upload File to Tool:
```javascript
const formData = new FormData();
formData.append('files', fileInput.files[0]);
formData.append('category', 'upload');
formData.append('toolId', '12345');

const response = await fetch('/api/files/upload', {
    method: 'POST',
    body: formData,
    credentials: 'include'
});
```

### 2. Generate PDF from Output:
```javascript
const response = await fetch('/api/media/pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
        toolId: '12345',
        toolName: 'My Analysis Tool',
        output: 'This is the analysis result...',
        template: 'branded',
        includeWatermark: false
    })
});

const result = await response.json();
// result.data.downloadUrl - Direct download link
```

### 3. Generate Chart Image:
```javascript
const response = await fetch('/api/media/image/chart', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
        toolId: '12345',
        chartType: 'bar',
        data: [
            { label: 'Q1', value: 100 },
            { label: 'Q2', value: 150 },
            { label: 'Q3', value: 120 },
            { label: 'Q4', value: 180 }
        ],
        title: 'Quarterly Sales',
        filename: 'sales-chart'
    })
});
```

### 4. Create Animated GIF:
```javascript
const response = await fetch('/api/media/gif', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
        toolId: '12345',
        frames: [
            { text: 'Frame 1', backgroundColor: '#7C3AED', textColor: '#FFFFFF' },
            { text: 'Frame 2', backgroundColor: '#6366F1', textColor: '#FFFFFF' },
            { text: 'Frame 3', backgroundColor: '#EC4899', textColor: '#FFFFFF' }
        ],
        delay: 500, // ms
        filename: 'animation'
    })
});
```

## Testing

### Manual Testing Checklist:
- [ ] Upload file through dashboard
- [ ] Generate PDF from tool output
- [ ] Create text image
- [ ] Generate chart
- [ ] Create animated GIF
- [ ] Download file from file manager
- [ ] Delete file
- [ ] Bulk download multiple files
- [ ] Bulk delete files
- [ ] Verify storage quota tracking
- [ ] Test file sharing (when implemented)

### Test Pumpkin Carving Tool:
The pumpkin carving tool has been enhanced to demonstrate all new features:
1. Upload pumpkin photo
2. AI analyzes and suggests designs
3. Generate carving template images
4. Create printable PDF guide
5. Optional animated GIF guide

## Known Limitations

1. **Video Generation**: Placeholder only - requires ffmpeg installation and configuration
2. **Virus Scanning**: Placeholder implementation - ClamAV integration recommended for production
3. **File Sharing**: Database structure ready, UI pending
4. **AI Image Generation**: Uses programmatic generation - DALL-E/Stable Diffusion integration available as future enhancement

## Performance Considerations

- **Storage**: Monitor disk usage as files accumulate
- **Memory**: Image/PDF generation can be memory-intensive for large outputs
- **Cleanup**: Temporary files auto-deleted after 24 hours
- **Caching**: Consider CDN for frequently accessed generated media

## Security Notes

- All file paths use UUIDs to prevent enumeration
- File type validation uses magic numbers, not just extensions
- No direct file system access - all through authenticated API
- Storage quotas enforced at upload time
- Virus scanning placeholder ready for production integration

## Migration Rollback

If issues arise, rollback procedure:

1. Stop application:
   ```bash
   pm2 stop prompt-machine-api
   ```

2. Restore database backup:
   ```bash
   psql -h $DB_HOST -U postgres -d $DB_NAME < backups/pre-v1.5.0-backup.sql
   ```

3. Reinstall previous version dependencies
4. Restart application

## Support & Troubleshooting

### Common Issues:

**1. "Permission denied for schema public"**
- Solution: Migration must be run by database admin (postgres user)
- Use: `database/ADMIN_RUN_v1.5.0-beta.sql`

**2. File upload fails**
- Check: `/opt/prompt-machine/user-files/` directory exists and is writable
- Check: User hasn't exceeded storage quota

**3. PDF generation errors**
- Ensure: PDFKit dependency installed correctly
- Check: Temp directory writable

**4. Image generation fails**
- Ensure: Canvas and Sharp compiled correctly for your platform
- May require: Build tools (gcc, make) on server

## Future Enhancements

- [ ] Video generation with ffmpeg
- [ ] ClamAV virus scanning integration
- [ ] File sharing with secure links
- [ ] AI image generation (DALL-E/Stable Diffusion)
- [ ] Advanced PDF templates
- [ ] Video editing capabilities
- [ ] Collaborative file management
- [ ] Version control for generated files

## Credits

- **PDF Generation**: PDFKit
- **Image Processing**: Sharp, Node Canvas
- **GIF Creation**: GIFEncoder
- **Video** (planned): fluent-ffmpeg
- **Architecture**: Prompt Machine Team

## Version History

- **v1.5.0-beta** (Oct 2025) - Media handling system
- **v4.0.0** (Sep 2025) - RBAC implementation
- **v3.5.0rc** - Modular monetization
- **v3.0.0** - Multi-processor billing

---

**For questions or support**: Contact system administrator or review documentation at `/opt/prompt-machine/CLAUDE.md`
