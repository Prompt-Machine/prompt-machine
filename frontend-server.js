const express = require('express');
const path = require('path');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = 5000;
const API_PORT = 3001;

app.use(cors());

app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
});

app.use('/api', createProxyMiddleware({
    target: `http://localhost:${API_PORT}/api`,
    changeOrigin: true,
    logLevel: 'error'
}));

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

async function startServers() {
    const { spawn } = require('child_process');
    
    const apiServer = spawn('node', ['api/src/index.js'], {
        env: { ...process.env, NODE_ENV: 'development', PORT: API_PORT },
        stdio: ['ignore', 'pipe', 'pipe']
    });
    
    apiServer.stdout.on('data', (data) => {
        console.log(`[API] ${data.toString().trim()}`);
    });
    
    apiServer.stderr.on('data', (data) => {
        console.error(`[API] ${data.toString().trim()}`);
    });
    
    apiServer.on('exit', (code) => {
        console.error(`API server exited with code ${code}`);
    });
    
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Frontend server running on http://0.0.0.0:${PORT}`);
        console.log(`Proxying /api requests to localhost:${API_PORT}`);
        console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
    });
}

startServers().catch(err => {
    console.error('Failed to start servers:', err);
    process.exit(1);
});
