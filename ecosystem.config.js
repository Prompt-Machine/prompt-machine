// PM2 Ecosystem Configuration
// Production deployment configuration

module.exports = {
  apps: [
    {
      name: 'prompt-machine-api',
      script: './api/src/index.js',
      instances: process.env.PM2_INSTANCES || 2,
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3001
      },
      env_development: {
        NODE_ENV: 'development',
        PORT: 3001,
        watch: true
      },
      error_file: './logs/pm2-error.log',
      out_file: './logs/pm2-out.log',
      log_file: './logs/pm2-combined.log',
      time: true,
      kill_timeout: 5000,
      wait_ready: true,
      max_restarts: 10,
      min_uptime: '10s',
      cron_restart: '0 2 * * *', // Restart daily at 2 AM
      
      // Monitoring
      monitoring: {
        http: true,
        https: true
      },
      
      // Graceful shutdown
      listen_timeout: 3000,
      shutdown_with_message: true
    }
  ],

  // Deployment Configuration
  deploy: {
    production: {
      user: 'ubuntu',
      host: 'prompt-machine.ca',
      ref: 'origin/main',
      repo: 'git@github.com:your-org/prompt-machine.git',
      path: '/var/www/prompt-machine',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env production',
      'pre-deploy-local': 'echo "Deploying to production server"',
      env: {
        NODE_ENV: 'production'
      }
    },
    staging: {
      user: 'ubuntu',
      host: 'staging.prompt-machine.ca',
      ref: 'origin/develop',
      repo: 'git@github.com:your-org/prompt-machine.git',
      path: '/var/www/prompt-machine-staging',
      'post-deploy': 'npm install && pm2 reload ecosystem.config.js --env staging',
      env: {
        NODE_ENV: 'staging'
      }
    }
  }
};
