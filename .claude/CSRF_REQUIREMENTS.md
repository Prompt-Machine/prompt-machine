# CSRF Protection Requirements for Prompt Machine

**CRITICAL: All agents and developers MUST follow these guidelines when creating or modifying pages.**

## Overview

Prompt Machine uses CSRF (Cross-Site Request Forgery) protection to prevent unauthorized actions. The system is configured for **production mode** and CSRF protection is **ALWAYS ACTIVE**.

## How CSRF Works in Prompt Machine

1. **Server-side**: CSRF middleware validates tokens on all POST/PUT/DELETE/PATCH requests
2. **Client-side**: CSRF helper automatically adds tokens to API requests
3. **Token source**: Tokens are stored in httpOnly cookies and validated against request headers

## CRITICAL RULES

### ✅ DO THIS

#### For Pages with Forms or API Mutations (POST/PUT/DELETE)

**1. Always load csrf-helper.js BEFORE your page scripts:**

```html
<!-- Load in this order -->
<script src="/frontend-config.js"></script>
<script src="/js/csrf-helper.js"></script>
<script src="/components/router.js"></script>
<!-- Your page scripts here -->
```

**2. Let the automatic CSRF wrapper handle tokens:**

```javascript
// ✅ CORRECT - csrf-helper.js automatically adds CSRF token
const response = await fetch(getApiUrl('/api/some-endpoint'), {
    method: 'POST',
    headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
    },
    credentials: 'include',  // Required for CSRF cookies
    body: JSON.stringify(data)
});
```

**3. Always include `credentials: 'include'` for POST/PUT/DELETE requests:**

```javascript
// ✅ CORRECT
fetch(url, {
    method: 'POST',
    credentials: 'include',  // This is REQUIRED
    headers: { /* ... */ },
    body: JSON.stringify(data)
})
```

### ❌ DON'T DO THIS

**1. DON'T manually add CSRF tokens (it won't work):**

```javascript
// ❌ WRONG - getCSRFToken() is async, this gets a Promise, not the token
headers: {
    'X-CSRF-Token': getCSRFToken()  // THIS IS WRONG!
}
```

**2. DON'T try to manually await and add tokens:**

```javascript
// ❌ WRONG - the automatic wrapper already does this
const csrfToken = await getCSRFToken();
headers: {
    'x-csrf-token': csrfToken  // Unnecessary, wrapper adds it
}
```

**3. DON'T forget to include credentials:**

```javascript
// ❌ WRONG - missing credentials means no CSRF cookie
fetch(url, {
    method: 'POST',
    headers: { /* ... */ },
    body: JSON.stringify(data)
    // Missing: credentials: 'include'
})
```

## Complete Example: Correct Implementation

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>My Page</title>
</head>
<body>
    <!-- Load CSRF helper -->
    <script src="/frontend-config.js"></script>
    <script src="/js/csrf-helper.js"></script>

    <script>
        async function saveData() {
            try {
                const token = localStorage.getItem('token');

                // ✅ CORRECT - Simple and clean
                const response = await fetch(getApiUrl('/api/my-endpoint'), {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    credentials: 'include',  // Required!
                    body: JSON.stringify({
                        data: 'example'
                    })
                });

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(result.error || 'Request failed');
                }

                console.log('Success!', result);

            } catch (error) {
                console.error('Error:', error);
            }
        }
    </script>
</body>
</html>
```

## Error Messages and Troubleshooting

### Error: "CSRF token missing"

**Cause:** The CSRF token wasn't included in the request

**Solutions:**
1. Ensure `csrf-helper.js` is loaded before making requests
2. Add `credentials: 'include'` to your fetch options
3. Check browser console for "CSRF protection enabled globally" message

### Error: "CSRF token invalid"

**Cause:** The token in the request doesn't match the cookie

**Solutions:**
1. **DON'T manually add CSRF tokens** - let the automatic wrapper handle it
2. Clear browser cookies and refresh the page
3. Check that you're not calling `getCSRFToken()` synchronously

### Error: "The CSRF token is invalid or expired"

**Cause:** Token has expired or session was cleared

**Solutions:**
1. User needs to refresh the page to get a new token
2. Ensure cookies aren't being blocked

## Public vs Authenticated Pages

### Public Pages (No Authentication Required)

Examples: `/index.html`, `/saas.html`, `/login.html`, `/register.html`

**CSRF Requirements:**
- Only needed if the page makes POST/PUT/DELETE requests
- Login/register forms need csrf-helper.js loaded
- Read-only marketing pages don't need CSRF

### Authenticated Pages (Requires Login)

Examples: `/ai-settings-unified.html`, `/profile.html`, `/my-files.html`

**CSRF Requirements:**
- **ALWAYS load csrf-helper.js**
- **ALWAYS use `credentials: 'include'`**
- **NEVER manually add CSRF tokens**

## API Endpoint Exemptions

Some endpoints are exempt from CSRF protection (defined in `/opt/prompt-machine/api/src/middleware/csrf.js`):

- `/api/auth/login`
- `/api/auth/register`
- `/api/webhooks/*` (Stripe, PayPal, Square)
- `/api/tools/execute` (public tool execution)
- `/api/pe2-runtime/execute` (public PE2 execution)

## Testing CSRF Protection

### Test that CSRF is working:

```javascript
// This should FAIL with "CSRF token missing"
fetch(getApiUrl('/api/some-endpoint'), {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` }
    // Missing: credentials: 'include'
});

// This should SUCCEED
fetch(getApiUrl('/api/some-endpoint'), {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}` },
    credentials: 'include'  // Automatic CSRF token added by wrapper
});
```

## Checklist for New Pages

When creating a new page that makes API mutations:

- [ ] Load `/frontend-config.js` first
- [ ] Load `/js/csrf-helper.js` second
- [ ] All POST/PUT/DELETE requests include `credentials: 'include'`
- [ ] DO NOT manually add `X-CSRF-Token` headers
- [ ] DO NOT call `getCSRFToken()` directly
- [ ] Test the page in production mode
- [ ] Verify browser console shows "CSRF protection enabled globally"

## Agent-Specific Instructions

### For gui-developer agent:
- When creating forms or pages with mutations, ALWAYS follow this guide
- Include csrf-helper.js in the script loading order
- Never manually add CSRF tokens to fetch headers
- Test all POST/PUT/DELETE requests

### For All agents:
- When reviewing code, check for CSRF compliance
- Flag any manual CSRF token handling as incorrect
- Suggest fixes based on this document
- Remember: **Simple is correct** - let the automatic wrapper do its job

## Common Mistakes to Avoid

1. ❌ Calling `getCSRFToken()` without await
2. ❌ Manually adding CSRF headers
3. ❌ Forgetting `credentials: 'include'`
4. ❌ Not loading csrf-helper.js
5. ❌ Loading csrf-helper.js AFTER making API calls

## Summary

**The Golden Rule:**
> Load csrf-helper.js, include credentials, and let the automatic wrapper handle everything.

**Three Required Elements:**
1. `<script src="/js/csrf-helper.js"></script>` in HTML
2. `credentials: 'include'` in fetch options
3. Nothing else - don't add manual CSRF headers

---

**Last Updated:** 2025-11-15
**Maintained By:** Prompt Machine Development Team
