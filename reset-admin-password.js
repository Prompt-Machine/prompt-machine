#!/usr/bin/env node
// Quick script to reset admin password
const bcrypt = require('bcryptjs'); // Using bcryptjs instead of bcrypt
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

async function resetPassword() {
    const email = 'admin@prompt-machine.com';
    const newPassword = 'Admin123!';

    try {
        console.log('Generating password hash...');
        const hash = await bcrypt.hash(newPassword, 10);

        console.log('Updating password in database...');
        const result = await pool.query(
            'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING email, role',
            [hash, email]
        );

        if (result.rows.length > 0) {
            console.log('✅ Password reset successfully!');
            console.log(`Email: ${result.rows[0].email}`);
            console.log(`Role: ${result.rows[0].role}`);
            console.log(`New Password: ${newPassword}`);
        } else {
            console.log('❌ User not found');
        }

        await pool.end();
    } catch (error) {
        console.error('Error:', error.message);
        process.exit(1);
    }
}

resetPassword();
