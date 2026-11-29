import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createDatabase } from './db.js';
import { createSimulator } from './simulator.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT || 4000);

const db = createDatabase();
const clients = new Set();

function broadcast(eventObj) {
  const payload = JSON.stringify(eventObj);
  for (const ws of clients) {
    if (ws.readyState === 1) {
      ws.send(payload);
    }
  }
}

const simulator = createSimulator(db, broadcast);
const app = createApp({ db, simulator, broadcast });
const server = http.createServer(app);

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  clients.add(ws);
  ws.send(
    JSON.stringify({
      type: 'connection:ready',
      data: {
        message: 'Connected to SylvaGuard Live IoT Telemetry Stream',
        simulator: simulator.status()
      }
    })
  );

  ws.on('close', () => {
    clients.delete(ws);
  });
});

server.listen(PORT, () => {
  console.log(`SylvaGuard API & WebSocket server running at http://localhost:${PORT}`);
});
