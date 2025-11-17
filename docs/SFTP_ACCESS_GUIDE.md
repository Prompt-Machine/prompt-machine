# SFTP Access Guide for Documentation

**Server:** prompt-machine.com
**User:** ubuntu
**Documentation Path:** `/opt/prompt-machine/docs`

---

## Quick Start

### Connect via SFTP

**Command Line:**
```bash
sftp ubuntu@prompt-machine.com
```

**FileZilla / GUI Client:**
- **Host:** `sftp://prompt-machine.com`
- **Port:** `22`
- **Protocol:** `SFTP - SSH File Transfer Protocol`
- **User:** `ubuntu`
- **Password:** `[your-password]`

### Navigate to Documentation
```bash
# After connecting
sftp> cd /opt/prompt-machine/docs
sftp> ls
```

---

## Common Operations

### Download Files

**Single File:**
```bash
sftp> get CLAUDE.md
# Downloads to current local directory
```

**Specific Destination:**
```bash
sftp> get CLAUDE.md /path/to/local/folder/
```

**Entire Directory:**
```bash
sftp> get -r /opt/prompt-machine/docs
# Downloads entire docs directory recursively
```

**Specific Subdirectory:**
```bash
sftp> get -r /opt/prompt-machine/docs/modules
```

### Upload Files

**Single File:**
```bash
sftp> put local_file.md
# Uploads to current remote directory
```

**Specific Destination:**
```bash
sftp> put local_file.md /opt/prompt-machine/docs/
```

**Entire Directory:**
```bash
sftp> put -r local_docs_folder
```

### List Files

**Current Directory:**
```bash
sftp> ls
sftp> ls -la    # Detailed listing
```

**Specific Directory:**
```bash
sftp> ls /opt/prompt-machine/docs/archive
```

### Navigate Directories

```bash
sftp> cd /opt/prompt-machine/docs       # Change directory
sftp> pwd                                # Show current directory
sftp> cd modules                         # Relative path
sftp> cd ..                              # Go up one level
```

### Local Operations

```bash
sftp> lpwd                # Show local working directory
sftp> lcd /local/path     # Change local directory
sftp> lls                 # List local directory
```

---

## Directory Structure

```
/opt/prompt-machine/docs/
├── README.md                           # Documentation index
├── CLAUDE.md                           # Main project guide
├── SOLUTION_SUMMARY.md                 # Recent fixes
├── PROMPT_ENGINEERING_GUIDE.md         # Prompt engineering
├── PDF_IMAGE_GENERATION_SYSTEM.md      # PDF/image docs
│
├── modules/                            # Module-specific docs
│   ├── PE2-*.md
│   ├── INSTAVIBE*.md
│   ├── PWA_*.md
│   └── ...
│
├── deployment/                         # Installation docs
│   ├── INSTALL_v1.5.0-beta.md
│   ├── QUICK_START_v1.5.0-beta.md
│   └── SSL-SETUP-INSTRUCTIONS.md
│
├── releases/                           # Release notes
│   └── RELEASE_NOTES_*.md
│
└── archive/                            # Outdated docs
    └── BUGFIX_*.md, etc.
```

---

## Batch Operations

### Download All Core Documentation
```bash
sftp ubuntu@prompt-machine.com
cd /opt/prompt-machine/docs
lcd ~/local-docs
get CLAUDE.md
get SOLUTION_SUMMARY.md
get PROMPT_ENGINEERING_GUIDE.md
get PDF_IMAGE_GENERATION_SYSTEM.md
get README.md
bye
```

### Download Entire Documentation Set
```bash
# Using scp (easier for full downloads)
scp -r ubuntu@prompt-machine.com:/opt/prompt-machine/docs ./prompt-machine-docs
```

### Upload New Documentation
```bash
sftp ubuntu@prompt-machine.com
cd /opt/prompt-machine/docs
put MY_NEW_FEATURE.md
bye
```

---

## Using FileZilla

### Setup Connection

1. **Open Site Manager** (File → Site Manager)
2. **New Site** (click "New Site" button)
3. **Configure:**
   - **Protocol:** SFTP - SSH File Transfer Protocol
   - **Host:** prompt-machine.com
   - **Port:** 22
   - **Logon Type:** Normal
   - **User:** ubuntu
   - **Password:** [your-password]
4. **Connect**

### Quick Connect

1. **Host:** `sftp://prompt-machine.com`
2. **Username:** ubuntu
3. **Password:** [your-password]
4. **Port:** 22
5. Click **Quickconnect**

### Navigate to Documentation

1. In the **Remote site** panel (right side)
2. Navigate to: `/opt/prompt-machine/docs`
3. **Drag and drop** files between local (left) and remote (right) panels

---

## Using WinSCP (Windows)

### Setup Connection

1. **New Session**
2. **Configure:**
   - **File protocol:** SFTP
   - **Host name:** prompt-machine.com
   - **Port number:** 22
   - **User name:** ubuntu
   - **Password:** [your-password]
3. **Login**

### Navigate to Documentation

1. Navigate to: `/opt/prompt-machine/docs`
2. **Drag and drop** files between panels
3. **F5** to copy, **F6** to move, **F8** to delete

---

## Using Cyberduck (Mac)

### Setup Connection

1. **Open Connection**
2. **Configure:**
   - **Connection:** SFTP (SSH File Transfer Protocol)
   - **Server:** prompt-machine.com
   - **Port:** 22
   - **Username:** ubuntu
   - **Password:** [your-password]
3. **Connect**

### Navigate to Documentation

1. Navigate to: `/opt/prompt-machine/docs`
2. **Drag and drop** files to/from Finder

---

## Permissions

### Current Permissions

```bash
# Directories: 755 (rwxr-xr-x)
# - Owner (ubuntu): read, write, execute
# - Group: read, execute
# - Others: read, execute

# Files: 644 (rw-r--r--)
# - Owner (ubuntu): read, write
# - Group: read
# - Others: read
```

### You Can:
- ✅ Read all documentation
- ✅ Download all files
- ✅ Upload new files (as ubuntu user)
- ✅ Modify existing files (as ubuntu user)
- ✅ Create directories (as ubuntu user)
- ✅ Delete files (as ubuntu user)

---

## Scripting Examples

### Automated Daily Download
```bash
#!/bin/bash
# save as: download_docs.sh

# Configuration
REMOTE_USER="ubuntu"
REMOTE_HOST="prompt-machine.com"
REMOTE_PATH="/opt/prompt-machine/docs"
LOCAL_PATH="$HOME/prompt-machine-docs-$(date +%Y%m%d)"

# Create local directory
mkdir -p "$LOCAL_PATH"

# Download via SFTP
sftp ${REMOTE_USER}@${REMOTE_HOST} <<EOF
cd ${REMOTE_PATH}
lcd ${LOCAL_PATH}
get -r *
bye
EOF

echo "Documentation downloaded to: $LOCAL_PATH"
```

### Automated Upload
```bash
#!/bin/bash
# save as: upload_doc.sh

if [ -z "$1" ]; then
    echo "Usage: $0 <file_to_upload>"
    exit 1
fi

FILE="$1"
REMOTE_USER="ubuntu"
REMOTE_HOST="prompt-machine.com"
REMOTE_PATH="/opt/prompt-machine/docs"

sftp ${REMOTE_USER}@${REMOTE_HOST} <<EOF
cd ${REMOTE_PATH}
put ${FILE}
bye
EOF

echo "File uploaded: $FILE"
```

---

## Troubleshooting

### Connection Refused
```bash
# Check SSH service
ssh ubuntu@prompt-machine.com "systemctl status ssh"
```

### Permission Denied
```bash
# Verify you're using ubuntu user
sftp ubuntu@prompt-machine.com

# Check file permissions
sftp> ls -la /opt/prompt-machine/docs
```

### File Upload Fails
```bash
# Ensure target directory exists
sftp> mkdir /opt/prompt-machine/docs/new_folder

# Check disk space
ssh ubuntu@prompt-machine.com "df -h /opt/prompt-machine"
```

### Can't See Files
```bash
# Verify path
sftp> pwd
# Should show: /opt/prompt-machine/docs

# List with hidden files
sftp> ls -la
```

---

## Best Practices

### Before Downloading
1. **Check file size** to avoid large downloads:
   ```bash
   sftp> ls -lh
   ```

2. **Download to organized local folders**:
   ```bash
   mkdir -p ~/docs/prompt-machine/$(date +%Y%m%d)
   lcd ~/docs/prompt-machine/$(date +%Y%m%d)
   ```

### Before Uploading
1. **Test locally** - ensure markdown renders correctly
2. **Follow naming conventions** - UPPER_CASE_NAME.md
3. **Update README.md** - add entry for new documentation
4. **Add metadata** - version, date, status at top of file

### Regular Maintenance
1. **Weekly**: Download latest documentation
2. **Monthly**: Review and update local copies
3. **As needed**: Upload new documentation

---

## Security Notes

- **SFTP uses SSH** - encrypted connection
- **Key-based authentication** recommended for automation
- **Password authentication** available for interactive use
- **Firewall protected** - only port 22 exposed
- **Limited access** - ubuntu user has specific permissions

---

## Quick Reference Commands

```bash
# Connect
sftp ubuntu@prompt-machine.com

# Navigation
cd /opt/prompt-machine/docs
ls
pwd

# Download
get CLAUDE.md
get -r modules/

# Upload
put my-doc.md
put -r my-docs-folder/

# Local operations
lpwd
lcd /local/path
lls

# Exit
bye
# or
exit
# or
quit
```

---

## Support

**SFTP Issues:**
- Check SSH access: `ssh ubuntu@prompt-machine.com`
- Verify file permissions: `ls -la /opt/prompt-machine/docs`
- Check disk space: `df -h /opt/prompt-machine`

**Documentation Issues:**
- See [README.md](./README.md)
- Contact: admin@prompt-machine.com

---

**Last Updated:** October 31, 2025
**Maintained By:** Prompt Machine Development Team
