# Security Audit Findings - 2025-11-17

## 🔴 CRITICAL ISSUES

### 1. SQL Injection Vulnerabilities in Cleanup Service

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js`

**Severity:** HIGH
**Impact:** Potential SQL injection, data corruption, unauthorized data access

**Affected Lines:**
- Line 95: `INTERVAL '${retentionDays} days'`
- Line 117: `INTERVAL '${retentionMonths} months'`
- Line 141: `INTERVAL '${retentionDays} days'`
- Line 164: `INTERVAL '${retentionDays} days'`
- Line 186: `INTERVAL '${retentionDays} days'`
- Line 208: `${tableName}` (table name injection)
- Line 214-217: `${tableName}` (table name injection)
- Line 299: `INTERVAL '${days} days'`
- Line 328: `FROM ${table}` (table name injection)

**Issue:**
Using string interpolation in SQL queries instead of parameterized queries. Even though these values come from internal constants, this is poor security practice and vulnerable if constants are ever changed to accept user input.

**Risk Level:**
- Medium-High (currently values are hardcoded)
- Would become CRITICAL if retention periods become configurable

---

### 2. Wrong Table Name in Cleanup

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:184`

**Severity:** HIGH
**Impact:** Cleanup job fails silently, data not cleaned up

**Issue:**
```javascript
// Line 184 - WRONG TABLE NAME
DELETE FROM advertising_analytics  // This table doesn't exist!
```

**Correct Table:**
Should be `tool_advertising` (as verified in database schema)

**Consequence:**
- Advertising data never gets cleaned up
- Database grows unbounded
- Cleanup job logs show 0 deletions instead of error

---

### 3. Missing VACUUM Execution in Main Cleanup

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:34-82`

**Severity:** MEDIUM
**Impact:** Database performance degradation over time

**Issue:**
The `runCleanup()` method doesn't call `vacuumTables()`. The standalone script does it manually, but the scheduled job won't optimize the database.

**Code:**
```javascript
async runCleanup() {
    // ... deletions happen ...
    await this.logCleanupStats(stats);
    return stats;
    // ❌ Missing: await this.vacuumTables();
}
```

---

### 4. Missing Field in Database Insert

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:261-280`

**Severity:** MEDIUM
**Impact:** Incomplete logging, analytics issues

**Issue:**
The migration creates `freemium_cleanup_logs` with a `total_deleted` column, but the INSERT doesn't populate it.

**Migration has:**
```sql
total_deleted INTEGER DEFAULT 0,
archive_mode BOOLEAN DEFAULT false,
```

**INSERT missing:**
```javascript
// Missing total_deleted and archive_mode
INSERT INTO freemium_cleanup_logs (...)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
```

---

## 🟡 MEDIUM ISSUES

### 5. SQL Injection in Analytics Endpoint

**Location:** `/opt/prompt-machine/api/src/routes/freemium.js:629-687`

**Severity:** MEDIUM (mitigated by parseInt)
**Impact:** Potential SQL injection

**Issue:**
```javascript
// Line 639
WHERE period_start >= NOW() - INTERVAL '${parseInt(days)} days'
```

Using string interpolation even though `parseInt()` provides some protection.

**Better approach:** Use parameterized interval

---

### 6. No Rate Limiting on Cleanup Endpoint

**Location:** `/opt/prompt-machine/api/src/routes/freemium.js:582`

**Severity:** MEDIUM
**Impact:** Potential resource exhaustion

**Issue:**
The `/admin/run-cleanup` endpoint has no rate limiting. A malicious or confused admin could trigger it repeatedly, causing database lock contention.

---

### 7. Missing Error Handling in Scheduled Job

**Location:** `/opt/prompt-machine/api/src/index.js:451-482`

**Severity:** MEDIUM
**Impact:** Silent failures

**Issue:**
```javascript
setTimeout(async () => {
    await freemiumCleanupService.runCleanup();  // No .catch()
    setInterval(async () => {
        await freemiumCleanupService.runCleanup();  // No .catch()
    }, 24 * 60 * 60 * 1000);
}, msUntilCleanup);
```

If cleanup fails, error is not caught and could crash the process.

---

## 🟢 LOW ISSUES

### 8. Mixed Async/Sync Instantiation

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:399`

**Severity:** LOW
**Impact:** Potential race conditions

**Issue:**
```javascript
module.exports = new FreemiumCleanupService();
```

Service is instantiated as singleton, but all methods are async. If multiple calls happen simultaneously, they could interfere.

---

### 9. CSRF Token Not Required for Dashboard

**Location:** `/opt/prompt-machine/api/src/index.js:325`

**Severity:** LOW (GET request, read-only)
**Impact:** Minimal

**Issue:**
Dashboard is a GET endpoint serving HTML. While it requires authentication, it doesn't check CSRF tokens. This is generally OK for GET, but if the HTML contains forms, they should include CSRF protection.

---

### 10. No Pagination on Analytics

**Location:** `/opt/prompt-machine/api/src/routes/freemium.js:643-654`

**Severity:** LOW
**Impact:** Potential performance issues with large datasets

**Issue:**
```javascript
ORDER BY date DESC
LIMIT 30  // Hardcoded, no offset
```

Analytics endpoint returns fixed 30 days with no pagination options.

---

## 🔵 MINOR ISSUES / CODE QUALITY

### 11. Inconsistent Error Handling

**Location:** Various

**Issue:** Some methods return errors in stats object, some throw, some log and continue.

---

### 12. No Rollback on Partial Failure

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:47-81`

**Issue:** If one cleanup step fails, others still execute. No transaction wrapper.

---

### 13. Hardcoded Retention Periods

**Location:** `/opt/prompt-machine/api/src/services/freemiumCleanupService.js:19-26`

**Issue:** Retention periods are hardcoded. Should be configurable via environment variables or database.

---

## ✅ THINGS THAT ARE ACTUALLY GOOD

1. ✅ Dashboard requires authentication
2. ✅ Superadmin-only access properly enforced
3. ✅ Comprehensive logging
4. ✅ Parameterized queries in most freemium endpoints
5. ✅ Good error messages
6. ✅ SDK served correctly with proper headers

---

## 📊 SUMMARY

| Severity | Count | Issues |
|----------|-------|--------|
| 🔴 CRITICAL | 4 | SQL injection, wrong table, missing VACUUM, missing fields |
| 🟡 MEDIUM | 4 | Analytics SQL injection, no rate limit, no error handling |
| 🟢 LOW | 3 | Async instantiation, no CSRF, no pagination |
| 🔵 MINOR | 3 | Code quality issues |
| **TOTAL** | **14** | **Issues found** |

---

## 🔧 RECOMMENDED FIXES

### Priority 1 (Fix Immediately):
1. Fix SQL injection vulnerabilities - use parameterized queries
2. Fix wrong table name `advertising_analytics` → `tool_advertising`
3. Add VACUUM call to runCleanup()
4. Fix missing fields in INSERT statement

### Priority 2 (Fix Soon):
5. Add error handling to scheduled job
6. Add rate limiting to manual cleanup endpoint
7. Fix analytics SQL injection

### Priority 3 (Backlog):
8. Add pagination to analytics
9. Make retention periods configurable
10. Add transaction wrapper to cleanup
