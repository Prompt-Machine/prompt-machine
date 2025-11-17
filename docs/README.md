# Prompt Machine Documentation

**Version:** 4.0.1
**Last Updated:** October 31, 2025

---

## Quick Navigation

### 📚 Core Documentation
- **[CLAUDE.md](./CLAUDE.md)** - Main project instructions and guidelines for AI assistants
- **[SOLUTION_SUMMARY.md](./SOLUTION_SUMMARY.md)** - Recent fixes and improvements
- **[PROMPT_ENGINEERING_GUIDE.md](./PROMPT_ENGINEERING_GUIDE.md)** - Guide for creating execution-focused prompts
- **[PDF_IMAGE_GENERATION_SYSTEM.md](./PDF_IMAGE_GENERATION_SYSTEM.md)** - Universal PDF/image generation documentation

### 🔐 RBAC System
- **[RBAC_IMPLEMENTATION_SUMMARY.md](./RBAC_IMPLEMENTATION_SUMMARY.md)** - Overview of permission-based access control
- **[RBAC_QUICK_REFERENCE.md](./RBAC_QUICK_REFERENCE.md)** - Quick reference for RBAC usage
- **[RBAC_PERMISSION_FLOW_DIAGRAM.md](./RBAC_PERMISSION_FLOW_DIAGRAM.md)** - Permission flow diagrams
- **[RBAC_PROMPT_ENGINEER_SECURITY.md](./RBAC_PROMPT_ENGINEER_SECURITY.md)** - Security architecture

### 🚀 Features
- **[AI_OPTIMIZATION_SYSTEM.md](./AI_OPTIMIZATION_SYSTEM.md)** - AI optimization features
- **[ADVERTISING_SYSTEM_GUIDE.md](./ADVERTISING_SYSTEM_GUIDE.md)** - Advertising integration
- **[DOMAIN_CONFIGURATION.md](./DOMAIN_CONFIGURATION.md)** - Domain and SSL setup
- **[OUTPUT_GALLERY.md](./OUTPUT_GALLERY.md)** - Output gallery feature

### 🎨 Design
- **[MODULE-ROOT-PAGE-DESIGN-SYSTEM.md](./MODULE-ROOT-PAGE-DESIGN-SYSTEM.md)** - Design system guidelines
- **[advertising-schema.md](./advertising-schema.md)** - Advertising schema documentation

---

## Directory Structure

```
docs/
├── README.md                           # This file
├── CLAUDE.md                           # Main project guide
├── SOLUTION_SUMMARY.md                 # Recent fixes
├── PROMPT_ENGINEERING_GUIDE.md         # Prompt engineering guide
├── PDF_IMAGE_GENERATION_SYSTEM.md      # PDF/image generation
│
├── modules/                            # Module-specific documentation
│   ├── PE2-*.md                       # Prompt Engineer v2 docs
│   ├── INSTAVIBE*.md                  # InstaVibe module
│   ├── PWA_*.md                       # Progressive Web App features
│   ├── VERSIONING*.md                 # Versioning system
│   └── ...
│
├── deployment/                         # Installation & deployment
│   ├── INSTALL_v1.5.0-beta.md
│   ├── QUICK_START_v1.5.0-beta.md
│   ├── SSL-SETUP-INSTRUCTIONS.md
│   └── WILDCARD-SSL-SETUP.md
│
├── releases/                           # Release notes
│   ├── RELEASE_NOTES_v1.5.0-beta.md
│   ├── RELEASE_NOTES_v1.7.0.md
│   └── ENHANCED-DEMO-V4-RELEASE-NOTES.md
│
└── archive/                            # Historical/outdated docs
    ├── Bug fixes (BUGFIX*.md)
    ├── Old implementations
    └── Deprecated features
```

---

## Documentation Guidelines

### When to Add New Documentation

**Core Documentation** (`docs/` root):
- Major system architecture changes
- New core features affecting all users
- Security updates
- Breaking changes

**Module Documentation** (`docs/modules/`):
- Module-specific features
- Implementation details
- Testing guides
- API references

**Deployment Documentation** (`docs/deployment/`):
- Installation procedures
- Server configuration
- SSL/domain setup
- Infrastructure changes

**Release Notes** (`docs/releases/`):
- Version releases
- Feature announcements
- Migration guides

### Documentation Standards

**File Naming:**
- Use UPPER_CASE for major docs: `FEATURE_NAME.md`
- Use descriptive names: `PDF_GENERATION_SYSTEM.md` not `PDF.md`
- Include version if applicable: `RELEASE_NOTES_v1.7.0.md`

**Content Structure:**
```markdown
# Title

**Version:** X.X.X
**Date:** YYYY-MM-DD
**Status:** Production | Beta | Deprecated

## Overview
Brief description (2-3 sentences)

## Table of Contents
- Quick links to sections

## Main Content
Detailed information

## Examples
Code examples with explanations

## Troubleshooting
Common issues and solutions

## Related Documentation
Links to other docs
```

**Markdown Guidelines:**
- Use headers for navigation
- Include code blocks with language specifiers
- Add tables for structured data
- Use checkboxes for task lists
- Include diagrams where helpful

---

## Archive Policy

Documentation is moved to `archive/` when:
- **Bug fixes** are resolved and integrated
- **Features** are deprecated or removed
- **Implementations** are superseded by new versions
- **Investigations** are complete

**Archive Retention:**
- Keep for historical reference
- Review quarterly for relevance
- Delete if no longer needed

---

## Accessing Documentation

### Via SFTP (ubuntu user)
```bash
# Connect to server
sftp ubuntu@prompt-machine.com

# Navigate to docs
cd /opt/prompt-machine/docs

# Download file
get CLAUDE.md

# Upload file
put NEW_DOCUMENTATION.md

# Download entire directory
get -r /opt/prompt-machine/docs ./local-docs
```

### Via SSH
```bash
ssh ubuntu@prompt-machine.com
cd /opt/prompt-machine/docs
cat CLAUDE.md
```

### Via Web (if enabled)
```
https://docs.prompt-machine.com/
```

---

## Key Documents by Use Case

### 🆕 New Developer Onboarding
1. [CLAUDE.md](./CLAUDE.md) - Project overview and structure
2. [RBAC_QUICK_REFERENCE.md](./RBAC_QUICK_REFERENCE.md) - Permission system
3. [deployment/QUICK_START_v1.5.0-beta.md](./deployment/QUICK_START_v1.5.0-beta.md) - Getting started
4. [MODULE-ROOT-PAGE-DESIGN-SYSTEM.md](./MODULE-ROOT-PAGE-DESIGN-SYSTEM.md) - Design guidelines

### 🔧 Creating AI Tools
1. [PROMPT_ENGINEERING_GUIDE.md](./PROMPT_ENGINEERING_GUIDE.md) - Prompt best practices
2. [PDF_IMAGE_GENERATION_SYSTEM.md](./PDF_IMAGE_GENERATION_SYSTEM.md) - Output formats
3. [modules/PE2-TESTING-GUIDE.md](./modules/PE2-TESTING-GUIDE.md) - Testing tools

### 🚀 Deployment & Operations
1. [deployment/INSTALL_v1.5.0-beta.md](./deployment/INSTALL_v1.5.0-beta.md) - Installation
2. [deployment/SSL-SETUP-INSTRUCTIONS.md](./deployment/SSL-SETUP-INSTRUCTIONS.md) - SSL configuration
3. [DOMAIN_CONFIGURATION.md](./DOMAIN_CONFIGURATION.md) - Domain setup

### 🔐 Security & Permissions
1. [RBAC_IMPLEMENTATION_SUMMARY.md](./RBAC_IMPLEMENTATION_SUMMARY.md) - RBAC overview
2. [RBAC_PERMISSION_FLOW_DIAGRAM.md](./RBAC_PERMISSION_FLOW_DIAGRAM.md) - Permission flows
3. [RBAC_PROMPT_ENGINEER_SECURITY.md](./RBAC_PROMPT_ENGINEER_SECURITY.md) - Security architecture

### 📝 Features & Modules
1. [AI_OPTIMIZATION_SYSTEM.md](./AI_OPTIMIZATION_SYSTEM.md) - AI optimization
2. [ADVERTISING_SYSTEM_GUIDE.md](./ADVERTISING_SYSTEM_GUIDE.md) - Advertising
3. [OUTPUT_GALLERY.md](./OUTPUT_GALLERY.md) - Output gallery
4. [modules/INSTAVIBE.md](./modules/INSTAVIBE.md) - InstaVibe module
5. [modules/PWA_FEATURES.md](./modules/PWA_FEATURES.md) - PWA features

---

## Contributing to Documentation

### Adding New Documentation
```bash
# 1. Create your document
nano /opt/prompt-machine/docs/NEW_FEATURE.md

# 2. Follow the documentation standards
# 3. Add entry to this README
# 4. Commit changes (if using git)
```

### Updating Existing Documentation
```bash
# 1. Edit the file
nano /opt/prompt-machine/docs/EXISTING_DOC.md

# 2. Update "Last Updated" date
# 3. Add changelog entry if major changes
```

### Moving Documentation to Archive
```bash
# Move outdated doc to archive
mv docs/OLD_FEATURE.md docs/archive/

# Update README to remove reference
nano docs/README.md
```

---

## Recent Changes

### October 31, 2025
- ✅ Reorganized documentation directory structure
- ✅ Created archive for outdated docs
- ✅ Added PROMPT_ENGINEERING_GUIDE.md
- ✅ Added PDF_IMAGE_GENERATION_SYSTEM.md
- ✅ Added SOLUTION_SUMMARY.md
- ✅ Moved bug fix docs to archive/
- ✅ Moved release notes to releases/
- ✅ Moved module docs to modules/

### October 28, 2025
- Updated CLAUDE.md with RBAC guidelines
- Added MODULE-ROOT-PAGE-DESIGN-SYSTEM.md

### October 23, 2025
- Added PWA documentation
- Updated performance enhancement docs

---

## Support & Contact

**Documentation Issues:**
- File issue in project repository
- Contact: admin@prompt-machine.com

**Documentation Requests:**
- Submit feature request
- Contact development team

**Quick Help:**
```bash
# Search documentation
grep -r "keyword" /opt/prompt-machine/docs/

# List all markdown files
find /opt/prompt-machine/docs/ -name "*.md" | sort

# View recent changes
ls -lt /opt/prompt-machine/docs/ | head -20
```

---

**Maintained By:** Prompt Machine Development Team
**License:** Internal Documentation
**Version:** 4.0.1
