import { createDatabase } from '../server/src/db.js';
import { createSimulator } from '../server/src/simulator.js';
import { createApp } from '../server/src/app.js';

let cachedApp = null;

function getApp() {
  if (!cachedApp) {
    const db = createDatabase();
    const simulator = createSimulator(db, null, { serverless: true });
    cachedApp = createApp({
      db,
      simulator,
      broadcast: null
    });
  }
  return cachedApp;
}

export default function handler(req, res) {
  const app = getApp();
  return app(req, res);
}
