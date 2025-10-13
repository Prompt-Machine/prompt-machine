module.exports = {
  apps: [
    {
      name: 'prompt-machine-api',
      script: './api/src/index.js',
      instances: 'max',
      exec_mode: 'cluster',
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      max_memory_restart: '1G'
    }
    // Frontend is now served directly by Nginx (static files)
    // No need for frontend-server.js in production
  ]
};
