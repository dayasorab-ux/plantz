import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createDatabase(dbPath) {
  const defaultPath = process.env.VERCEL
    ? '/tmp/plantz.db'
    : path.resolve(__dirname, '..', 'data', 'sylvaguard.db');
  const resolvedPath = dbPath || defaultPath;
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initSchema(db);
  seedIfEmpty(db);
  seedExtendedModulesIfEmpty(db);
  return db;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      ecosystem_type TEXT NOT NULL DEFAULT 'Mixed Native Forest',
      soil_type TEXT NOT NULL DEFAULT 'Loamy Clay',
      area_hectares REAL NOT NULL DEFAULT 5.0,
      target_trees INTEGER NOT NULL DEFAULT 500,
      lat REAL NOT NULL DEFAULT 12.9716,
      lng REAL NOT NULL DEFAULT 77.5946,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS iot_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      protocol TEXT NOT NULL DEFAULT 'HTTP/REST',
      api_key TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'online',
      battery_pct REAL NOT NULL DEFAULT 92.0,
      signal_rssi INTEGER NOT NULL DEFAULT -64,
      firmware_version TEXT NOT NULL DEFAULT 'v2.4.1',
      sampling_interval_sec INTEGER NOT NULL DEFAULT 15,
      map_x REAL NOT NULL DEFAULT 50.0,
      map_y REAL NOT NULL DEFAULT 50.0,
      last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tag_id TEXT NOT NULL UNIQUE,
      common_name TEXT NOT NULL,
      scientific_name TEXT NOT NULL DEFAULT '',
      species_group TEXT NOT NULL DEFAULT 'Broadleaf',
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      zone_label TEXT NOT NULL DEFAULT 'Sector A',
      map_x REAL NOT NULL DEFAULT 50.0,
      map_y REAL NOT NULL DEFAULT 50.0,
      lat REAL NOT NULL DEFAULT 12.9716,
      lng REAL NOT NULL DEFAULT 77.5946,
      planted_date TEXT NOT NULL,
      survival_stage TEXT NOT NULL DEFAULT 'Sapling',
      health_status TEXT NOT NULL DEFAULT 'healthy',
      health_score INTEGER NOT NULL DEFAULT 90,
      height_cm REAL NOT NULL DEFAULT 120.0,
      trunk_diameter_cm REAL NOT NULL DEFAULT 3.2,
      canopy_cm REAL NOT NULL DEFAULT 65.0,
      carbon_sequestration_kg REAL NOT NULL DEFAULT 12.5,
      iot_device_id TEXT REFERENCES iot_devices(device_id) ON DELETE SET NULL,
      last_watered_at TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS growth_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tree_id INTEGER NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      height_cm REAL NOT NULL,
      trunk_diameter_cm REAL NOT NULL,
      canopy_cm REAL NOT NULL DEFAULT 0,
      health_score INTEGER NOT NULL DEFAULT 90,
      observer TEXT NOT NULL DEFAULT 'Field Ranger',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sensor_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      device_id TEXT NOT NULL REFERENCES iot_devices(device_id) ON DELETE CASCADE,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      soil_moisture_pct REAL NOT NULL,
      soil_temp_c REAL NOT NULL,
      air_temp_c REAL NOT NULL,
      humidity_pct REAL NOT NULL,
      soil_ph REAL NOT NULL DEFAULT 6.5,
      light_lux REAL NOT NULL DEFAULT 24000,
      rainfall_mm REAL NOT NULL DEFAULT 0,
      battery_pct REAL NOT NULL DEFAULT 92.0
    );

    CREATE INDEX IF NOT EXISTS idx_readings_device_time
      ON sensor_readings(device_id, recorded_at DESC);
    CREATE INDEX IF NOT EXISTS idx_readings_site_time
      ON sensor_readings(site_id, recorded_at DESC);

    CREATE TABLE IF NOT EXISTS alert_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      metric TEXT NOT NULL,
      operator TEXT NOT NULL,
      threshold REAL NOT NULL,
      severity TEXT NOT NULL DEFAULT 'warning',
      cooldown_mins INTEGER NOT NULL DEFAULT 30,
      enabled INTEGER NOT NULL DEFAULT 1,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_id INTEGER REFERENCES alert_rules(id) ON DELETE SET NULL,
      device_id TEXT REFERENCES iot_devices(device_id) ON DELETE CASCADE,
      site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
      metric TEXT NOT NULL,
      observed_value REAL NOT NULL,
      threshold REAL NOT NULL,
      severity TEXT NOT NULL DEFAULT 'warning',
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      acknowledged_at TEXT,
      acknowledged_by TEXT,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS alert_notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      recipient TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'dispatched',
      payload_summary TEXT NOT NULL,
      sent_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS maintenance_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      task_type TEXT NOT NULL DEFAULT 'irrigation',
      site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
      tree_id INTEGER REFERENCES trees(id) ON DELETE SET NULL,
      assigned_to TEXT NOT NULL DEFAULT 'Field Team Alpha',
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'pending',
      due_date TEXT NOT NULL,
      completed_at TEXT,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS care_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tree_id INTEGER NOT NULL REFERENCES trees(id) ON DELETE CASCADE,
      action_type TEXT NOT NULL,
      performed_by TEXT NOT NULL DEFAULT 'Field Ranger',
      water_liters REAL DEFAULT 0,
      notes TEXT DEFAULT '',
      performed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crop_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL DEFAULT 'Crop',
      optimal_moisture_min REAL NOT NULL DEFAULT 35,
      optimal_moisture_max REAL NOT NULL DEFAULT 65,
      optimal_temp_min REAL NOT NULL DEFAULT 18,
      optimal_temp_max REAL NOT NULL DEFAULT 32,
      base_water_liters REAL NOT NULL DEFAULT 2.5,
      heat_multiplier REAL NOT NULL DEFAULT 0.08,
      soil_drainage_factor REAL NOT NULL DEFAULT 1.0,
      ph_min REAL NOT NULL DEFAULT 5.8,
      ph_max REAL NOT NULL DEFAULT 7.2,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farm_plants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plant_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      crop_profile_id INTEGER REFERENCES crop_profiles(id) ON DELETE SET NULL,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      iot_device_id TEXT REFERENCES iot_devices(device_id) ON DELETE SET NULL,
      row_zone TEXT NOT NULL DEFAULT 'Bay A',
      moisture_pct REAL NOT NULL DEFAULT 45.0,
      temp_c REAL NOT NULL DEFAULT 26.0,
      target_water_liters REAL NOT NULL DEFAULT 2.0,
      last_watered_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS plant_scans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plant_name TEXT NOT NULL DEFAULT 'Unknown Specimen',
      crop_profile_id INTEGER REFERENCES crop_profiles(id) ON DELETE SET NULL,
      health_score INTEGER NOT NULL,
      diagnosis TEXT NOT NULL,
      status TEXT NOT NULL,
      green_ratio REAL NOT NULL,
      yellow_ratio REAL NOT NULL,
      brown_ratio REAL NOT NULL,
      tips_json TEXT NOT NULL,
      image_preview TEXT DEFAULT '',
      scanned_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Farm & Plantation Manager',
      organization TEXT NOT NULL DEFAULT 'plantz Estate',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      preferred_site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      avatar_color TEXT NOT NULL DEFAULT '#10b981',
      is_active INTEGER NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS map_tabs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
      layout_mode TEXT NOT NULL DEFAULT 'grid',
      rows_count INTEGER NOT NULL DEFAULT 4,
      cols_count INTEGER NOT NULL DEFAULT 6,
      row_spacing_m REAL NOT NULL DEFAULT 3.0,
      col_spacing_m REAL NOT NULL DEFAULT 2.5,
      arrangement_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS phone_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      phone_number TEXT NOT NULL UNIQUE,
      channel TEXT NOT NULL DEFAULT 'sms',
      packet_format TEXT NOT NULL DEFAULT 'compact',
      auto_alerts INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sms_gateway_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL DEFAULT 'native',
      webhook_url TEXT DEFAULT '',
      twilio_sid TEXT DEFAULT '',
      twilio_token TEXT DEFAULT '',
      twilio_from TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sms_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone_number TEXT NOT NULL,
      recipient_label TEXT DEFAULT '',
      channel TEXT NOT NULL DEFAULT 'sms',
      packet_format TEXT NOT NULL DEFAULT 'compact',
      message_packet TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      delivery_status TEXT NOT NULL DEFAULT 'dispatched',
      provider_response TEXT DEFAULT '',
      sent_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_gateway_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL DEFAULT 'mailto',
      smtp_host TEXT DEFAULT 'smtp.gmail.com',
      smtp_port INTEGER NOT NULL DEFAULT 587,
      smtp_user TEXT DEFAULT '',
      smtp_pass TEXT DEFAULT '',
      from_email TEXT DEFAULT '',
      resend_api_key TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      recipient_name TEXT DEFAULT '',
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      delivery_status TEXT NOT NULL DEFAULT 'queued_mailto',
      provider_response TEXT DEFAULT '',
      sent_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS botanical_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL DEFAULT 'gbif_keyless',
      plantnet_api_key TEXT DEFAULT '',
      plant_id_api_key TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
}

function seedIfEmpty(db) {
  const siteCount = db.prepare('SELECT COUNT(*) AS cnt FROM sites').get().cnt;
  if (siteCount > 0) return;

  const insertSite = db.prepare(`
    INSERT INTO sites (name, region, ecosystem_type, soil_type, area_hectares, target_trees, lat, lng, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const site1 = insertSite.run(
    'Western Ghats Ridge',
    'Karnataka Highlands',
    'Tropical Semi-Evergreen',
    'Red Laterite Loam',
    14.5,
    1200,
    12.9141,
    75.7849,
    'High-biodiversity native reforestation ridge with slope stabilization sensors.'
  ).lastInsertRowid;

  const site2 = insertSite.run(
    'Cauvery Riparian Corridor',
    'Mysuru Basin',
    'Riparian Wetland Buffer',
    'Alluvial Silt Loam',
    9.2,
    850,
    12.4244,
    76.5699,
    'Watershed restoration belt protecting riverbank erosion and groundwater recharge.'
  ).lastInsertRowid;

  const site3 = insertSite.run(
    'Deccan Agroforestry Block',
    'Anantapur Dryland',
    'Dryland Silvopasture',
    'Sandy Clay Loam',
    18.0,
    1500,
    14.6819,
    77.6006,
    'Drought-resilient native timber and fruit species monitored for precision drip irrigation.'
  ).lastInsertRowid;

  const insertDevice = db.prepare(`
    INSERT INTO iot_devices (device_id, name, site_id, protocol, api_key, status, battery_pct, signal_rssi, firmware_version, sampling_interval_sec, map_x, map_y, last_seen_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nowIso = new Date().toISOString();
  const devices = [
    ['SG-NODE-01', 'Ridge North Soil & Microclimate', site1, 'HTTP/REST', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'online', 94.2, -58, 'v2.4.1', 15, 24, 28, nowIso],
    ['SG-NODE-02', 'Ridge South Canopy Node', site1, 'LoRaWAN', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'online', 87.5, -67, 'v2.4.1', 30, 72, 64, nowIso],
    ['SG-NODE-03', 'Riparian Bank Moisture A', site2, 'HTTP/REST', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'online', 91.0, -61, 'v2.4.0', 15, 34, 46, nowIso],
    ['SG-NODE-04', 'Riparian Nursery Hub', site2, 'MQTT-Bridge', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'online', 78.4, -72, 'v2.3.9', 20, 76, 35, nowIso],
    ['SG-NODE-05', 'Deccan Drip Zone West', site3, 'HTTP/REST', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'warning', 62.1, -79, 'v2.4.1', 15, 28, 58, nowIso],
    ['SG-NODE-06', 'Deccan East Weather Station', site3, 'LoRaWAN', 'sg_key_' + crypto.randomBytes(6).toString('hex'), 'online', 96.8, -54, 'v2.5.0-rc1', 15, 74, 42, nowIso]
  ];

  for (const d of devices) {
    insertDevice.run(...d);
  }

  const insertTree = db.prepare(`
    INSERT INTO trees (
      tag_id, common_name, scientific_name, species_group, site_id, zone_label,
      map_x, map_y, lat, lng, planted_date, survival_stage, health_status,
      health_score, height_cm, trunk_diameter_cm, canopy_cm, carbon_sequestration_kg,
      iot_device_id, last_watered_at, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const trees = [
    ['TR-1001', 'Indian Neem', 'Azadirachta indica', 'Medicinal Hardwood', site1, 'North Terrace', 18, 22, 12.9151, 75.7832, '2024-06-14', 'Established', 'healthy', 95, 285, 8.4, 165, 42.8, 'SG-NODE-01', '2026-11-27T07:30:00Z', 'Strong apical growth after monsoon'],
    ['TR-1002', 'Malabar Teak', 'Tectona grandis', 'Timber', site1, 'North Terrace', 30, 34, 12.9148, 75.7840, '2024-06-15', 'Established', 'healthy', 92, 340, 10.2, 180, 58.4, 'SG-NODE-01', '2026-11-27T07:45:00Z', 'Uniform canopy, zero pest signs'],
    ['TR-1003', 'Indian Rosewood', 'Dalbergia latifolia', 'Timber', site1, 'North Terrace', 42, 24, 12.9145, 75.7846, '2025-01-10', 'Sapling', 'healthy', 89, 178, 4.9, 98, 21.6, 'SG-NODE-01', '2026-11-26T16:10:00Z', 'Mulch ring refreshed'],
    ['TR-1004', 'Wild Mango', 'Mangifera indica', 'Fruit & Canopy', site1, 'South Slope', 65, 58, 12.9134, 75.7855, '2024-07-02', 'Established', 'healthy', 94, 260, 7.8, 190, 47.1, 'SG-NODE-02', '2026-11-28T06:20:00Z', 'Early flowering buds observed'],
    ['TR-1005', 'Mysore Fig', 'Ficus mysorensis', 'Keystone Native', site1, 'South Slope', 78, 70, 12.9129, 75.7861, '2023-11-18', 'Young Tree', 'healthy', 97, 410, 14.5, 260, 84.2, 'SG-NODE-02', '2026-11-25T09:00:00Z', 'High bird-nesting activity'],
    ['TR-1006', 'Sandalwood', 'Santalum album', 'Aromatic Native', site1, 'South Slope', 54, 74, 12.9132, 75.7851, '2025-07-22', 'Sapling', 'needs_attention', 74, 118, 2.8, 62, 11.4, 'SG-NODE-02', '2026-11-22T15:00:00Z', 'Needs host-plant pruning check'],

    ['TR-1007', 'Arjun Tree', 'Terminalia arjuna', 'Riparian Hardwood', site2, 'Riverbank A', 26, 42, 12.4250, 76.5691, '2024-05-11', 'Established', 'healthy', 96, 320, 9.6, 205, 54.0, 'SG-NODE-03', '2026-11-28T08:00:00Z', 'Excellent root bank stabilization'],
    ['TR-1008', 'Pongamia', 'Millettia pinnata', 'Biofuel & Nitrogen', site2, 'Riverbank A', 40, 52, 12.4247, 76.5695, '2024-05-12', 'Established', 'healthy', 91, 275, 7.9, 175, 39.5, 'SG-NODE-03', '2026-11-27T08:15:00Z', 'Healthy nitrogen nodules'],
    ['TR-1009', 'Jamun', 'Syzygium cumini', 'Fruit & Canopy', site2, 'Riverbank A', 18, 60, 12.4243, 76.5688, '2024-09-03', 'Sapling', 'healthy', 88, 195, 5.2, 120, 26.3, 'SG-NODE-03', '2026-11-27T08:30:00Z', 'Vigorous foliage'],
    ['TR-1010', 'Thorny Bamboo', 'Bambusa bambos', 'Bamboo', site2, 'Nursery Plot', 70, 30, 12.4253, 76.5706, '2024-04-20', 'Established', 'healthy', 98, 520, 6.4, 240, 72.5, 'SG-NODE-04', '2026-11-28T07:00:00Z', 'Rapid carbon uptake clump'],
    ['TR-1011', 'Rain Tree', 'Samanea saman', 'Shade Canopy', site2, 'Nursery Plot', 82, 42, 12.4249, 76.5712, '2024-04-21', 'Established', 'healthy', 93, 355, 11.1, 280, 66.8, 'SG-NODE-04', '2026-11-27T09:10:00Z', 'Broad shade crown'],
    ['TR-1012', 'Jackfruit', 'Artocarpus heterophyllus', 'Fruit & Canopy', site2, 'Nursery Plot', 62, 48, 12.4241, 76.5701, '2025-06-08', 'Sapling', 'healthy', 86, 165, 4.4, 102, 19.2, 'SG-NODE-04', '2026-11-26T17:30:00Z', 'Staked against wind'],

    ['TR-1013', 'Drumstick Moringa', 'Moringa oleifera', 'Agroforestry', site3, 'West Drip Row', 22, 52, 14.6824, 77.5998, '2025-02-14', 'Sapling', 'needs_attention', 68, 210, 4.8, 110, 17.8, 'SG-NODE-05', '2026-11-20T06:00:00Z', 'Soil moisture dipping below optimal'],
    ['TR-1014', 'Tamarind', 'Tamarindus indica', 'Dryland Hardwood', site3, 'West Drip Row', 35, 65, 14.6816, 77.6001, '2024-08-19', 'Established', 'needs_attention', 72, 228, 6.9, 145, 34.4, 'SG-NODE-05', '2026-11-20T06:15:00Z', 'Monitor drip emitter pressure'],
    ['TR-1015', 'Banyan', 'Ficus benghalensis', 'Keystone Native', site3, 'West Drip Row', 15, 72, 14.6812, 77.5994, '2023-12-01', 'Young Tree', 'healthy', 90, 385, 13.8, 250, 79.1, 'SG-NODE-05', '2026-11-24T07:00:00Z', 'Deep taproot coping well'],
    ['TR-1016', 'Amla Gooseberry', 'Phyllanthus emblica', 'Medicinal Fruit', site3, 'East Block', 68, 38, 14.6828, 77.6012, '2024-09-12', 'Sapling', 'healthy', 89, 205, 5.5, 128, 24.9, 'SG-NODE-06', '2026-11-27T06:45:00Z', 'Good fruiting vigor'],
    ['TR-1017', 'Babool Acacia', 'Vachellia nilotica', 'Dryland Native', site3, 'East Block', 80, 48, 14.6821, 77.6018, '2024-03-29', 'Established', 'healthy', 94, 310, 8.9, 185, 48.3, 'SG-NODE-06', '2026-11-26T06:30:00Z', 'Highly drought tolerant'],
    ['TR-1018', 'Custard Apple', 'Annona squamosa', 'Fruit & Canopy', site3, 'East Block', 58, 56, 14.6814, 77.6009, '2025-08-05', 'Seedling', 'critical', 48, 84, 1.9, 44, 6.2, 'SG-NODE-06', '2026-11-18T17:00:00Z', 'Leaf wilting observed; inspect root collar']
  ];

  const treeIds = [];
  for (const t of trees) {
    const res = insertTree.run(...t);
    treeIds.push({ id: res.lastInsertRowid, height: t[14], diam: t[15], canopy: t[16], score: t[13] });
  }

  // Seed growth history for first 6 trees + all trees baseline
  const insertGrowth = db.prepare(`
    INSERT INTO growth_logs (tree_id, recorded_at, height_cm, trunk_diameter_cm, canopy_cm, health_score, observer, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (let idx = 0; idx < treeIds.length; idx++) {
    const t = treeIds[idx];
    for (let m = 4; m >= 0; m--) {
      const dt = new Date(Date.now() - m * 30 * 86400000).toISOString();
      const factor = 1 - m * 0.08;
      insertGrowth.run(
        t.id,
        dt,
        Number((t.height * factor).toFixed(1)),
        Number((t.diam * factor).toFixed(2)),
        Number((t.canopy * factor).toFixed(1)),
        Math.max(40, Math.min(100, t.score - m)),
        m % 2 === 0 ? 'Arjun Rao' : 'Meera Nair',
        m === 0 ? 'Latest quarterly biometric survey' : 'Routine monthly biometric measurement'
      );
    }
  }

  // Seed 48 hours of hourly telemetry readings for all 6 IoT devices
  const insertReading = db.prepare(`
    INSERT INTO sensor_readings (
      device_id, site_id, recorded_at, soil_moisture_pct, soil_temp_c,
      air_temp_c, humidity_pct, soil_ph, light_lux, rainfall_mm, battery_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const siteBaselines = {
    [site1]: { moist: 46, temp: 24, hum: 74, ph: 6.3, rainChance: 0.16 },
    [site2]: { moist: 58, temp: 27, hum: 79, ph: 6.7, rainChance: 0.12 },
    [site3]: { moist: 24, temp: 33, hum: 44, ph: 7.2, rainChance: 0.04 }
  };

  const nowMs = Date.now();
  for (const d of devices) {
    const [devId, , siteId, , , , baseBatt] = d;
    const base = siteBaselines[siteId];
    const isDryNode = devId === 'SG-NODE-05';

    for (let h = 47; h >= 0; h--) {
      const ts = new Date(nowMs - h * 3600000);
      const hour = ts.getHours();
      const diurnal = Math.sin(((hour - 6) / 24) * 2 * Math.PI);
      const noise = (Math.sin(h * 1.7 + devId.charCodeAt(devId.length - 1)) * 0.5);

      const airTemp = Number((base.temp + diurnal * 5.5 + noise * 1.4).toFixed(1));
      const soilTemp = Number((base.temp - 2.2 + diurnal * 2.1 + noise * 0.6).toFixed(1));
      const humidity = Number(Math.max(20, Math.min(98, base.hum - diurnal * 14 + noise * 3)).toFixed(1));
      const soilMoisture = Number(
        Math.max(
          10,
          Math.min(
            90,
            (isDryNode ? 21.5 : base.moist) - (h === 0 && isDryNode ? 2.1 : 0) + Math.cos(h / 6) * 2.4 + noise * 1.5
          )
        ).toFixed(1)
      );
      const soilPh = Number((base.ph + noise * 0.15).toFixed(2));
      const lightLux =
        hour >= 6 && hour <= 18
          ? Math.round(Math.max(800, Math.sin(((hour - 6) / 12) * Math.PI) * 58000 + noise * 2500))
          : Math.round(12 + Math.abs(noise) * 15);
      const rainfall = h % 19 === 0 && base.rainChance > 0.1 ? Number((2.4 + Math.abs(noise) * 3).toFixed(1)) : 0;
      const battery = Number(Math.max(15, baseBatt - (47 - h) * 0.02).toFixed(1));

      insertReading.run(
        devId,
        siteId,
        ts.toISOString(),
        soilMoisture,
        soilTemp,
        airTemp,
        humidity,
        soilPh,
        lightLux,
        rainfall,
        battery
      );
    }
  }

  // Seed default alert rules
  const insertRule = db.prepare(`
    INSERT INTO alert_rules (name, metric, operator, threshold, severity, cooldown_mins, enabled, description)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const rule1 = insertRule.run(
    'Critical Soil Drought',
    'soil_moisture_pct',
    '<',
    22,
    'critical',
    20,
    1,
    'Immediate irrigation needed when root-zone moisture drops below 22%.'
  ).lastInsertRowid;

  const rule2 = insertRule.run(
    'Low Soil Moisture Warning',
    'soil_moisture_pct',
    '<',
    28,
    'warning',
    30,
    1,
    'Early dehydration warning for young saplings.'
  ).lastInsertRowid;

  insertRule.run(
    'Canopy Heat Stress',
    'air_temp_c',
    '>',
    38,
    'warning',
    30,
    1,
    'High evapotranspiration risk; schedule shade or misting check.'
  );

  insertRule.run(
    'Extreme Frost Risk',
    'air_temp_c',
    '<',
    4,
    'critical',
    15,
    1,
    'Frost damage threshold for tropical and subtropical saplings.'
  );

  insertRule.run(
    'Soil Acidity Imbalance',
    'soil_ph',
    '<',
    5.2,
    'warning',
    60,
    1,
    'Acidic soil stress; consider agricultural lime amendment.'
  );

  insertRule.run(
    'IoT Node Battery Low',
    'battery_pct',
    '<',
    20,
    'warning',
    120,
    1,
    'Solar panel or LiFePO4 battery maintenance required.'
  );

  // Seed initial active alerts
  const insertAlert = db.prepare(`
    INSERT INTO alerts (rule_id, device_id, site_id, metric, observed_value, threshold, severity, message, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const a1 = insertAlert.run(
    rule1,
    'SG-NODE-05',
    site3,
    'soil_moisture_pct',
    19.4,
    22,
    'critical',
    'Critical Soil Drought on SG-NODE-05 (Deccan Drip Zone West): Soil Moisture 19.4% < 22%',
    'active',
    new Date(nowMs - 18 * 60000).toISOString()
  ).lastInsertRowid;

  const a2 = insertAlert.run(
    rule2,
    'SG-NODE-02',
    site1,
    'soil_moisture_pct',
    26.8,
    28,
    'warning',
    'Low Soil Moisture Warning on SG-NODE-02 (Ridge South Canopy Node): Soil Moisture 26.8% < 28%',
    'acknowledged',
    new Date(nowMs - 110 * 60000).toISOString()
  ).lastInsertRowid;

  const insertNotif = db.prepare(`
    INSERT INTO alert_notifications (alert_id, channel, recipient, status, payload_summary, sent_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  insertNotif.run(
    a1,
    'Webhook + SMS Dispatch',
    '+91-98450-11220 (Deccan Irrigation Lead)',
    'dispatched',
    'CRITICAL: SG-NODE-05 soil moisture at 19.4%. Auto-flagged drip irrigation.',
    new Date(nowMs - 17 * 60000).toISOString()
  );

  insertNotif.run(
    a2,
    'Email Digest',
    'rangers@plantz.org',
    'dispatched',
    'WARNING: SG-NODE-02 soil moisture 26.8% on Western Ghats Ridge.',
    new Date(nowMs - 109 * 60000).toISOString()
  );

  // Seed maintenance tasks
  const insertTask = db.prepare(`
    INSERT INTO maintenance_tasks (title, task_type, site_id, tree_id, assigned_to, priority, status, due_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertTask.run(
    'Flush & test West Drip Line (SG-NODE-05)',
    'irrigation',
    site3,
    treeIds[12].id,
    'Kiran Patel',
    'high',
    'pending',
    new Date(nowMs + 86400000).toISOString().slice(0, 10),
    'Triggered by critical moisture dip below 20% in West Drip Row.'
  );

  insertTask.run(
    'Root collar inspection on Custard Apple TR-1018',
    'inspection',
    site3,
    treeIds[17].id,
    'Meera Nair',
    'high',
    'in_progress',
    new Date(nowMs + 86400000).toISOString().slice(0, 10),
    'Check for fungal rot or termite activity and apply neem cake.'
  );

  insertTask.run(
    'Prune host shade around Sandalwood TR-1006',
    'pruning',
    site1,
    treeIds[5].id,
    'Arjun Rao',
    'medium',
    'pending',
    new Date(nowMs + 3 * 86400000).toISOString().slice(0, 10),
    'Ensure balanced sunlight for sapling canopy.'
  );

  insertTask.run(
    'Quarterly biometric growth measurement - Cauvery Riparian',
    'survey',
    site2,
    null,
    'Field Team Beta',
    'low',
    'completed',
    new Date(nowMs - 2 * 86400000).toISOString().slice(0, 10),
    'All 6 tagged trees measured and logged.'
  );
}

function seedExtendedModulesIfEmpty(db) {
  const insertProfile = db.prepare(`
    INSERT OR IGNORE INTO crop_profiles (
      name, category, optimal_moisture_min, optimal_moisture_max,
      optimal_temp_min, optimal_temp_max, base_water_liters,
      heat_multiplier, soil_drainage_factor, ph_min, ph_max, description
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const profiles = [
    ['Tomato (Nursery & Row)', 'Vegetable Crop', 45, 70, 18, 30, 2.2, 0.09, 1.1, 6.0, 6.8, 'High-value fruit crop; consistent root moisture prevents blossom-end rot.'],
    ['Arabica Coffee', 'Plantation Crop', 40, 65, 15, 26, 4.5, 0.07, 1.0, 5.5, 6.5, 'Shade-grown highland perennial sensitive to dry heat spikes.'],
    ['Indian Neem Sapling', 'Forestry Tree', 25, 50, 20, 38, 5.0, 0.05, 0.9, 6.0, 7.8, 'Hardy native tree requiring moderate irrigation in establishment year.'],
    ['Malabar Teak', 'Timber Tree', 32, 58, 22, 36, 6.5, 0.06, 1.0, 6.0, 7.5, 'Deep-rooted timber species benefiting from balanced seasonal moisture.'],
    ['Sweet Basil (Greenhouse)', 'Nursery Herb', 50, 75, 18, 28, 0.8, 0.10, 1.2, 5.8, 7.0, 'Fast-transpiring nursery herb needing frequent misting in warm bays.'],
    ['Mango Graft Sapling', 'Orchard Fruit', 30, 55, 22, 36, 8.0, 0.06, 0.95, 5.5, 7.5, 'Orchard sapling; avoid waterlogging while keeping root ball hydrated.'],
    ['Moringa (Drumstick)', 'Agroforestry', 22, 48, 22, 40, 3.5, 0.05, 0.85, 6.0, 7.5, 'Drought-tolerant agroforestry crop; thrives with precision drip cycles.'],
    ['Banana (Tissue Culture)', 'Tropical Crop', 55, 80, 22, 34, 10.0, 0.09, 1.15, 5.8, 7.2, 'High water demand tropical plant sensitive to root-zone drying.'],
    // House Plants
    ['Monstera Deliciosa', 'House Plant', 35, 60, 18, 29, 0.6, 0.06, 1.05, 5.5, 7.0, 'Indoor tropical foliage; bright indirect light and allow top 3 cm soil to dry.'],
    ['Snake Plant (Sansevieria)', 'House Plant', 15, 35, 16, 32, 0.25, 0.03, 0.75, 5.5, 7.5, 'Low-maintenance indoor air purifier; sensitive to overwatering and root rot.'],
    ['Peace Lily (Spathiphyllum)', 'House Plant', 45, 70, 18, 28, 0.5, 0.07, 1.0, 5.8, 6.5, 'Indoor flowering plant; droops visibly when thirsty and recovers quickly after watering.'],
    ['Fiddle Leaf Fig (Ficus lyrata)', 'House Plant', 35, 55, 18, 28, 0.8, 0.06, 1.0, 6.0, 7.0, 'Prefers steady bright filtered light; avoid cold drafts and soggy saucers.'],
    ['Pothos (Money Plant)', 'House Plant', 30, 55, 16, 30, 0.35, 0.05, 0.95, 6.0, 6.8, 'Trailing indoor vine; thrives in moderate indirect light and well-draining potting mix.'],
    ['Areca Palm', 'House Plant', 40, 65, 18, 30, 0.9, 0.07, 1.0, 6.0, 7.0, 'Indoor palm preferring humid air; brown tips indicate dry indoor air or fluoride salts.'],
    ['Aloe Vera', 'House Plant', 12, 32, 16, 35, 0.2, 0.03, 0.7, 6.0, 7.8, 'Medicinal indoor succulent; soak thoroughly only after potting mix dries completely.'],
    ['Spider Plant (Chlorophytum)', 'House Plant', 35, 60, 15, 29, 0.35, 0.05, 0.95, 6.0, 7.0, 'Resilient indoor hanging plant; use filtered or rested water to prevent tip burn.'],
    ['Rubber Plant (Ficus elastica)', 'House Plant', 32, 55, 18, 30, 0.65, 0.05, 0.95, 6.0, 7.2, 'Broad-leaf indoor tree; wipe glossy leaves monthly to maximize photosynthesis.'],
    ['ZZ Plant (Zamioculcas)', 'House Plant', 15, 35, 16, 32, 0.25, 0.03, 0.75, 6.0, 7.0, 'Drought-hardy rhizome house plant ideal for low-light corners.'],
    ['Boston Fern (Nephrolepis)', 'House Plant', 50, 75, 16, 26, 0.55, 0.08, 1.1, 5.5, 6.8, 'Humidity-loving indoor fern; mist fronds regularly and keep soil evenly damp.'],
    ['Jade Plant (Crassula ovata)', 'House Plant', 15, 34, 15, 30, 0.2, 0.03, 0.7, 6.0, 7.5, 'Sunny windowsill succulent; plump leaves store water for 10–14 days.']
  ];

  for (const p of profiles) {
    insertProfile.run(...p);
  }

  const farmPlantCount = db.prepare('SELECT COUNT(*) AS cnt FROM farm_plants').get().cnt;
  if (farmPlantCount === 0) {
    const profiles = db.prepare('SELECT * FROM crop_profiles ORDER BY id ASC').all();
    const sites = db.prepare('SELECT id FROM sites ORDER BY id ASC').all();
    const devices = db.prepare('SELECT device_id FROM iot_devices ORDER BY id ASC').all();

    const insertPlant = db.prepare(`
      INSERT INTO farm_plants (
        plant_code, name, crop_profile_id, site_id, iot_device_id,
        row_zone, moisture_pct, temp_c, target_water_liters, last_watered_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const zones = ['Nursery Bay A', 'Nursery Bay B', 'Polyhouse 1', 'Drip Block West', 'Shade Net East'];
    const nowIso = new Date().toISOString();

    for (let i = 1; i <= 24; i++) {
      const prof = profiles[(i - 1) % profiles.length];
      const site = sites[(i - 1) % sites.length];
      const dev = devices[(i - 1) % devices.length];
      const moist = Number(
        Math.max(14, Math.min(82, prof.optimal_moisture_min - 8 + ((i * 13) % 34))).toFixed(1)
      );
      const temp = Number((23 + ((i * 7) % 14)).toFixed(1));
      const code = `FP-${String(i).padStart(4, '0')}`;
      insertPlant.run(
        code,
        `${prof.name.split(' ')[0]} #${i}`,
        prof.id,
        site ? site.id : null,
        dev ? dev.device_id : null,
        zones[(i - 1) % zones.length],
        moist,
        temp,
        prof.base_water_liters,
        nowIso
      );
    }
  }

  const userProfileCount = db.prepare('SELECT COUNT(*) AS cnt FROM user_profiles').get().cnt;
  if (userProfileCount === 0) {
    const firstSite = db.prepare('SELECT id FROM sites ORDER BY id ASC LIMIT 1').get();
    const insertUser = db.prepare(`
      INSERT INTO user_profiles (name, role, organization, email, phone, preferred_site_id, avatar_color, is_active, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run(
      'Dayashankar',
      'Lead Plantation Architect',
      'plantz Farms & Forestry',
      'dayashankar@plantz.org',
      '+91-98450-11220',
      firstSite ? firstSite.id : null,
      '#10b981',
      1,
      'Primary estate & IoT telemetry operator'
    );
    insertUser.run(
      'Meera Nair',
      'Nursery Agronomist',
      'Cauvery Agro Nursery',
      'meera@plantz.org',
      '+91-98450-22331',
      firstSite ? firstSite.id : null,
      '#0ea5e9',
      0,
      'Manages greenhouse crop profiles and sapling health'
    );
  }

  const mapTabsCount = db.prepare('SELECT COUNT(*) AS cnt FROM map_tabs').get().cnt;
  if (mapTabsCount === 0) {
    const sites = db.prepare('SELECT id, name FROM sites ORDER BY id ASC').all();
    const trees = db.prepare('SELECT * FROM trees ORDER BY id ASC').all();
    const insertTab = db.prepare(`
      INSERT INTO map_tabs (title, site_id, layout_mode, rows_count, cols_count, row_spacing_m, col_spacing_m, arrangement_json, notes, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    sites.forEach((s, idx) => {
      const siteTrees = trees.filter((t) => t.site_id === s.id);
      const rows = 3;
      const cols = 4;
      const cells = siteTrees.map((t, i) => ({
        slot_index: i,
        row: Math.floor(i / cols),
        col: i % cols,
        tree_id: t.id,
        tag_id: t.tag_id,
        label: t.common_name,
        health_status: t.health_status,
        iot_device_id: t.iot_device_id || null,
        moisture_hint: t.health_status === 'critical' ? 19 : t.health_status === 'needs_attention' ? 26 : 48
      }));

      insertTab.run(
        `${s.name.split(' ')[0]} Arrangement`,
        s.id,
        idx === 0 ? 'grid' : 'geo',
        rows,
        cols,
        3.5,
        3.0,
        JSON.stringify(cells),
        `Stored plant row/column layout for ${s.name}`,
        idx
      );
    });
  }

  db.prepare(
    `INSERT OR IGNORE INTO sms_gateway_config (id, provider) VALUES (1, 'native')`
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO email_gateway_config (id, provider) VALUES (1, 'mailto')`
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO botanical_config (id, provider) VALUES (1, 'gbif_keyless')`
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('simulator_enabled', '1')`
  ).run();

  db.prepare(
    `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('app_mode', 'demo')`
  ).run();

  const subCount = db.prepare('SELECT COUNT(*) AS cnt FROM phone_subscribers').get().cnt;
  if (subCount === 0) {
    const insertSub = db.prepare(`
      INSERT INTO phone_subscribers (label, phone_number, channel, packet_format, auto_alerts)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertSub.run('Dayashankar (Lead)', '+919845011220', 'sms', 'compact', 1);
    insertSub.run('Meera Nair (Nursery)', '+919845022331', 'whatsapp', 'compact', 1);
  }
}
