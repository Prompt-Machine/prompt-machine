#!/usr/bin/env node

const bcrypt = require('bcryptjs');
const { query } = require('./api/src/config/database');

async function resetAdminPassword() {
    try {
        const newPassword = 'Admin123!@#';
        
        // Generate password hash
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(newPassword, salt);
        
        // Update admin password
        const result = await query(
            'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id, email, role',
            [passwordHash, 'admin@prompt-machine.com']
        );
        
        if (result.rows.length > 0) {
            console.log('✅ Password reset successful for admin@prompt-machine.com');
            console.log('New password: Admin123!@#');
            console.log('User details:', result.rows[0]);
        } else {
            console.log('❌ User not found');
        }
        
        process.exit(0);
    } catch (error) {
        console.error('Error resetting password:', error);
        process.exit(1);
    }
}

resetAdminPassword();