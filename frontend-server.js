const express = require('express');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'frontend')));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'login.html'));
});

app.get('/user/*', (req, res) => {
    const fileName = req.params[0] || 'dashboard.html';
    res.sendFile(path.join(__dirname, 'frontend', 'user', fileName));
});

app.get('/admin/*', (req, res) => {
    const fileName = req.params[0] || 'dashboard.html';
    res.sendFile(path.join(__dirname, 'frontend', 'admin', fileName));
});

app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Frontend server running on http://0.0.0.0:${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
