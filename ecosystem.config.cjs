module.exports = {
  apps: [
    {
      name: "toliv-backend",
      cwd: "./backend",
      script: "dist/server.js",
      exec_mode: "fork",
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: "600M",
      env: {
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: 4020,
      },
    },
  ],
};
