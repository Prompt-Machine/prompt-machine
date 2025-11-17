# Version System Quick Reference Card

## 🚀 Current Status
- **Module**: prompt-engineer-v2
- **Version**: 1.0.0-beta.1
- **Stage**: Beta
- **Tables**: 15 (7 versioning + 8 PE2)
- **Endpoints**: 18 (11 version + 7 PE2)

## 📋 Quick Commands

### Check Version
```bash
curl http://localhost:3001/api/version?module=prompt-engineer-v2
```

### View History
```bash
curl "http://localhost:3001/api/version/history?module=prompt-engineer-v2"
```

### Compare Versions
```bash
curl "http://localhost:3001/api/version/compare?version1=1.0.0-beta.1&version2=1.0.0"
```

### Check Compatibility
```bash
curl "http://localhost:3001/api/version/check-compatibility?module=prompt-engineer-v2&from=1.0.0-beta.1&to=1.0.0"
```

## 🔢 Version Format

```
MAJOR.MINOR.PATCH-STAGE.BUILD
   │     │      │      │     └─ Build number (e.g., 1, 2, 3)
   │     │      │      └─────── Stage (beta, rc, or none for stable)
   │     │      └────────────── Patch version (bug fixes)
   │     └───────────────────── Minor version (new features)
   └─────────────────────────── Major version (breaking changes)
```

## 📊 Version Progression

```
1.0.0-beta.1  →  1.0.0-beta.2  →  1.0.0-rc.1  →  1.0.0
    ↓                ↓                ↓              ↓
  Testing        More Testing     Final Test     Stable
```

## 🎯 When to Increment

| Change Type | Version Impact | Example |
|------------|---------------|---------|
| Breaking API change | MAJOR (X.0.0) | Remove endpoint |
| New feature | MINOR (0.X.0) | Add endpoint |
| Bug fix | PATCH (0.0.X) | Fix calculation |
| Documentation | PATCH (0.0.X) | Update docs |

## 🔑 Key Files

| File | Purpose |
|------|---------|
| `/opt/prompt-machine/api/src/services/versionManager.js` | Version management |
| `/opt/prompt-machine/api/src/routes/version.js` | API endpoints |
| `/opt/prompt-machine/database/pe2-and-versioning-migration.sql` | Database schema |
| `/opt/prompt-machine/docs/PE2-VERSIONING-IMPLEMENTATION.md` | Full documentation |

## 🗄️ Database Tables

**Versioning (7)**:
- module_versions
- version_history  
- version_changes
- version_rules
- version_dependencies
- version_compatibility
- version_metrics

**PE2 (8)**:
- tool_templates
- ai_generation_logs
- ai_optimization_metrics
- calculation_rules
- field_permissions
- field_stats
- tool_analytics_v2
- upgrade_prompts

## 📞 Need Help?

1. **Full docs**: `cat /opt/prompt-machine/VERSIONING-SYSTEM-SUMMARY.md`
2. **API logs**: `pm2 logs prompt-machine-api`
3. **Restart API**: `pm2 restart prompt-machine-api`
4. **Test endpoint**: `curl http://localhost:3001/api/version`

---
**Version System Active** ✅ | **PE2 Module Ready** ✅ | **Auto-Update Foundation** ✅
