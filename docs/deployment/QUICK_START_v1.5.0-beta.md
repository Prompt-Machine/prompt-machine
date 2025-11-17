# Prompt Machine v1.5.0-beta - Quick Start Guide

## For Database Administrator - 5 Minute Deployment

### Step 1: Backup (1 minute)
```bash
cd /opt/prompt-machine
source .env
pg_dump -h $DB_HOST -U postgres -d $DB_NAME > backups/pre-v1.5.0-$(date +%Y%m%d).sql
```

### Step 2: Run Migration (2 minutes)
```bash
psql -h mtlsql.llnet-inc.ca -U postgres -d promptmachine_db061619 \
  -f database/ADMIN_RUN_v1.5.0-beta.sql
```

**Expected**: "Migration v1.5.0-beta completed!"

### Step 3: Create Directories (1 minute)
```bash
mkdir -p /opt/prompt-machine/user-files/{uploads,downloads,generated,temp}
chmod 700 /opt/prompt-machine/user-files
```

### Step 4: Restart App (1 minute)
```bash
pm2 restart prompt-machine-api
pm2 logs --lines 20
```

**Expected**: "File storage initialized successfully"

### Step 5: Verify (30 seconds)
```bash
curl http://localhost:3001/health
# Should return: {"status":"healthy"}
```

---

## What Was Implemented

### Backend
- **File Upload System** - Drag & drop, validation, security
- **PDF Generation** - 4 templates (simple, detailed, branded, report)
- **Image Generation** - Text-to-image, charts (bar, line, pie)
- **GIF Animation** - Frame-by-frame animated GIFs
- **File Manager API** - Upload, download, delete, bulk operations
- **Storage Quotas** - Free (100MB), Basic (500MB), Pro (5GB), Enterprise (unlimited)

### Frontend
- **File Manager Dashboard** - `/dashboard/my-files.html`
- Grid & list views, filters, sorting, bulk operations
- Drag-and-drop upload, real-time quota tracking
- Mobile-responsive design

### Database
- **3 New Tables**: user_files, media_generation_logs, file_share_links
- **User Columns**: storage_quota_mb, storage_used_mb, max_file_size_mb
- **Project Columns**: accepts_file_upload, output_formats, pdf_template
- **9 New Permissions**: upload:files, download:files, generate:pdf, etc.

### Security
- UUID file paths (no enumeration)
- Magic number validation (not just extensions)
- Storage quota enforcement
- RBAC permission checks
- Virus scanning ready (ClamAV placeholder)

---

## File Locations

**All files in**: `/opt/prompt-machine/`

**Backend**:
- Services: `api/src/services/fileStorage.js`, `pdfGenerator.js`, `mediaGenerator.js`
- Routes: `api/src/routes/files.js`, `media.js`
- Middleware: `api/src/middleware/fileUploadV2.js`

**Frontend**:
- File Manager: `frontend/dashboard/my-files.html`

**Database**:
- Migration: `database/ADMIN_RUN_v1.5.0-beta.sql`
- Schema: `database/migration-v1.5.0-beta-simple.sql`

**Documentation**:
- Install Guide: `INSTALL_v1.5.0-beta.md`
- Release Notes: `RELEASE_NOTES_v1.5.0-beta.md`
- Summary: `IMPLEMENTATION_SUMMARY_v1.5.0-beta.md`

---

## API Quick Reference

### File Operations
```bash
GET    /api/files/stats          # Storage statistics
GET    /api/files                # List files
POST   /api/files/upload         # Upload files
GET    /api/files/:id/download   # Download file
DELETE /api/files/:id            # Delete file
```

### Media Generation
```bash
POST /api/media/pdf              # Generate PDF
POST /api/media/image/text       # Text to image
POST /api/media/image/chart      # Chart image
POST /api/media/gif              # Animated GIF
GET  /api/media/templates        # PDF templates
```

---

## Testing Checklist

After deployment:
- [ ] Navigate to: `https://your-domain.com/dashboard/my-files.html`
- [ ] Upload a test image (drag & drop)
- [ ] View file in list
- [ ] Download file
- [ ] Delete file
- [ ] Check storage quota displays correctly

---

## Troubleshooting

**Migration fails with "permission denied"**:
- Must run as `postgres` superuser, not application user

**File uploads fail**:
- Check: `ls -ld /opt/prompt-machine/user-files`
- Should be: `drwx------ promptmachine promptmachine`

**App won't start**:
- Check logs: `pm2 logs prompt-machine-api`
- Verify migration: `psql -d promptmachine_db061619 -c "SELECT COUNT(*) FROM user_files;"`

**"Cannot find module 'sharp'"**:
- Run: `npm rebuild sharp && npm rebuild canvas`

---

## Rollback (If Needed)

```bash
# 1. Stop app
pm2 stop prompt-machine-api

# 2. Restore database
psql -h mtlsql.llnet-inc.ca -U postgres -d promptmachine_db061619 \
  < backups/pre-v1.5.0-YYYYMMDD.sql

# 3. Restart
pm2 restart prompt-machine-api
```

---

## Key Features

✅ **File Upload** - Multiple types, drag-and-drop
✅ **PDF Generation** - 4 professional templates
✅ **Image Creation** - Text + charts
✅ **GIF Animation** - Frame-by-frame
✅ **File Manager** - Complete dashboard UI
✅ **Storage Quotas** - Per-tier limits
✅ **RBAC** - 9 new permissions
✅ **Security** - UUID paths, validation, quotas
✅ **Bulk Operations** - ZIP download, multi-delete

---

## Support

**Full Documentation**:
- Installation: `INSTALL_v1.5.0-beta.md` (detailed)
- Features: `RELEASE_NOTES_v1.5.0-beta.md`
- Overview: `IMPLEMENTATION_SUMMARY_v1.5.0-beta.md`

**Need Help?**
- Check PM2 logs: `pm2 logs`
- Review installation guide
- Verify migration completed

---

## Status: ✅ READY FOR DEPLOYMENT

**Total Implementation**: 5,500+ lines of production code
**Dependencies**: Installed ✅
**Database**: Migration ready ✅
**Frontend**: File manager complete ✅
**Documentation**: Comprehensive ✅

**Next Action**: Database admin runs migration script

---

*Quick Start Guide - Prompt Machine v1.5.0-beta*
*Implementation Date: October 23, 2025*
