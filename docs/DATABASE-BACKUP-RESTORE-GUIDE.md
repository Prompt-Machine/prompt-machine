# Database Backup & Restore Guide

**Version:** 4.0.0
**Date:** 2025-11-17
**Superadmin Only Feature**

---

## Overview

The Prompt Machine platform includes a comprehensive database backup and restore system accessible through the Super Admin Settings interface. This system provides:

- **One-click backups** - Create timestamped PostgreSQL dumps
- **Secure restores** - Multi-stage confirmation to prevent accidents
- **Backup management** - List, download, and delete backups
- **Database monitoring** - View connection info, size, and statistics

---

## Access Requirements

**Required Role:** `superadmin`

**URL:** `https://prompt-machine.com/admin/system-settings.html`

**Navigation:**
1. Log in as superadmin
2. Navigate to Admin → System Settings
3. Scroll to "Database Operations" section

---

## Features

### 1. Create Backup

**Button:** "Create Backup" (green button)

**What it does:**
- Creates a PostgreSQL dump using `pg_dump`
- Filename format: `backup_[database]_[timestamp].sql`
- Example: `backup_promptmachine_db061619_2025-11-17T12-30-45-123Z.sql`
- Stored in `/opt/prompt-machine/backups/` directory

**Response:**
- Success toast showing filename and size
- Backup immediately appears in the list below

**Backend Endpoint:** `POST /api/admin/system/backup-database`

**Example:**
```bash
# Creates backup with timestamp
POST /api/admin/system/backup-database
Authorization: Bearer <token>

# Response:
{
  "success": true,
  "message": "Database backup created successfully",
  "backup": {
    "filename": "backup_promptmachine_db061619_2025-11-17T12-30-45-123Z.sql",
    "path": "/opt/prompt-machine/backups/backup_...",
    "size": "2.45 MB",
    "size_bytes": 2567890,
    "duration_ms": 1234,
    "created_at": "2025-11-17T12:30:45.123Z"
  }
}
```

---

### 2. View Database Info

**Button:** "View Info" (blue button)

**What it displays:**
- **Connection:** Host, port, database name, user, SSL status
- **Statistics:** Database size, table count, active connections
- **Version:** PostgreSQL version
- **Largest Tables:** Top 5 tables by size

**Backend Endpoint:** `GET /api/admin/system/database-info`

**Example Response:**
```json
{
  "success": true,
  "database": {
    "connection": {
      "host": "mtlsql.llnet-inc.ca",
      "port": 5432,
      "database": "promptmachine_db061619",
      "user": "promptmachine_user061619",
      "ssl": false
    },
    "status": "connected",
    "statistics": {
      "database_size": "156 MB",
      "table_count": 37,
      "active_connections": 5,
      "postgres_version": "PostgreSQL 14.2 on x86_64-pc-linux-gnu",
      "largest_tables": [
        {"tablename": "projects", "size": "45 MB"},
        {"tablename": "analytics_events", "size": "32 MB"},
        {"tablename": "ai_generation_logs", "size": "28 MB"}
      ]
    }
  }
}
```

---

### 3. List Backups

**Auto-loads on page init**

**What it shows:**
- All `.sql` backup files in `/opt/prompt-machine/backups/`
- Filename, size, creation date
- Action buttons: Restore, Download, Delete

**Backend Endpoint:** `GET /api/admin/system/list-backups`

**Example Response:**
```json
{
  "success": true,
  "backups": [
    {
      "filename": "backup_promptmachine_db061619_2025-11-17T12-30-45-123Z.sql",
      "size": "2.45 MB",
      "size_bytes": 2567890,
      "created_at": "2025-11-17T12:30:45.123Z",
      "modified_at": "2025-11-17T12:30:45.123Z"
    }
  ],
  "total": 1
}
```

---

### 4. Download Backup

**Button:** Blue download icon

**What it does:**
- Downloads the backup file to your computer
- Opens browser's save dialog
- Preserves original filename

**Backend Endpoint:** `GET /api/admin/system/download-backup/:filename`

**Security:**
- Path traversal prevention (rejects `..` or `/` in filename)
- Superadmin authentication required
- Only `.sql` files allowed

---

### 5. Restore Backup

**Button:** Green "Restore" button

**⚠️ CRITICAL OPERATION ⚠️**

**Confirmation Process:**
1. **First Dialog:** "Are you absolutely sure?" (OK/Cancel)
2. **Second Dialog:** Type exactly `YES_RESTORE_DATABASE` to confirm

**What it does:**
- Restores database from the selected backup file
- **OVERWRITES ALL CURRENT DATA**
- Uses `psql -f` to execute SQL file
- Logs critical operation with user info

**Backend Endpoint:** `POST /api/admin/system/restore-database/:filename`

**Request:**
```json
{
  "confirm_restore": "YES_RESTORE_DATABASE"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Database restored successfully",
  "restore": {
    "filename": "backup_promptmachine_db061619_2025-11-17T12-30-45-123Z.sql",
    "duration_ms": 3456,
    "restored_at": "2025-11-17T12:35:00.000Z",
    "warnings": 0
  }
}
```

**After Restore:**
- Page reload prompt appears
- All users should refresh their sessions
- Application state reflects restored data

---

### 6. Delete Backup

**Button:** Red trash icon

**Confirmation:** "Delete backup? This cannot be undone." (OK/Cancel)

**What it does:**
- Permanently deletes the backup file from server
- Cannot be recovered after deletion

**Backend Endpoint:** `DELETE /api/admin/system/delete-backup/:filename`

---

## Security Features

### Authentication & Authorization
- **All endpoints require:**
  - Valid JWT token in Authorization header
  - User role must be `superadmin`
  - CSRF token for POST/DELETE operations

### Input Validation
```javascript
// Filename validation prevents path traversal
if (filename.includes('..') || filename.includes('/') || !filename.endsWith('.sql')) {
    return 400 Bad Request;
}
```

### Audit Logging
```javascript
// Restore operations are logged as CRITICAL
logger.warn('CRITICAL: Database restore initiated', {
    filename: 'backup_...',
    user: req.user.id,
    email: req.user.email,
    timestamp: '2025-11-17T12:35:00.000Z'
});
```

---

## File Structure

```
/opt/prompt-machine/
├── backups/                           # Backup storage directory
│   ├── backup_db_2025-11-17T10-00-00-000Z.sql
│   ├── backup_db_2025-11-17T12-00-00-000Z.sql
│   └── backup_db_2025-11-17T14-00-00-000Z.sql
├── api/src/routes/
│   └── admin-system.js                # Backup/restore endpoints
└── frontend/admin/
    └── system-settings.html           # Backup/restore UI
```

---

## Best Practices

### Regular Backups
1. **Before major changes:** Always create a backup before deploying new code or running migrations
2. **Daily backups:** Schedule regular backups (consider cron job)
3. **Before restores:** Create a backup of current state before restoring old data
4. **Off-site storage:** Download important backups to external storage

### Backup Retention
- Keep at least 3 recent backups (hourly/daily/weekly)
- Archive monthly backups for compliance
- Delete old backups to save disk space

### Restore Safety
1. **Test in staging first** - Never restore untested backups in production
2. **Verify backup integrity** - Download and inspect before restoring
3. **Announce downtime** - Notify users before restore operations
4. **Monitor after restore** - Check logs and test critical features

---

## Troubleshooting

### "Backup failed" Error
**Possible causes:**
- Database connection lost
- Insufficient disk space
- Permission issues on `/opt/prompt-machine/backups/` directory

**Solution:**
```bash
# Check disk space
df -h /opt/prompt-machine/backups/

# Check directory permissions
ls -ld /opt/prompt-machine/backups/
# Should show: drwxr-xr-x root root

# Create directory if missing
mkdir -p /opt/prompt-machine/backups
chmod 755 /opt/prompt-machine/backups
```

### "Restore failed" Error
**Possible causes:**
- Corrupted backup file
- PostgreSQL version mismatch
- Schema incompatibility

**Solution:**
```bash
# Test backup file manually
cd /opt/prompt-machine
source .env
PGPASSWORD=$DB_PASSWORD psql -h $DB_HOST -U $DB_USER -d $DB_NAME -f backups/backup_file.sql

# Check for errors in output
```

### "Download failed" Error
**Possible causes:**
- File not found
- Permission issues
- Network timeout

**Solution:**
- Verify file exists in backup list
- Try downloading a different backup
- Check browser console for errors

---

## Manual Backup/Restore (SSH Access)

### Manual Backup
```bash
cd /opt/prompt-machine
source .env

# Create backup
PGPASSWORD=$DB_PASSWORD pg_dump \
  -h $DB_HOST \
  -p $DB_PORT \
  -U $DB_USER \
  -d $DB_NAME \
  -F plain \
  -f backups/manual_backup_$(date +%Y%m%d_%H%M%S).sql

echo "Backup created in backups/"
ls -lh backups/
```

### Manual Restore
```bash
cd /opt/prompt-machine
source .env

# ⚠️ WARNING: This will overwrite the database!

# Restore from backup
PGPASSWORD=$DB_PASSWORD psql \
  -h $DB_HOST \
  -p $DB_PORT \
  -U $DB_USER \
  -d $DB_NAME \
  -f backups/backup_file.sql

echo "Database restored from backup"
```

---

## API Reference

### POST /api/admin/system/backup-database
**Creates a new database backup**
- Auth: Required (superadmin)
- CSRF: Required
- Response: Backup details with filename and size

### GET /api/admin/system/list-backups
**Lists all available backups**
- Auth: Required (superadmin)
- Response: Array of backup objects

### GET /api/admin/system/download-backup/:filename
**Downloads a specific backup file**
- Auth: Required (superadmin)
- Params: `filename` (must end with `.sql`)
- Response: File download stream

### POST /api/admin/system/restore-database/:filename
**Restores database from backup**
- Auth: Required (superadmin)
- CSRF: Required
- Params: `filename` (must end with `.sql`)
- Body: `{"confirm_restore": "YES_RESTORE_DATABASE"}`
- Response: Restore details with duration and warnings

### DELETE /api/admin/system/delete-backup/:filename
**Deletes a backup file**
- Auth: Required (superadmin)
- CSRF: Required
- Params: `filename` (must end with `.sql`)
- Response: Success confirmation

### GET /api/admin/system/database-info
**Retrieves database information**
- Auth: Required (superadmin)
- Response: Connection details, statistics, and table info

---

## Changelog

**2025-11-17 - v1.0.0**
- Initial implementation of backup/restore system
- Added UI in system settings page
- Added 6 API endpoints
- Added two-stage confirmation for restores
- Added audit logging for critical operations
- Added path traversal protection
- Added database info display

---

## Future Enhancements

### Planned Features
1. **Scheduled Backups** - Cron job for automatic daily backups
2. **Upload Restore** - Upload external backup files for restore
3. **Backup Compression** - Gzip compression for smaller files
4. **Cloud Storage** - S3/Azure Blob integration for off-site backups
5. **Backup Verification** - Automated integrity checks
6. **Incremental Backups** - Only backup changed data
7. **Email Notifications** - Alert on backup success/failure

---

**Documentation by:** Claude Code
**Last Updated:** 2025-11-17
**Status:** Production Ready ✅
