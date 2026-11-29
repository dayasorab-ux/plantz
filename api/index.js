import { createDatabase } from '../server/src/db.js';
import { createApp } from '../server/src/app.js';

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    const db = createDatabase();
    cachedApp = createApp({
      db,
      simulator: null,
      broadcast: null
    });
  }
  return cachedApp;
}

export default function handler(req, res) {
  const app = getApp();
  return app(req, res);
}
