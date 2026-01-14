#!/bin/bash

# Fix file permissions (644 for all frontend HTML, JS, CSS files)
find /opt/prompt-machine/frontend -type f \( -name "*.html" -o -name "*.js" -o -name "*.css" \) ! -perm 644 -exec chmod 644 {} \;

# Fix directory permissions (755)
chmod 755 /opt/prompt-machine/frontend/admin
chmod 755 /opt/prompt-machine/frontend/dashboard

# Fix ownership
chown -R promptmachine:promptmachine /opt/prompt-machine/frontend/admin
chown -R promptmachine:promptmachine /opt/prompt-machine/frontend/dashboard

# Fix ownership on root-owned files
chown promptmachine:promptmachine /opt/prompt-machine/frontend/components/header.js
chown promptmachine:promptmachine /opt/prompt-machine/frontend/components/breadcrumb.js
chown promptmachine:promptmachine /opt/prompt-machine/frontend/public/tool.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/js/csrf-helper.js
chown promptmachine:promptmachine /opt/prompt-machine/frontend/js/modern-share.js
chown promptmachine:promptmachine /opt/prompt-machine/frontend/login.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/marketplace/index.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/register.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/forgot-password.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/frontend-config.js
chown promptmachine:promptmachine /opt/prompt-machine/frontend/reset-password.html
chown promptmachine:promptmachine /opt/prompt-machine/frontend/saas.html

echo "Permissions fixed!"
