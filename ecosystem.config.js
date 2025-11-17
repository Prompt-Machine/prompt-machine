module.exports = {
  apps: [
    {
      name: 'prompt-machine-api',
      script: './api/src/index.js',
      instances: 1,  // Changed from 'max' to 1 since app binds to localhost
      exec_mode: 'fork',  // Changed from 'cluster' to 'fork' for single instance
      env_file: './.env',  // Load environment variables from .env file
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      max_memory_restart: '1G'
    }
    // Frontend is now served directly by nginx as static files
    // No need for a separate frontend server process
  ]
};
