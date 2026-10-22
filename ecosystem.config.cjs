module.exports = {
  apps: [
    {
      name: "course-library",
      cwd: __dirname,
      script: "node_modules/.bin/next",
      args: "start -p 3000",
      env: { NODE_ENV: "production" },
      autorestart: true,
      max_restarts: 20,
      min_uptime: "10s",
      out_file: ".data/pm2-out.log",
      error_file: ".data/pm2-error.log",
    },
  ],
};
