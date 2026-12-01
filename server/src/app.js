import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ingestTelemetry } from './telemetry.js';
import { computeAdaptiveWatering, analyzePlantVisuals } from './irrigation.js';
import { executeIdeScript } from './ideRunner.js';
import { buildDataPacket, dispatchToPhone, normalizePhone } from './sms.js';
import { dispatchEmail } from './email.js';
import { lookupBotanicalSpecies, identifyPlantFromImage } from './botanical.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function createApp({ db, simulator, broadcast }) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'plantz Tree Plantation & IoT Platform',
      timestamp: new Date().toISOString()
    });
  });

  // Dashboard Summary KPIs
  app.get('/api/dashboard/summary', (_req, res) => {
    const totals = db
      .prepare(
        `SELECT
          COUNT(*) AS total_trees,
          SUM(CASE WHEN health_status = 'healthy' THEN 1 ELSE 0 END) AS healthy_trees,
          SUM(CASE WHEN health_status = 'needs_attention' THEN 1 ELSE 0 END) AS attention_trees,
          SUM(CASE WHEN health_status = 'critical' THEN 1 ELSE 0 END) AS critical_trees,
          ROUND(AVG(health_score), 1) AS avg_health_score,
          ROUND(SUM(carbon_sequestration_kg), 1) AS total_carbon_kg
         FROM trees`
      )
      .get();

    const siteStats = db
      .prepare(
        `SELECT s.*,
          COUNT(t.id) AS tree_count,
          ROUND(COALESCE(SUM(t.carbon_sequestration_kg), 0), 1) AS carbon_kg,
          ROUND(COALESCE(AVG(t.health_score), 0), 1) AS avg_health
         FROM sites s
         LEFT JOIN trees t ON t.site_id = s.id
         GROUP BY s.id
         ORDER BY s.id ASC`
      )
      .all();

    const deviceStats = db
      .prepare(
        `SELECT
          COUNT(*) AS total_devices,
          SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) AS online_devices,
          SUM(CASE WHEN status = 'warning' THEN 1 ELSE 0 END) AS warning_devices,
          SUM(CASE WHEN status = 'offline' THEN 1 ELSE 0 END) AS offline_devices,
          ROUND(AVG(battery_pct), 1) AS avg_battery_pct
         FROM iot_devices`
      )
      .get();

    const alertStats = db
      .prepare(
        `SELECT
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active_alerts,
          SUM(CASE WHEN status = 'active' AND severity = 'critical' THEN 1 ELSE 0 END) AS critical_alerts,
          SUM(CASE WHEN status = 'acknowledged' THEN 1 ELSE 0 END) AS acknowledged_alerts,
          SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolved_alerts
         FROM alerts`
      )
      .get();

    const latestEnv = db
      .prepare(
        `SELECT
          ROUND(AVG(soil_moisture_pct), 1) AS avg_soil_moisture,
          ROUND(AVG(air_temp_c), 1) AS avg_air_temp,
          ROUND(AVG(humidity_pct), 1) AS avg_humidity,
          ROUND(AVG(soil_ph), 2) AS avg_soil_ph
         FROM (
           SELECT r.*
           FROM sensor_readings r
           INNER JOIN (
             SELECT device_id, MAX(recorded_at) AS max_ts
             FROM sensor_readings
             GROUP BY device_id
           ) latest ON r.device_id = latest.device_id AND r.recorded_at = latest.max_ts
         )`
      )
      .get();

    const survivalRate =
      totals.total_trees > 0
        ? Number(
          (
            ((totals.healthy_trees + totals.attention_trees) /
              totals.total_trees) *
            100
          ).toFixed(1)
        )
        : 100;

    const simStatus = simulator
      ? simulator.status()
      : (() => {
          const modeRow = db
            .prepare("SELECT value FROM app_settings WHERE key = 'app_mode'")
            .get();
          const simRow = db
            .prepare("SELECT value FROM app_settings WHERE key = 'simulator_enabled'")
            .get();
          const mode =
            modeRow?.value === 'normal' || simRow?.value === '0' ? 'normal' : 'demo';
          return { mode, running: mode === 'demo' };
        })();

    res.json({
      trees: { ...totals, survival_rate_pct: survivalRate },
      devices: deviceStats,
      alerts: alertStats,
      environment: latestEnv,
      sites: siteStats,
      mode: simStatus.mode,
      simulator: simStatus
    });
  });

  // --- SITES ---
  app.get('/api/sites', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.*,
          COUNT(DISTINCT t.id) AS tree_count,
          COUNT(DISTINCT d.id) AS device_count,
          ROUND(COALESCE(SUM(t.carbon_sequestration_kg), 0), 1) AS carbon_kg
         FROM sites s
         LEFT JOIN trees t ON t.site_id = s.id
         LEFT JOIN iot_devices d ON d.site_id = s.id
         GROUP BY s.id
         ORDER BY s.id ASC`
      )
      .all();
    res.json(rows);
  });

  app.post('/api/sites', (req, res) => {
    const {
      name,
      region,
      ecosystem_type = 'Mixed Native Forest',
      soil_type = 'Loam',
      area_hectares = 5,
      target_trees = 500,
      lat = 12.97,
      lng = 77.59,
      description = ''
    } = req.body;

    if (!name || !region) {
      return res.status(400).json({ error: 'Site name and region are required.' });
    }

    const result = db
      .prepare(
        `INSERT INTO sites (name, region, ecosystem_type, soil_type, area_hectares, target_trees, lat, lng, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name,
        region,
        ecosystem_type,
        soil_type,
        Number(area_hectares),
        Number(target_trees),
        Number(lat),
        Number(lng),
        description
      );

    const created = db
      .prepare('SELECT * FROM sites WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  });

  // --- TREES ---
  app.get('/api/trees', (req, res) => {
    const { site_id, health_status, search } = req.query;
    const clauses = [];
    const params = [];

    if (site_id) {
      clauses.push('t.site_id = ?');
      params.push(Number(site_id));
    }
    if (health_status && health_status !== 'all') {
      clauses.push('t.health_status = ?');
      params.push(health_status);
    }
    if (search) {
      clauses.push(
        '(t.tag_id LIKE ? OR t.common_name LIKE ? OR t.scientific_name LIKE ? OR t.zone_label LIKE ?)'
      );
      const q = `%${search}%`;
      params.push(q, q, q, q);
    }

    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT t.*, s.name AS site_name, d.name AS device_name, d.status AS device_status
         FROM trees t
         LEFT JOIN sites s ON t.site_id = s.id
         LEFT JOIN iot_devices d ON t.iot_device_id = d.device_id
         ${whereSql}
         ORDER BY t.id DESC`
      )
      .all(...params);
    res.json(rows);
  });

  app.get('/api/trees/:id', (req, res) => {
    const tree = db
      .prepare(
        `SELECT t.*, s.name AS site_name, s.region AS site_region, d.name AS device_name, d.status AS device_status
         FROM trees t
         LEFT JOIN sites s ON t.site_id = s.id
         LEFT JOIN iot_devices d ON t.iot_device_id = d.device_id
         WHERE t.id = ?`
      )
      .get(Number(req.params.id));

    if (!tree) return res.status(404).json({ error: 'Tree not found' });

    const growthLogs = db
      .prepare(
        'SELECT * FROM growth_logs WHERE tree_id = ? ORDER BY recorded_at ASC'
      )
      .all(tree.id);

    const careLogs = db
      .prepare(
        'SELECT * FROM care_logs WHERE tree_id = ? ORDER BY performed_at DESC LIMIT 20'
      )
      .all(tree.id);

    let recentReadings = [];
    if (tree.iot_device_id) {
      recentReadings = db
        .prepare(
          `SELECT * FROM sensor_readings WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 24`
        )
        .all(tree.iot_device_id);
    }

    res.json({
      ...tree,
      growth_logs: growthLogs,
      care_logs: careLogs,
      recent_readings: recentReadings.reverse()
    });
  });

  app.post('/api/trees', (req, res) => {
    const {
      tag_id,
      common_name,
      scientific_name = '',
      species_group = 'Native Hardwood',
      site_id,
      zone_label = 'Sector A',
      map_x = Math.round(15 + Math.random() * 70),
      map_y = Math.round(15 + Math.random() * 70),
      planted_date = new Date().toISOString().slice(0, 10),
      survival_stage = 'Seedling',
      health_status = 'healthy',
      health_score = 92,
      height_cm = 65,
      trunk_diameter_cm = 1.5,
      canopy_cm = 35,
      carbon_sequestration_kg = 4.5,
      iot_device_id = null,
      notes = ''
    } = req.body;

    if (!tag_id || !common_name || !site_id) {
      return res
        .status(400)
        .json({ error: 'tag_id, common_name, and site_id are required.' });
    }

    const site = db
      .prepare('SELECT * FROM sites WHERE id = ?')
      .get(Number(site_id));
    if (!site) return res.status(400).json({ error: 'Invalid site_id.' });

    try {
      const result = db
        .prepare(
          `INSERT INTO trees (
            tag_id, common_name, scientific_name, species_group, site_id, zone_label,
            map_x, map_y, lat, lng, planted_date, survival_stage, health_status,
            health_score, height_cm, trunk_diameter_cm, canopy_cm, carbon_sequestration_kg,
            iot_device_id, last_watered_at, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          tag_id.trim(),
          common_name.trim(),
          scientific_name,
          species_group,
          Number(site_id),
          zone_label,
          Number(map_x),
          Number(map_y),
          site.lat + (Math.random() - 0.5) * 0.004,
          site.lng + (Math.random() - 0.5) * 0.004,
          planted_date,
          survival_stage,
          health_status,
          Number(health_score),
          Number(height_cm),
          Number(trunk_diameter_cm),
          Number(canopy_cm),
          Number(carbon_sequestration_kg),
          iot_device_id || null,
          new Date().toISOString(),
          notes
        );

      // Initial growth log
      db.prepare(
        `INSERT INTO growth_logs (tree_id, height_cm, trunk_diameter_cm, canopy_cm, health_score, observer, notes)
         VALUES (?, ?, ?, ?, ?, 'System Registration', 'Initial planting baseline')`
      ).run(
        result.lastInsertRowid,
        Number(height_cm),
        Number(trunk_diameter_cm),
        Number(canopy_cm),
        Number(health_score)
      );

      const created = db
        .prepare(
          `SELECT t.*, s.name AS site_name
           FROM trees t LEFT JOIN sites s ON t.site_id = s.id
           WHERE t.id = ?`
        )
        .get(result.lastInsertRowid);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/trees/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM trees WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Tree not found' });

    const fields = [
      'common_name',
      'scientific_name',
      'species_group',
      'zone_label',
      'survival_stage',
      'health_status',
      'health_score',
      'height_cm',
      'trunk_diameter_cm',
      'canopy_cm',
      'carbon_sequestration_kg',
      'iot_device_id',
      'notes'
    ];

    const updates = [];
    const params = [];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        params.push(f === 'iot_device_id' && !req.body[f] ? null : req.body[f]);
      }
    }
    if (updates.length === 0) return res.json(existing);

    params.push(id);
    db.prepare(`UPDATE trees SET ${updates.join(', ')} WHERE id = ?`).run(
      ...params
    );
    const updated = db
      .prepare(
        `SELECT t.*, s.name AS site_name FROM trees t LEFT JOIN sites s ON t.site_id = s.id WHERE t.id = ?`
      )
      .get(id);
    res.json(updated);
  });

  app.delete('/api/trees/:id', (req, res) => {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM trees WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'Tree not found' });
    res.json({ deleted: true, id });
  });

  app.post('/api/trees/:id/growth', (req, res) => {
    const id = Number(req.params.id);
    const tree = db.prepare('SELECT * FROM trees WHERE id = ?').get(id);
    if (!tree) return res.status(404).json({ error: 'Tree not found' });

    const {
      height_cm,
      trunk_diameter_cm,
      canopy_cm = tree.canopy_cm,
      health_score = tree.health_score,
      observer = 'Field Ranger',
      notes = ''
    } = req.body;

    if (height_cm === undefined || trunk_diameter_cm === undefined) {
      return res
        .status(400)
        .json({ error: 'height_cm and trunk_diameter_cm are required.' });
    }

    const h = Number(height_cm);
    const d = Number(trunk_diameter_cm);
    const c = Number(canopy_cm);
    const score = Number(health_score);

    // Simple allometric carbon estimate (kg CO2)
    const estimatedCarbon = Number(
      Math.max(tree.carbon_sequestration_kg, 0.045 * Math.pow(d, 2) * (h / 100) * 3.67).toFixed(1)
    );
    const healthStatus =
      score >= 80 ? 'healthy' : score >= 55 ? 'needs_attention' : 'critical';

    db.prepare(
      `INSERT INTO growth_logs (tree_id, height_cm, trunk_diameter_cm, canopy_cm, health_score, observer, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, h, d, c, score, observer, notes);

    db.prepare(
      `UPDATE trees
       SET height_cm = ?, trunk_diameter_cm = ?, canopy_cm = ?, health_score = ?, health_status = ?, carbon_sequestration_kg = ?
       WHERE id = ?`
    ).run(h, d, c, score, healthStatus, estimatedCarbon, id);

    const updated = db.prepare('SELECT * FROM trees WHERE id = ?').get(id);
    res.status(201).json(updated);
  });

  app.post('/api/trees/:id/care', (req, res) => {
    const id = Number(req.params.id);
    const tree = db.prepare('SELECT * FROM trees WHERE id = ?').get(id);
    if (!tree) return res.status(404).json({ error: 'Tree not found' });

    const {
      action_type = 'watering',
      performed_by = 'Field Ranger',
      water_liters = 10,
      notes = ''
    } = req.body;

    const nowIso = new Date().toISOString();
    const resLog = db
      .prepare(
        `INSERT INTO care_logs (tree_id, action_type, performed_by, water_liters, notes, performed_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, action_type, performed_by, Number(water_liters), notes, nowIso);

    if (action_type === 'watering') {
      db.prepare('UPDATE trees SET last_watered_at = ? WHERE id = ?').run(
        nowIso,
        id
      );
    }

    const log = db
      .prepare('SELECT * FROM care_logs WHERE id = ?')
      .get(resLog.lastInsertRowid);
    res.status(201).json(log);
  });

  // --- IOT DEVICES & TELEMETRY ---
  app.get('/api/iot/devices', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT d.*, s.name AS site_name,
          (SELECT COUNT(*) FROM trees t WHERE t.iot_device_id = d.device_id) AS linked_trees,
          (SELECT soil_moisture_pct FROM sensor_readings r WHERE r.device_id = d.device_id ORDER BY r.recorded_at DESC LIMIT 1) AS latest_soil_moisture,
          (SELECT air_temp_c FROM sensor_readings r WHERE r.device_id = d.device_id ORDER BY r.recorded_at DESC LIMIT 1) AS latest_air_temp,
          (SELECT humidity_pct FROM sensor_readings r WHERE r.device_id = d.device_id ORDER BY r.recorded_at DESC LIMIT 1) AS latest_humidity,
          (SELECT soil_ph FROM sensor_readings r WHERE r.device_id = d.device_id ORDER BY r.recorded_at DESC LIMIT 1) AS latest_soil_ph
         FROM iot_devices d
         LEFT JOIN sites s ON d.site_id = s.id
         ORDER BY d.id ASC`
      )
      .all();
    res.json(rows);
  });

  app.post('/api/iot/devices', (req, res) => {
    const {
      device_id,
      name,
      site_id,
      protocol = 'HTTP/REST',
      firmware_version = 'v2.4.1',
      sampling_interval_sec = 15,
      map_x = 50,
      map_y = 50
    } = req.body;

    if (!device_id || !name || !site_id) {
      return res
        .status(400)
        .json({ error: 'device_id, name, and site_id are required.' });
    }

    const apiKey = 'sg_key_' + crypto.randomBytes(8).toString('hex');

    try {
      db.prepare(
        `INSERT INTO iot_devices (
          device_id, name, site_id, protocol, api_key, status, battery_pct, signal_rssi,
          firmware_version, sampling_interval_sec, map_x, map_y, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, 'online', 100.0, -60, ?, ?, ?, ?, ?)`
      ).run(
        device_id.trim(),
        name.trim(),
        Number(site_id),
        protocol,
        apiKey,
        firmware_version,
        Number(sampling_interval_sec),
        Number(map_x),
        Number(map_y),
        new Date().toISOString()
      );

      const created = db
        .prepare(
          `SELECT d.*, s.name AS site_name FROM iot_devices d LEFT JOIN sites s ON d.site_id = s.id WHERE d.device_id = ?`
        )
        .get(device_id.trim());

      // Seed one baseline reading so charts recognize the new device immediately
      ingestTelemetry(
        db,
        created,
        {
          soil_moisture_pct: 45.0,
          soil_temp_c: 23.5,
          air_temp_c: 26.0,
          humidity_pct: 68.0,
          soil_ph: 6.6,
          light_lux: 24000,
          rainfall_mm: 0,
          battery_pct: 100
        },
        broadcast
      );

      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/iot/devices/:deviceId/snippets', (req, res) => {
    const dev = db
      .prepare('SELECT * FROM iot_devices WHERE device_id = ?')
      .get(req.params.deviceId);
    if (!dev) return res.status(404).json({ error: 'Device not found' });

    const host = req.headers.host || 'localhost:4000';
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = fwdProto || req.protocol || 'http';
    const endpoint = `${proto}://${host}/api/iot/ingest`;

    const curl = `curl -X POST "${endpoint}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${dev.api_key}" \\
  -d '{
    "device_id": "${dev.device_id}",
    "soil_moisture_pct": 42.6,
    "soil_temp_c": 23.1,
    "air_temp_c": 26.8,
    "humidity_pct": 67.5,
    "soil_ph": 6.5,
    "light_lux": 28400,
    "rainfall_mm": 0,
    "battery_pct": 94.2
  }'`;

    const python = `import requests, time

ENDPOINT = "${endpoint}"
HEADERS = {"x-api-key": "${dev.api_key}", "Content-Type": "application/json"}

payload = {
    "device_id": "${dev.device_id}",
    "soil_moisture_pct": 42.6,
    "soil_temp_c": 23.1,
    "air_temp_c": 26.8,
    "humidity_pct": 67.5,
    "soil_ph": 6.5,
    "light_lux": 28400,
    "rainfall_mm": 0.0,
    "battery_pct": 94.2
}

resp = requests.post(ENDPOINT, json=payload, headers=HEADERS, timeout=10)
print(resp.status_code, resp.json())`;

    const esp32 = `#include <WiFi.h>
#include <HTTPClient.h>

const char* SERVER_URL = "${endpoint}";
const char* API_KEY = "${dev.api_key}";
const char* DEVICE_ID = "${dev.device_id}";

void sendTelemetry(float soilMoisture, float airTemp, float humidity, float soilPh) {
  if (WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", API_KEY);

  String json = "{";
  json += "\\"device_id\\":\\"" + String(DEVICE_ID) + "\\",";
  json += "\\"soil_moisture_pct\\":" + String(soilMoisture, 1) + ",";
  json += "\\"air_temp_c\\":" + String(airTemp, 1) + ",";
  json += "\\"humidity_pct\\":" + String(humidity, 1) + ",";
  json += "\\"soil_ph\\":" + String(soilPh, 2);
  json += "}";

  int code = http.POST(json);
  http.end();
}`;

    res.json({
      device_id: dev.device_id,
      endpoint,
      mqtt_topic: `plantz/telemetry/${dev.device_id}`,
      api_key: dev.api_key,
      snippets: { curl, python, esp32 }
    });
  });

  // Live Hardware IoT Telemetry Ingestion Endpoint
  app.post('/api/iot/ingest', (req, res) => {
    const apiKey = req.headers['x-api-key'] || req.body.api_key;
    const { device_id } = req.body;

    if (!device_id) {
      return res.status(400).json({ error: 'device_id is required in payload.' });
    }

    const device = db
      .prepare('SELECT * FROM iot_devices WHERE device_id = ?')
      .get(device_id);

    if (!device) {
      return res.status(404).json({ error: `Unknown device_id: ${device_id}` });
    }

    if (apiKey !== device.api_key) {
      return res.status(401).json({ error: 'Invalid or missing x-api-key.' });
    }

    const requiredFields = ['soil_moisture_pct', 'air_temp_c', 'humidity_pct'];
    for (const f of requiredFields) {
      if (req.body[f] === undefined || Number.isNaN(Number(req.body[f]))) {
        return res
          .status(400)
          .json({ error: `Numeric field '${f}' is required.` });
      }
    }

    const result = ingestTelemetry(db, device, req.body, broadcast);
    res.status(201).json({
      accepted: true,
      reading: result.reading,
      alerts_triggered: result.triggeredAlerts.length,
      alerts: result.triggeredAlerts
    });
  });

  app.get('/api/iot/readings', (req, res) => {
    const { device_id, site_id, hours = 48, limit = 300 } = req.query;
    const cutoff = new Date(
      Date.now() - Number(hours) * 3600000
    ).toISOString();

    const clauses = ['r.recorded_at >= ?'];
    const params = [cutoff];

    if (device_id && device_id !== 'all') {
      clauses.push('r.device_id = ?');
      params.push(device_id);
    }
    if (site_id && site_id !== 'all') {
      clauses.push('r.site_id = ?');
      params.push(Number(site_id));
    }

    params.push(Number(limit));

    const rows = db
      .prepare(
        `SELECT r.*, d.name AS device_name, s.name AS site_name
         FROM sensor_readings r
         LEFT JOIN iot_devices d ON r.device_id = d.device_id
         LEFT JOIN sites s ON r.site_id = s.id
         WHERE ${clauses.join(' AND ')}
         ORDER BY r.recorded_at DESC
         LIMIT ?`
      )
      .all(...params);

    res.json(rows.reverse());
  });

  // System Mode (demo vs normal) & Simulator controls
  function readFallbackModeStatus() {
    const modeRow = db
      .prepare("SELECT value FROM app_settings WHERE key = 'app_mode'")
      .get();
    const simRow = db
      .prepare("SELECT value FROM app_settings WHERE key = 'simulator_enabled'")
      .get();
    const mode =
      modeRow?.value === 'normal' || simRow?.value === '0' ? 'normal' : 'demo';
    return { mode, running: mode === 'demo' };
  }

  function writeFallbackModeStatus(nextMode) {
    const enabled = nextMode === 'demo';
    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('app_mode', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(nextMode);
    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('simulator_enabled', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(enabled ? '1' : '0');
    return { mode: nextMode, running: enabled, persisted: true };
  }

  app.get('/api/system/mode', (_req, res) => {
    if (simulator) return res.json(simulator.status());
    res.json(readFallbackModeStatus());
  });

  app.post('/api/system/mode', (req, res) => {
    const { mode } = req.body || {};
    if (mode !== 'demo' && mode !== 'normal') {
      return res.status(400).json({ error: "mode must be 'demo' or 'normal'." });
    }
    if (simulator) {
      return res.json(simulator.setMode(mode));
    }
    return res.json(writeFallbackModeStatus(mode));
  });

  app.get('/api/iot/simulator', (_req, res) => {
    if (simulator) return res.json(simulator.status());
    res.json(readFallbackModeStatus());
  });

  app.post('/api/iot/simulator', (req, res) => {
    const { action, enabled, mode, intervalMs } = req.body || {};
    if (!simulator) {
      const current = readFallbackModeStatus();
      let nextMode = current.mode;
      if (mode === 'demo' || mode === 'normal') {
        nextMode = mode;
      } else if (typeof enabled === 'boolean') {
        nextMode = enabled ? 'demo' : 'normal';
      } else if (action === 'toggle') {
        nextMode = current.running ? 'normal' : 'demo';
      } else if (action === 'start') {
        nextMode = 'demo';
      } else if (action === 'stop') {
        nextMode = 'normal';
      }
      return res.json(writeFallbackModeStatus(nextMode));
    }
    if (mode === 'demo' || mode === 'normal') {
      return res.json(simulator.setMode(mode));
    }
    if (typeof enabled === 'boolean') {
      return res.json(enabled ? simulator.start(intervalMs) : simulator.stop());
    }
    if (action === 'toggle') {
      return res.json(simulator.toggle());
    }
    if (action === 'start') {
      return res.json(simulator.start(intervalMs));
    }
    if (action === 'stop') {
      return res.json(simulator.stop());
    }
    if (action === 'tick') {
      const tickRes = simulator.tick();
      if (tickRes?.skipped) {
        return res.status(409).json({ error: tickRes.reason, ...simulator.status() });
      }
      return res.json(simulator.status());
    }
    res.json(simulator.status());
  });

  app.post('/api/iot/simulate-anomaly', (req, res) => {
    if (!simulator) return res.status(503).json({ error: 'Simulator unavailable' });
    const { device_id, anomaly_type } = req.body;
    if (!device_id || !anomaly_type) {
      return res
        .status(400)
        .json({ error: 'device_id and anomaly_type are required.' });
    }
    const result = simulator.triggerAnomaly(device_id, anomaly_type);
    if (result?.blocked) {
      return res.status(409).json({ error: result.error });
    }
    if (!result) return res.status(404).json({ error: 'Device not found' });
    res.json(result);
  });

  // --- ALERTS & RULES ---
  app.get('/api/alerts', (req, res) => {
    const { status, severity } = req.query;
    const clauses = [];
    const params = [];

    if (status && status !== 'all') {
      clauses.push('a.status = ?');
      params.push(status);
    }
    if (severity && severity !== 'all') {
      clauses.push('a.severity = ?');
      params.push(severity);
    }
    const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT a.*, s.name AS site_name, d.name AS device_name, r.name AS rule_name
         FROM alerts a
         LEFT JOIN sites s ON a.site_id = s.id
         LEFT JOIN iot_devices d ON a.device_id = d.device_id
         LEFT JOIN alert_rules r ON a.rule_id = r.id
         ${whereSql}
         ORDER BY a.created_at DESC
         LIMIT 150`
      )
      .all(...params);
    res.json(rows);
  });

  app.patch('/api/alerts/:id/acknowledge', (req, res) => {
    const id = Number(req.params.id);
    const { acknowledged_by = 'Operator' } = req.body || {};
    const nowIso = new Date().toISOString();
    const info = db
      .prepare(
        `UPDATE alerts SET status = 'acknowledged', acknowledged_at = ?, acknowledged_by = ?
         WHERE id = ?`
      )
      .run(nowIso, acknowledged_by, id);

    if (info.changes === 0) return res.status(404).json({ error: 'Alert not found' });
    const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
    if (broadcast) broadcast({ type: 'alert:updated', data: updated });
    res.json(updated);
  });

  app.patch('/api/alerts/:id/resolve', (req, res) => {
    const id = Number(req.params.id);
    const nowIso = new Date().toISOString();
    const info = db
      .prepare(
        `UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE id = ?`
      )
      .run(nowIso, id);

    if (info.changes === 0) return res.status(404).json({ error: 'Alert not found' });
    const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
    if (broadcast) broadcast({ type: 'alert:updated', data: updated });
    res.json(updated);
  });

  app.get('/api/alert-rules', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM alert_rules ORDER BY id ASC')
      .all();
    res.json(rows);
  });

  app.post('/api/alert-rules', (req, res) => {
    const {
      name,
      metric,
      operator,
      threshold,
      severity = 'warning',
      cooldown_mins = 30,
      description = ''
    } = req.body;

    if (!name || !metric || !operator || threshold === undefined) {
      return res.status(400).json({ error: 'Missing required rule fields.' });
    }

    const result = db
      .prepare(
        `INSERT INTO alert_rules (name, metric, operator, threshold, severity, cooldown_mins, enabled, description)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        name,
        metric,
        operator,
        Number(threshold),
        severity,
        Number(cooldown_mins),
        description
      );

    const created = db
      .prepare('SELECT * FROM alert_rules WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  });

  app.patch('/api/alert-rules/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM alert_rules WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Rule not found' });

    const enabled =
      req.body.enabled !== undefined ? (req.body.enabled ? 1 : 0) : existing.enabled;
    const threshold =
      req.body.threshold !== undefined
        ? Number(req.body.threshold)
        : existing.threshold;
    const severity = req.body.severity || existing.severity;

    db.prepare(
      'UPDATE alert_rules SET enabled = ?, threshold = ?, severity = ? WHERE id = ?'
    ).run(enabled, threshold, severity, id);

    const updated = db.prepare('SELECT * FROM alert_rules WHERE id = ?').get(id);
    res.json(updated);
  });

  app.delete('/api/alert-rules/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM alert_rules WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  });

  app.get('/api/notifications', (_req, res) => {
    const rows = db
      .prepare(
        'SELECT * FROM alert_notifications ORDER BY sent_at DESC LIMIT 50'
      )
      .all();
    res.json(rows);
  });

  // --- MAINTENANCE TASKS ---
  app.get('/api/tasks', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT t.*, s.name AS site_name, tr.tag_id AS tree_tag, tr.common_name AS tree_name
         FROM maintenance_tasks t
         LEFT JOIN sites s ON t.site_id = s.id
         LEFT JOIN trees tr ON t.tree_id = tr.id
         ORDER BY
           CASE t.status WHEN 'pending' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
           t.due_date ASC`
      )
      .all();
    res.json(rows);
  });

  app.post('/api/tasks', (req, res) => {
    const {
      title,
      task_type = 'irrigation',
      site_id = null,
      tree_id = null,
      assigned_to = 'Field Team Alpha',
      priority = 'medium',
      due_date = new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      notes = ''
    } = req.body;

    if (!title) return res.status(400).json({ error: 'Task title is required.' });

    const result = db
      .prepare(
        `INSERT INTO maintenance_tasks (title, task_type, site_id, tree_id, assigned_to, priority, status, due_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        title,
        task_type,
        site_id ? Number(site_id) : null,
        tree_id ? Number(tree_id) : null,
        assigned_to,
        priority,
        due_date,
        notes
      );

    const created = db
      .prepare(
        `SELECT t.*, s.name AS site_name, tr.tag_id AS tree_tag, tr.common_name AS tree_name
         FROM maintenance_tasks t
         LEFT JOIN sites s ON t.site_id = s.id
         LEFT JOIN trees tr ON t.tree_id = tr.id
         WHERE t.id = ?`
      )
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  });

  app.patch('/api/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare('SELECT * FROM maintenance_tasks WHERE id = ?')
      .get(id);
    if (!existing) return res.status(404).json({ error: 'Task not found' });

    const status = req.body.status || existing.status;
    const completedAt =
      status === 'completed' ? new Date().toISOString() : null;

    db.prepare(
      `UPDATE maintenance_tasks SET status = ?, completed_at = ? WHERE id = ?`
    ).run(status, completedAt, id);

    const updated = db
      .prepare(
        `SELECT t.*, s.name AS site_name, tr.tag_id AS tree_tag, tr.common_name AS tree_name
         FROM maintenance_tasks t
         LEFT JOIN sites s ON t.site_id = s.id
         LEFT JOIN trees tr ON t.tree_id = tr.id
         WHERE t.id = ?`
      )
      .get(id);
    res.json(updated);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    db.prepare('DELETE FROM maintenance_tasks WHERE id = ?').run(
      Number(req.params.id)
    );
    res.json({ deleted: true });
  });

  // --- ANALYTICS & DATA VISUALIZATION ---
  app.get('/api/analytics', (_req, res) => {
    const speciesBreakdown = db
      .prepare(
        `SELECT common_name AS species,
          COUNT(*) AS count,
          ROUND(AVG(health_score), 1) AS avg_health,
          ROUND(SUM(carbon_sequestration_kg), 1) AS total_carbon_kg,
          ROUND(AVG(height_cm), 1) AS avg_height_cm
         FROM trees
         GROUP BY common_name
         ORDER BY total_carbon_kg DESC`
      )
      .all();

    const healthBreakdown = db
      .prepare(
        `SELECT health_status, COUNT(*) AS count FROM trees GROUP BY health_status`
      )
      .all();

    const stageBreakdown = db
      .prepare(
        `SELECT survival_stage, COUNT(*) AS count FROM trees GROUP BY survival_stage`
      )
      .all();

    const hourlyEnvTrend = db
      .prepare(
        `SELECT
          substr(recorded_at, 1, 13) || ':00:00Z' AS hour_bucket,
          ROUND(AVG(soil_moisture_pct), 1) AS soil_moisture_pct,
          ROUND(AVG(air_temp_c), 1) AS air_temp_c,
          ROUND(AVG(humidity_pct), 1) AS humidity_pct,
          ROUND(AVG(soil_ph), 2) AS soil_ph,
          ROUND(SUM(rainfall_mm), 1) AS rainfall_mm
         FROM sensor_readings
         GROUP BY substr(recorded_at, 1, 13)
         ORDER BY hour_bucket DESC
         LIMIT 48`
      )
      .all()
      .reverse();

    const siteComparison = db
      .prepare(
        `SELECT s.name AS site_name,
          COUNT(t.id) AS planted_trees,
          s.target_trees,
          ROUND(COALESCE(SUM(t.carbon_sequestration_kg), 0), 1) AS carbon_kg,
          ROUND(COALESCE(AVG(t.health_score), 0), 1) AS avg_health
         FROM sites s
         LEFT JOIN trees t ON t.site_id = s.id
         GROUP BY s.id`
      )
      .all();

    res.json({
      speciesBreakdown,
      healthBreakdown,
      stageBreakdown,
      hourlyEnvTrend,
      siteComparison
    });
  });

  // --- CSV EXPORTS ---
  app.get('/api/export/:type', (req, res) => {
    const { type } = req.params;
    let rows = [];
    let filename = `${type}-export.csv`;

    if (type === 'trees') {
      rows = db
        .prepare(
          `SELECT t.tag_id, t.common_name, t.scientific_name, s.name AS site_name,
            t.zone_label, t.planted_date, t.survival_stage, t.health_status,
            t.health_score, t.height_cm, t.trunk_diameter_cm, t.canopy_cm,
            t.carbon_sequestration_kg, t.iot_device_id
           FROM trees t LEFT JOIN sites s ON t.site_id = s.id ORDER BY t.id`
        )
        .all();
    } else if (type === 'readings') {
      rows = db
        .prepare(
          `SELECT device_id, recorded_at, soil_moisture_pct, soil_temp_c, air_temp_c,
            humidity_pct, soil_ph, light_lux, rainfall_mm, battery_pct
           FROM sensor_readings ORDER BY recorded_at DESC LIMIT 500`
        )
        .all();
    } else if (type === 'alerts') {
      rows = db
        .prepare(
          `SELECT id, device_id, metric, observed_value, threshold, severity, status, message, created_at
           FROM alerts ORDER BY created_at DESC`
        )
        .all();
    } else {
      return res.status(400).json({ error: 'Unsupported export type' });
    }

    if (rows.length === 0) {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send('');
    }

    const headers = Object.keys(rows[0]);
    const csvLines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => csvEscape(r[h])).join(','))
    ];
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvLines.join('\n'));
  });

  // --- CROP PROFILES & ADAPTIVE IRRIGATION ---
  app.get('/api/crop-profiles', (_req, res) => {
    const rows = db.prepare('SELECT * FROM crop_profiles ORDER BY id ASC').all();
    res.json(rows);
  });

  app.post('/api/crop-profiles', (req, res) => {
    const {
      name,
      category = 'Crop',
      optimal_moisture_min = 35,
      optimal_moisture_max = 65,
      optimal_temp_min = 18,
      optimal_temp_max = 32,
      base_water_liters = 2.5,
      heat_multiplier = 0.08,
      soil_drainage_factor = 1.0,
      ph_min = 5.8,
      ph_max = 7.2,
      description = ''
    } = req.body;

    if (!name) return res.status(400).json({ error: 'Profile name is required.' });

    try {
      const result = db
        .prepare(
          `INSERT INTO crop_profiles (
            name, category, optimal_moisture_min, optimal_moisture_max,
            optimal_temp_min, optimal_temp_max, base_water_liters,
            heat_multiplier, soil_drainage_factor, ph_min, ph_max, description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          name.trim(),
          category,
          Number(optimal_moisture_min),
          Number(optimal_moisture_max),
          Number(optimal_temp_min),
          Number(optimal_temp_max),
          Number(base_water_liters),
          Number(heat_multiplier),
          Number(soil_drainage_factor),
          Number(ph_min),
          Number(ph_max),
          description
        );

      const created = db
        .prepare('SELECT * FROM crop_profiles WHERE id = ?')
        .get(result.lastInsertRowid);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/crop-profiles/:id', (req, res) => {
    db.prepare('DELETE FROM crop_profiles WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  app.post('/api/irrigation/calculate', (req, res) => {
    const { crop_profile_id, moisture_pct, temperature_c, plant_count = 1 } = req.body;
    const profile = crop_profile_id
      ? db.prepare('SELECT * FROM crop_profiles WHERE id = ?').get(Number(crop_profile_id))
      : null;

    const plan = computeAdaptiveWatering({
      profile,
      moisturePct: Number(moisture_pct ?? 40),
      temperatureC: Number(temperature_c ?? 28),
      plantCount: Math.max(1, Number(plant_count || 1))
    });
    res.json(plan);
  });

  // --- LARGE FARM / NURSERY PLANT BATCH MONITOR ---
  function getFarmPlantsWithStats() {
    const plants = db
      .prepare(
        `SELECT fp.*, cp.name AS crop_name, cp.category AS crop_category,
          cp.optimal_moisture_min, cp.optimal_moisture_max, cp.optimal_temp_max,
          cp.base_water_liters, cp.heat_multiplier, cp.soil_drainage_factor,
          s.name AS site_name
         FROM farm_plants fp
         LEFT JOIN crop_profiles cp ON fp.crop_profile_id = cp.id
         LEFT JOIN sites s ON fp.site_id = s.id
         ORDER BY fp.id ASC`
      )
      .all();

    let dryCount = 0;
    let optimalCount = 0;
    let saturatedCount = 0;
    let sumMoisture = 0;

    for (const p of plants) {
      const optMin = p.optimal_moisture_min ?? 35;
      const optMax = p.optimal_moisture_max ?? 65;
      sumMoisture += p.moisture_pct;
      if (p.moisture_pct < optMin) dryCount++;
      else if (p.moisture_pct > optMax) saturatedCount++;
      else optimalCount++;
    }

    return {
      plants,
      summary: {
        total_plants: plants.length,
        dry_count: dryCount,
        optimal_count: optimalCount,
        saturated_count: saturatedCount,
        avg_moisture_pct:
          plants.length > 0 ? Number((sumMoisture / plants.length).toFixed(1)) : 0
      }
    };
  }

  app.get('/api/farm-plants', (_req, res) => {
    res.json(getFarmPlantsWithStats());
  });

  app.post('/api/farm-plants', (req, res) => {
    const {
      count = 1,
      crop_profile_id,
      site_id = 1,
      row_zone = 'Nursery Bay A',
      moisture_pct,
      temp_c = 27
    } = req.body;

    const batchCount = Math.max(1, Math.min(500, Number(count)));
    const profile = crop_profile_id
      ? db.prepare('SELECT * FROM crop_profiles WHERE id = ?').get(Number(crop_profile_id))
      : db.prepare('SELECT * FROM crop_profiles ORDER BY id ASC LIMIT 1').get();
    const devices = db.prepare('SELECT device_id FROM iot_devices ORDER BY id ASC').all();

    const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM farm_plants').get();
    let seq = maxIdRow.max_id + 1;

    const insert = db.prepare(`
      INSERT INTO farm_plants (
        plant_code, name, crop_profile_id, site_id, iot_device_id,
        row_zone, moisture_pct, temp_c, target_water_liters, last_watered_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const nowIso = new Date().toISOString();
    for (let i = 0; i < batchCount; i++) {
      const code = `FP-${String(seq).padStart(4, '0')}`;
      const m =
        moisture_pct !== undefined
          ? Number(moisture_pct)
          : Number(
            Math.max(
              14,
              Math.min(
                80,
                (profile ? profile.optimal_moisture_min : 35) - 6 + Math.random() * 34
              )
            ).toFixed(1)
          );
      const dev = devices.length > 0 ? devices[seq % devices.length].device_id : null;
      insert.run(
        code,
        `${profile ? profile.name.split(' ')[0] : 'Plant'} #${seq}`,
        profile ? profile.id : null,
        site_id ? Number(site_id) : null,
        dev,
        row_zone,
        m,
        Number(temp_c),
        profile ? profile.base_water_liters : 2.5,
        nowIso
      );
      seq++;
    }

    const payload = getFarmPlantsWithStats();
    if (broadcast) broadcast({ type: 'farm:updated', data: payload.summary });
    res.status(201).json(payload);
  });

  app.post('/api/farm-plants/resize', (req, res) => {
    const {
      target_count,
      crop_profile_id,
      site_id = 1,
      row_zone = 'Nursery Bay A'
    } = req.body;

    const desired = Math.max(0, Math.min(1000, Number(target_count)));
    const currentCount = db.prepare('SELECT COUNT(*) AS cnt FROM farm_plants').get().cnt;

    if (desired > currentCount) {
      const toAdd = desired - currentCount;
      const profile = crop_profile_id
        ? db.prepare('SELECT * FROM crop_profiles WHERE id = ?').get(Number(crop_profile_id))
        : db.prepare('SELECT * FROM crop_profiles ORDER BY id ASC LIMIT 1').get();
      const devices = db.prepare('SELECT device_id FROM iot_devices ORDER BY id ASC').all();
      const maxIdRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM farm_plants').get();
      let seq = maxIdRow.max_id + 1;

      const insert = db.prepare(`
        INSERT INTO farm_plants (
          plant_code, name, crop_profile_id, site_id, iot_device_id,
          row_zone, moisture_pct, temp_c, target_water_liters, last_watered_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const nowIso = new Date().toISOString();
      for (let i = 0; i < toAdd; i++) {
        const code = `FP-${String(seq).padStart(4, '0')}`;
        const m = Number(
          Math.max(
            15,
            Math.min(
              78,
              (profile ? profile.optimal_moisture_min : 35) - 7 + Math.random() * 35
            )
          ).toFixed(1)
        );
        const temp = Number((24 + Math.random() * 11).toFixed(1));
        const dev = devices.length > 0 ? devices[seq % devices.length].device_id : null;
        insert.run(
          code,
          `${profile ? profile.name.split(' ')[0] : 'Plant'} #${seq}`,
          profile ? profile.id : null,
          site_id ? Number(site_id) : null,
          dev,
          row_zone,
          m,
          temp,
          profile ? profile.base_water_liters : 2.5,
          nowIso
        );
        seq++;
      }
    } else if (desired < currentCount) {
      const toRemove = currentCount - desired;
      db.prepare(
        `DELETE FROM farm_plants WHERE id IN (
          SELECT id FROM farm_plants ORDER BY id DESC LIMIT ?
        )`
      ).run(toRemove);
    }

    const payload = getFarmPlantsWithStats();
    if (broadcast) broadcast({ type: 'farm:updated', data: payload.summary });
    res.json(payload);
  });

  app.delete('/api/farm-plants/:id', (req, res) => {
    db.prepare('DELETE FROM farm_plants WHERE id = ?').run(Number(req.params.id));
    const payload = getFarmPlantsWithStats();
    if (broadcast) broadcast({ type: 'farm:updated', data: payload.summary });
    res.json(payload);
  });

  app.post('/api/farm-plants/water', (req, res) => {
    const {
      plant_ids,
      only_dry = false,
      liters_per_plant,
      use_adaptive = true
    } = req.body || {};

    let targets = db
      .prepare(
        `SELECT fp.*, cp.optimal_moisture_min, cp.optimal_moisture_max, cp.optimal_temp_max,
          cp.base_water_liters, cp.heat_multiplier, cp.soil_drainage_factor, cp.name AS crop_name
         FROM farm_plants fp
         LEFT JOIN crop_profiles cp ON fp.crop_profile_id = cp.id`
      )
      .all();

    if (Array.isArray(plant_ids) && plant_ids.length > 0) {
      const idSet = new Set(plant_ids.map(Number));
      targets = targets.filter((p) => idSet.has(p.id));
    } else if (only_dry) {
      targets = targets.filter((p) => p.moisture_pct < (p.optimal_moisture_min ?? 35));
    }

    const updateStmt = db.prepare(
      `UPDATE farm_plants SET moisture_pct = ?, target_water_liters = ?, last_watered_at = ? WHERE id = ?`
    );

    const nowIso = new Date().toISOString();
    let totalLiters = 0;

    for (const p of targets) {
      let liters = liters_per_plant ? Number(liters_per_plant) : p.base_water_liters || 2.5;
      if (use_adaptive && !liters_per_plant) {
        const plan = computeAdaptiveWatering({
          profile: p.crop_name ? p : null,
          moisturePct: p.moisture_pct,
          temperatureC: p.temp_c,
          plantCount: 1
        });
        liters = Math.max(0.5, plan.water_per_plant_liters);
      }
      const boost = Math.min(35, liters * 4.5);
      const nextMoisture = Number(
        Math.min(p.optimal_moisture_max ? p.optimal_moisture_max - 2 : 72, p.moisture_pct + boost).toFixed(1)
      );
      updateStmt.run(Math.max(p.moisture_pct, nextMoisture), liters, nowIso, p.id);
      totalLiters += liters;
    }

    const payload = getFarmPlantsWithStats();
    if (broadcast) broadcast({ type: 'farm:updated', data: payload.summary });

    res.json({
      watered_count: targets.length,
      total_liters: Number(totalLiters.toFixed(2)),
      ...payload
    });
  });

  // Direct IoT Device Actuator Watering (used by UI and Python/Java IDE scripts)
  app.post('/api/iot/devices/:deviceId/water', (req, res) => {
    const device = db
      .prepare('SELECT * FROM iot_devices WHERE device_id = ?')
      .get(req.params.deviceId);
    if (!device) return res.status(404).json({ error: 'Device not found' });

    const { liters = 4.0 } = req.body || {};
    const latest = db
      .prepare(
        'SELECT * FROM sensor_readings WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 1'
      )
      .get(device.device_id);

    const prevMoisture = latest ? latest.soil_moisture_pct : 30;
    const newMoisture = Number(Math.min(76, prevMoisture + Number(liters) * 3.8).toFixed(1));

    const ingested = ingestTelemetry(
      db,
      device,
      {
        soil_moisture_pct: newMoisture,
        soil_temp_c: latest ? Math.max(15, latest.soil_temp_c - 0.8) : 23,
        air_temp_c: latest ? latest.air_temp_c : 27,
        humidity_pct: latest ? Math.min(92, latest.humidity_pct + 4) : 68,
        soil_ph: latest ? latest.soil_ph : 6.5,
        light_lux: latest ? latest.light_lux : 22000,
        rainfall_mm: 0,
        battery_pct: device.battery_pct
      },
      broadcast
    );

    // Also update any farm_plants linked to this IoT device
    db.prepare(
      `UPDATE farm_plants SET moisture_pct = ?, last_watered_at = ? WHERE iot_device_id = ?`
    ).run(newMoisture, new Date().toISOString(), device.device_id);

    res.json({
      watered: true,
      device_id: device.device_id,
      liters_applied: Number(liters),
      previous_moisture_pct: prevMoisture,
      new_moisture_pct: newMoisture,
      reading: ingested.reading
    });
  });

  // --- IN-APP PYTHON / JAVA IDE RUNNER ---
  app.get('/api/ide/templates', (_req, res) => {
    const pythonTemplate = `import os, json, urllib.request

API = os.environ["SYLVAGUARD_API_URL"]

def get_json(path):
    with urllib.request.urlopen(f"{API}{path}", timeout=5) as resp:
        return json.loads(resp.read().decode())

def post_json(path, body):
    req = urllib.request.Request(
        f"{API}{path}",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=5) as resp:
        return json.loads(resp.read().decode())

devices = get_json("/api/iot/devices")
print(f"Connected to {len(devices)} plantz IoT devices\\n")

MOISTURE_THRESHOLD = 35.0
for dev in devices:
    dev_id = dev["device_id"]
    moisture = dev.get("latest_soil_moisture") or 0
    temp = dev.get("latest_air_temp") or 26
    print(f"[{dev_id}] Moisture={moisture}% | Temp={temp}C | Status={dev['status']}")

    if moisture < MOISTURE_THRESHOLD:
        # Adaptive water calculation based on deficit & temperature
        liters = round(max(2.0, (MOISTURE_THRESHOLD - moisture) * 0.35 * (1 + max(0, temp - 28) * 0.06)), 2)
        res = post_json(f"/api/iot/devices/{dev_id}/water", {"liters": liters})
        print(f"  -> WATERED {liters}L! Moisture boosted {res['previous_moisture_pct']}% -> {res['new_moisture_pct']}%")
    else:
        print("  -> Moisture OK, no irrigation needed.")
`;

    const javaTemplate = `import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class IoTController {
    public static void main(String[] args) throws Exception {
        String api = System.getenv("SYLVAGUARD_API_URL");
        HttpClient client = HttpClient.newHttpClient();

        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create(api + "/api/iot/devices"))
            .GET()
            .build();

        String json = client.send(req, HttpResponse.BodyHandlers.ofString()).body();
        System.out.println("Connected to plantz IoT Fleet!");

        Pattern p = Pattern.compile("\\"device_id\\":\\"([^\\"]+)\\".*?\\"latest_soil_moisture\\":([0-9.]+)");
        Matcher m = p.matcher(json);

        double threshold = 35.0;
        while (m.find()) {
            String deviceId = m.group(1);
            double moisture = Double.parseDouble(m.group(2));
            System.out.printf("[%s] Current Soil Moisture = %.1f%%%n", deviceId, moisture);

            if (moisture < threshold) {
                double liters = Math.max(2.5, (threshold - moisture) * 0.4);
                String body = String.format("{\\"liters\\": %.2f}", liters);
                HttpRequest waterReq = HttpRequest.newBuilder()
                    .uri(URI.create(api + "/api/iot/devices/" + deviceId + "/water"))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
                String resp = client.send(waterReq, HttpResponse.BodyHandlers.ofString()).body();
                System.out.println("  -> Irrigated " + String.format("%.2f", liters) + "L | Response: " + resp);
            } else {
                System.out.println("  -> Moisture healthy.");
            }
        }
    }
}
`;

    res.json({ python: pythonTemplate, java: javaTemplate });
  });

  app.post('/api/ide/run', async (req, res) => {
    const { language, code } = req.body || {};
    const host = req.headers.host || '127.0.0.1:4000';
    const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
    const proto = fwdProto || req.protocol || 'http';
    const apiBaseUrl = `${proto}://${host.replace('localhost', '127.0.0.1')}`;
    const result = await executeIdeScript({
      language,
      code,
      apiBaseUrl
    });

    if (broadcast) {
      broadcast({ type: 'ide:executed', data: { language, exitCode: result.exitCode } });
    }
    res.json(result);
  });

  // --- NO-IOT PICTURE-BASED PLANT HEALTH ANALYZER ---
  app.get('/api/vision/scans', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT s.*, cp.name AS crop_name
         FROM plant_scans s
         LEFT JOIN crop_profiles cp ON s.crop_profile_id = cp.id
         ORDER BY s.scanned_at DESC
         LIMIT 25`
      )
      .all();
    res.json(rows.map((r) => ({ ...r, tips: JSON.parse(r.tips_json || '[]') })));
  });

  app.post('/api/vision/analyze', (req, res) => {
    const {
      plant_name = 'Plant Specimen',
      crop_profile_id = null,
      green_ratio,
      yellow_ratio,
      brown_ratio,
      dark_ratio = 0,
      brightness = 0.5,
      symptoms = '',
      image_preview = ''
    } = req.body || {};

    if (
      green_ratio === undefined ||
      yellow_ratio === undefined ||
      brown_ratio === undefined
    ) {
      return res.status(400).json({
        error: 'green_ratio, yellow_ratio, and brown_ratio visual metrics are required.'
      });
    }

    const profile = crop_profile_id
      ? db.prepare('SELECT * FROM crop_profiles WHERE id = ?').get(Number(crop_profile_id))
      : null;

    const analysis = analyzePlantVisuals({
      plantName: plant_name,
      profile,
      greenRatio: green_ratio,
      yellowRatio: yellow_ratio,
      brownRatio: brown_ratio,
      darkRatio: dark_ratio,
      brightness,
      symptoms
    });

    const insertRes = db
      .prepare(
        `INSERT INTO plant_scans (
          plant_name, crop_profile_id, health_score, diagnosis, status,
          green_ratio, yellow_ratio, brown_ratio, tips_json, image_preview
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        analysis.plant_name,
        profile ? profile.id : null,
        analysis.health_score,
        analysis.diagnosis,
        analysis.status,
        Number(green_ratio),
        Number(yellow_ratio),
        Number(brown_ratio),
        JSON.stringify(analysis.tips),
        image_preview.slice(0, 200000)
      );

    res.status(201).json({
      id: insertRes.lastInsertRowid,
      ...analysis,
      crop_name: profile ? profile.name : null,
      scanned_at: new Date().toISOString()
    });
  });

  // --- USER / FARM OPERATOR PROFILES ---
  app.get('/api/profiles', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.*, s.name AS preferred_site_name
         FROM user_profiles u
         LEFT JOIN sites s ON u.preferred_site_id = s.id
         ORDER BY u.is_active DESC, u.id ASC`
      )
      .all();
    res.json(rows);
  });

  app.post('/api/profiles', (req, res) => {
    const {
      name,
      role = 'Farm Operator',
      organization = 'plantz Estate',
      email = '',
      phone = '',
      preferred_site_id = null,
      avatar_color = '#10b981',
      set_active = true,
      notes = ''
    } = req.body || {};

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Profile name is required.' });
    }

    if (set_active) {
      db.prepare('UPDATE user_profiles SET is_active = 0').run();
    }

    const result = db
      .prepare(
        `INSERT INTO user_profiles (
          name, role, organization, email, phone, preferred_site_id, avatar_color, is_active, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        name.trim(),
        role,
        organization,
        email,
        phone,
        preferred_site_id ? Number(preferred_site_id) : null,
        avatar_color,
        set_active ? 1 : 0,
        notes
      );

    const created = db
      .prepare(
        `SELECT u.*, s.name AS preferred_site_name
         FROM user_profiles u LEFT JOIN sites s ON u.preferred_site_id = s.id
         WHERE u.id = ?`
      )
      .get(result.lastInsertRowid);
    res.status(201).json(created);
  });

  app.patch('/api/profiles/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM user_profiles WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Profile not found' });

    if (req.body.is_active) {
      db.prepare('UPDATE user_profiles SET is_active = 0').run();
    }

    const fields = [
      'name',
      'role',
      'organization',
      'email',
      'phone',
      'preferred_site_id',
      'avatar_color',
      'notes'
    ];
    const updates = [];
    const params = [];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        params.push(
          f === 'preferred_site_id' ? (req.body[f] ? Number(req.body[f]) : null) : req.body[f]
        );
      }
    }
    if (req.body.is_active !== undefined) {
      updates.push('is_active = ?');
      params.push(req.body.is_active ? 1 : 0);
    }

    if (updates.length > 0) {
      params.push(id);
      db.prepare(`UPDATE user_profiles SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    const updated = db
      .prepare(
        `SELECT u.*, s.name AS preferred_site_name
         FROM user_profiles u LEFT JOIN sites s ON u.preferred_site_id = s.id
         WHERE u.id = ?`
      )
      .get(id);
    res.json(updated);
  });

  app.delete('/api/profiles/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM user_profiles WHERE id = ?').run(id);
    const active = db.prepare('SELECT id FROM user_profiles WHERE is_active = 1').get();
    if (!active) {
      const first = db.prepare('SELECT id FROM user_profiles ORDER BY id ASC LIMIT 1').get();
      if (first) db.prepare('UPDATE user_profiles SET is_active = 1 WHERE id = ?').run(first.id);
    }
    res.json({ deleted: true });
  });

  // --- PERSISTENT MULTI-TAB PLANT ARRANGEMENT MAPS ---
  function serializeMapTab(row) {
    let arrangement = [];
    try {
      arrangement = JSON.parse(row.arrangement_json || '[]');
    } catch {
      arrangement = [];
    }
    return { ...row, arrangement };
  }

  app.get('/api/map-tabs', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT m.*, s.name AS site_name, s.region AS site_region
         FROM map_tabs m
         LEFT JOIN sites s ON m.site_id = s.id
         ORDER BY m.sort_order ASC, m.id ASC`
      )
      .all();
    res.json(rows.map(serializeMapTab));
  });

  app.post('/api/map-tabs', (req, res) => {
    const {
      title,
      site_id,
      layout_mode = 'grid',
      rows_count = 4,
      cols_count = 6,
      row_spacing_m = 3.0,
      col_spacing_m = 2.5,
      arrangement = [],
      notes = ''
    } = req.body || {};

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Tab title is required.' });
    }

    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM map_tabs').get().m;
    const nowIso = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO map_tabs (
          title, site_id, layout_mode, rows_count, cols_count,
          row_spacing_m, col_spacing_m, arrangement_json, notes, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        title.trim(),
        site_id ? Number(site_id) : null,
        layout_mode,
        Math.max(1, Math.min(50, Number(rows_count) || 4)),
        Math.max(1, Math.min(50, Number(cols_count) || 6)),
        Number(row_spacing_m),
        Number(col_spacing_m),
        JSON.stringify(arrangement),
        notes,
        maxOrder + 1,
        nowIso,
        nowIso
      );

    const created = db
      .prepare(
        `SELECT m.*, s.name AS site_name, s.region AS site_region
         FROM map_tabs m LEFT JOIN sites s ON m.site_id = s.id
         WHERE m.id = ?`
      )
      .get(result.lastInsertRowid);
    res.status(201).json(serializeMapTab(created));
  });

  app.patch('/api/map-tabs/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM map_tabs WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Map tab not found' });

    const updates = [];
    const params = [];
    const simpleFields = [
      'title',
      'site_id',
      'layout_mode',
      'rows_count',
      'cols_count',
      'row_spacing_m',
      'col_spacing_m',
      'notes',
      'sort_order'
    ];

    for (const f of simpleFields) {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        if (f === 'rows_count' || f === 'cols_count') {
          params.push(Math.max(1, Math.min(50, Number(req.body[f]) || 1)));
        } else {
          params.push(req.body[f]);
        }
      }
    }

    if (req.body.arrangement !== undefined) {
      updates.push('arrangement_json = ?');
      params.push(JSON.stringify(req.body.arrangement));
    }

    updates.push('updated_at = ?');
    params.push(new Date().toISOString());
    params.push(id);

    db.prepare(`UPDATE map_tabs SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const updated = db
      .prepare(
        `SELECT m.*, s.name AS site_name, s.region AS site_region
         FROM map_tabs m LEFT JOIN sites s ON m.site_id = s.id
         WHERE m.id = ?`
      )
      .get(id);
    res.json(serializeMapTab(updated));
  });

  app.delete('/api/map-tabs/:id', (req, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM map_tabs WHERE id = ?').run(id);
    res.json({ deleted: true, id });
  });

  // --- PHONE NUMBER & DIRECT DATA MESSAGE PACKET SYSTEM ---
  app.get('/api/sms/subscribers', (_req, res) => {
    const rows = db.prepare('SELECT * FROM phone_subscribers ORDER BY id ASC').all();
    res.json(rows);
  });

  app.post('/api/sms/subscribers', (req, res) => {
    const {
      label,
      phone_number,
      channel = 'sms',
      packet_format = 'compact',
      auto_alerts = true
    } = req.body || {};

    const clean = normalizePhone(phone_number);
    if (!label || !clean || clean.length < 7) {
      return res.status(400).json({ error: 'Label and valid phone_number are required.' });
    }

    try {
      const result = db
        .prepare(
          `INSERT INTO phone_subscribers (label, phone_number, channel, packet_format, auto_alerts)
           VALUES (?, ?, ?, ?, ?)`
        )
        .run(label.trim(), clean, channel, packet_format, auto_alerts ? 1 : 0);

      const created = db
        .prepare('SELECT * FROM phone_subscribers WHERE id = ?')
        .get(result.lastInsertRowid);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/sms/subscribers/:id', (req, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM phone_subscribers WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Subscriber not found' });

    const autoAlerts =
      req.body.auto_alerts !== undefined
        ? req.body.auto_alerts
          ? 1
          : 0
        : existing.auto_alerts;
    const channel = req.body.channel || existing.channel;
    const packetFormat = req.body.packet_format || existing.packet_format;

    db.prepare(
      `UPDATE phone_subscribers SET auto_alerts = ?, channel = ?, packet_format = ? WHERE id = ?`
    ).run(autoAlerts, channel, packetFormat, id);

    const updated = db.prepare('SELECT * FROM phone_subscribers WHERE id = ?').get(id);
    res.json(updated);
  });

  app.delete('/api/sms/subscribers/:id', (req, res) => {
    db.prepare('DELETE FROM phone_subscribers WHERE id = ?').run(Number(req.params.id));
    res.json({ deleted: true });
  });

  app.get('/api/sms/gateway', (_req, res) => {
    const cfg = db.prepare('SELECT * FROM sms_gateway_config WHERE id = 1').get() || {
      provider: 'native',
      webhook_url: '',
      twilio_sid: '',
      twilio_from: ''
    };
    res.json({
      provider: cfg.provider,
      webhook_url: cfg.webhook_url || '',
      twilio_sid: cfg.twilio_sid || '',
      twilio_from: cfg.twilio_from || '',
      has_twilio_token: Boolean(cfg.twilio_token || process.env.TWILIO_AUTH_TOKEN)
    });
  });

  app.put('/api/sms/gateway', (req, res) => {
    const {
      provider = 'native',
      webhook_url = '',
      twilio_sid = '',
      twilio_token,
      twilio_from = ''
    } = req.body || {};

    const existing = db.prepare('SELECT * FROM sms_gateway_config WHERE id = 1').get();
    const tokenToSave =
      twilio_token !== undefined && twilio_token !== ''
        ? twilio_token
        : existing?.twilio_token || '';

    db.prepare(
      `UPDATE sms_gateway_config
       SET provider = ?, webhook_url = ?, twilio_sid = ?, twilio_token = ?, twilio_from = ?, updated_at = ?
       WHERE id = 1`
    ).run(
      provider,
      webhook_url,
      twilio_sid,
      tokenToSave,
      twilio_from,
      new Date().toISOString()
    );

    res.json({
      provider,
      webhook_url,
      twilio_sid,
      twilio_from,
      has_twilio_token: Boolean(tokenToSave)
    });
  });

  app.post('/api/sms/preview-packet', (req, res) => {
    const {
      source_type = 'iot_device',
      device_id = null,
      site_id = null,
      custom_note = '',
      packet_format = 'compact'
    } = req.body || {};

    const packet = buildDataPacket({
      db,
      sourceType: source_type,
      deviceId: device_id,
      siteId: site_id,
      customNote: custom_note,
      packetFormat: packet_format
    });
    res.json(packet);
  });

  app.post('/api/sms/send', async (req, res) => {
    const {
      phone_number,
      recipient_label = '',
      channel = 'sms',
      packet_format = 'compact',
      source_type = 'iot_device',
      device_id = null,
      site_id = null,
      custom_note = '',
      custom_message = ''
    } = req.body || {};

    try {
      const built = buildDataPacket({
        db,
        sourceType: source_type,
        deviceId: device_id,
        siteId: site_id,
        customNote: custom_note,
        packetFormat: packet_format
      });

      const finalMsg =
        custom_message && custom_message.trim()
          ? custom_message.trim()
          : built.messagePacket;

      const dispatched = await dispatchToPhone({
        db,
        phoneNumber: phone_number,
        recipientLabel: recipient_label,
        channel,
        packetFormat: packet_format,
        messagePacket: finalMsg,
        payload: built.payload,
        broadcast
      });

      res.status(201).json(dispatched);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/sms/logs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM sms_messages ORDER BY sent_at DESC LIMIT 60')
      .all();
    res.json(rows);
  });

  // --- EMAIL USER / TELEMETRY REPORT DISPATCH ---
  app.get('/api/email/gateway', (_req, res) => {
    const cfg = db.prepare('SELECT * FROM email_gateway_config WHERE id = 1').get() || {
      provider: 'mailto',
      smtp_host: 'smtp.gmail.com',
      smtp_port: 587,
      smtp_user: '',
      from_email: ''
    };
    res.json({
      provider: cfg.provider,
      smtp_host: cfg.smtp_host || 'smtp.gmail.com',
      smtp_port: cfg.smtp_port || 587,
      smtp_user: cfg.smtp_user || '',
      from_email: cfg.from_email || '',
      has_smtp_pass: Boolean(cfg.smtp_pass || process.env.SMTP_PASS),
      has_resend_key: Boolean(cfg.resend_api_key || process.env.RESEND_API_KEY)
    });
  });

  app.put('/api/email/gateway', (req, res) => {
    const {
      provider = 'mailto',
      smtp_host = 'smtp.gmail.com',
      smtp_port = 587,
      smtp_user = '',
      smtp_pass,
      from_email = '',
      resend_api_key
    } = req.body || {};

    const existing = db.prepare('SELECT * FROM email_gateway_config WHERE id = 1').get();
    const passToSave =
      smtp_pass !== undefined && smtp_pass !== '' ? smtp_pass : existing?.smtp_pass || '';
    const resendToSave =
      resend_api_key !== undefined && resend_api_key !== ''
        ? resend_api_key
        : existing?.resend_api_key || '';

    db.prepare(
      `UPDATE email_gateway_config
       SET provider = ?, smtp_host = ?, smtp_port = ?, smtp_user = ?, smtp_pass = ?, from_email = ?, resend_api_key = ?, updated_at = ?
       WHERE id = 1`
    ).run(
      provider,
      smtp_host,
      Number(smtp_port) || 587,
      smtp_user,
      passToSave,
      from_email,
      resendToSave,
      new Date().toISOString()
    );

    res.json({
      provider,
      smtp_host,
      smtp_port: Number(smtp_port) || 587,
      smtp_user,
      from_email,
      has_smtp_pass: Boolean(passToSave),
      has_resend_key: Boolean(resendToSave)
    });
  });

  app.post('/api/email/send', async (req, res) => {
    const {
      to_email,
      recipient_name = '',
      subject = 'plantz Plantation & IoT Data Packet',
      source_type = 'iot_device',
      device_id = null,
      site_id = null,
      custom_note = '',
      packet_format = 'compact',
      custom_body = ''
    } = req.body || {};

    try {
      const built = buildDataPacket({
        db,
        sourceType: source_type,
        deviceId: device_id,
        siteId: site_id,
        customNote: custom_note,
        packetFormat: packet_format
      });

      const finalBody =
        custom_body && custom_body.trim()
          ? custom_body.trim()
          : `${built.messagePacket}\n\nStructured Telemetry Payload:\n${JSON.stringify(
              built.payload,
              null,
              2
            )}`;

      const sent = await dispatchEmail({
        db,
        toEmail: to_email,
        recipientName: recipient_name,
        subject,
        bodyText: finalBody,
        payload: built.payload,
        broadcast
      });
      res.status(201).json(sent);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/email/logs', (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM email_messages ORDER BY sent_at DESC LIMIT 60')
      .all();
    res.json(rows);
  });

  // --- BOTANICAL DATA API (GBIF + WIKIPEDIA + PLANTNET / PLANT.ID) ---
  app.get('/api/botanical/config', (_req, res) => {
    const cfg = db.prepare('SELECT * FROM botanical_config WHERE id = 1').get() || {
      provider: 'gbif_keyless'
    };
    res.json({
      provider: cfg.provider,
      has_plantnet_key: Boolean(cfg.plantnet_api_key || process.env.PLANTNET_API_KEY),
      has_plant_id_key: Boolean(cfg.plant_id_api_key || process.env.PLANT_ID_API_KEY)
    });
  });

  app.put('/api/botanical/config', (req, res) => {
    const {
      provider = 'gbif_keyless',
      plantnet_api_key,
      plant_id_api_key
    } = req.body || {};

    const existing = db.prepare('SELECT * FROM botanical_config WHERE id = 1').get();
    const pnKey =
      plantnet_api_key !== undefined && plantnet_api_key !== ''
        ? plantnet_api_key.trim()
        : existing?.plantnet_api_key || '';
    const pidKey =
      plant_id_api_key !== undefined && plant_id_api_key !== ''
        ? plant_id_api_key.trim()
        : existing?.plant_id_api_key || '';

    db.prepare(
      `UPDATE botanical_config
       SET provider = ?, plantnet_api_key = ?, plant_id_api_key = ?, updated_at = ?
       WHERE id = 1`
    ).run(provider, pnKey, pidKey, new Date().toISOString());

    res.json({
      provider,
      has_plantnet_key: Boolean(pnKey),
      has_plant_id_key: Boolean(pidKey)
    });
  });

  app.get('/api/botanical/lookup', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ error: 'Query parameter q is required.' });
    try {
      const result = await lookupBotanicalSpecies(q);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/botanical/identify', async (req, res) => {
    const { image_data_url = '', organ = 'leaf', hint_name = '' } = req.body || {};
    try {
      const identification = await identifyPlantFromImage({
        db,
        imageDataUrl: image_data_url,
        organ,
        hintName: hint_name
      });

      // Match identified species against local crop/house-plant profiles if possible
      let matchedProfile = null;
      const searchTerms = [
        identification.top_match?.scientific_name,
        ...(identification.top_match?.common_names || []),
        identification.botanical?.canonical_name,
        hint_name
      ]
        .filter(Boolean)
        .map((s) => String(s).toLowerCase());

      if (searchTerms.length > 0) {
        const profiles = db.prepare('SELECT * FROM crop_profiles').all();
        matchedProfile =
          profiles.find((p) => {
            const pname = p.name.toLowerCase();
            return searchTerms.some(
              (term) =>
                pname.includes(term.split(' ')[0]) ||
                term.includes(pname.split(' ')[0].replace(/[^a-z]/g, ''))
            );
          }) || null;
      }

      res.json({
        ...identification,
        matched_profile: matchedProfile
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Serve static frontend in production if built
  const clientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}
