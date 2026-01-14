module.exports = {
  apps: [
    {
      name: 'prompt-machine-api',
      script: './api/src/index.js',

      // Cluster mode for better performance (2 workers)
      instances: 2,
      exec_mode: 'cluster',

      // Environment
      env_file: './.env',
      env: {
        NODE_ENV: 'production'
      },

      // Logging
      error_file: './logs/api-error.log',
      out_file: './logs/api-out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,

      // Memory & restart management
      max_memory_restart: '1G',
      restart_delay: 1000,          // Wait 1s between restarts
      max_restarts: 10,             // Max restarts within time window
      min_uptime: 5000,             // Min uptime before considered started

      // Stability
      kill_timeout: 5000,           // Time to wait for graceful shutdown
      listen_timeout: 10000,        // Time to wait for app to listen
      wait_ready: false,            // Don't wait for process.send('ready')

      // Disable watch in production
      watch: false,
      ignore_watch: ['node_modules', 'logs', 'uploads', 'user-files'],

      // Auto-restart on file changes disabled
      autorestart: true,

      // Exponential backoff restart
      exp_backoff_restart_delay: 100
    }
  ]
};
