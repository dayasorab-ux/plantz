import { ingestTelemetry } from './telemetry.js';

export function createSimulator(db, broadcast, options = {}) {
  const { serverless = false } = options;
  let timer = null;
  let intervalMs = 6000;
  const anomalyOverrides = new Map();

  function readSavedMode() {
    try {
      const modeRow = db
        .prepare("SELECT value FROM app_settings WHERE key = 'app_mode'")
        .get();
      if (modeRow && (modeRow.value === 'demo' || modeRow.value === 'normal')) {
        return modeRow.value;
      }
      const simRow = db
        .prepare("SELECT value FROM app_settings WHERE key = 'simulator_enabled'")
        .get();
      if (simRow && simRow.value === '0') {
        return 'normal';
      }
    } catch {
      // ignore
    }
    return 'demo';
  }

  let mode = readSavedMode();
  let running = mode === 'demo';

  function generateReadingForDevice(device) {
    const latest = db
      .prepare(
        `SELECT * FROM sensor_readings WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 1`
      )
      .get(device.device_id);

    const hour = new Date().getHours();
    const isDay = hour >= 6 && hour <= 18;

    let soilMoisture = latest ? latest.soil_moisture_pct : 42;
    let airTemp = latest ? latest.air_temp_c : 27;
    let soilTemp = latest ? latest.soil_temp_c : 24;
    let humidity = latest ? latest.humidity_pct : 68;
    let soilPh = latest ? latest.soil_ph : 6.5;
    let lightLux = isDay ? 34000 : 18;
    let rainfall = 0;
    let battery = latest ? latest.battery_pct : device.battery_pct;

    // Gentle realistic random walk
    soilMoisture = Number(
      Math.max(12, Math.min(88, soilMoisture + (Math.random() - 0.52) * 1.1)).toFixed(1)
    );
    airTemp = Number(
      Math.max(8, Math.min(44, airTemp + (Math.random() - 0.5) * 0.8)).toFixed(1)
    );
    soilTemp = Number((airTemp - 2.3 + (Math.random() - 0.5) * 0.4).toFixed(1));
    humidity = Number(
      Math.max(22, Math.min(96, humidity + (Math.random() - 0.5) * 1.8)).toFixed(1)
    );
    soilPh = Number(
      Math.max(4.5, Math.min(8.2, soilPh + (Math.random() - 0.5) * 0.06)).toFixed(2)
    );
    lightLux = isDay
      ? Math.round(Math.max(1500, 32000 + (Math.random() - 0.5) * 6000))
      : Math.round(10 + Math.random() * 18);
    if (Math.random() < 0.05) {
      rainfall = Number((0.4 + Math.random() * 2.2).toFixed(1));
      soilMoisture = Number(Math.min(88, soilMoisture + 2.5).toFixed(1));
    }
    battery = Number(Math.max(10, battery - 0.01 + (isDay ? 0.015 : 0)).toFixed(1));

    // Apply any injected anomaly override
    const override = anomalyOverrides.get(device.device_id);
    if (override) {
      if (override.type === 'drought') {
        soilMoisture = Number((14 + Math.random() * 5).toFixed(1));
        humidity = Number((25 + Math.random() * 6).toFixed(1));
      } else if (override.type === 'heatwave') {
        airTemp = Number((40.5 + Math.random() * 3).toFixed(1));
        soilTemp = Number((35 + Math.random() * 2).toFixed(1));
      } else if (override.type === 'frost') {
        airTemp = Number((1.5 + Math.random() * 1.8).toFixed(1));
        soilTemp = Number((3.8 + Math.random() * 1.2).toFixed(1));
      } else if (override.type === 'acid_rain') {
        soilPh = Number((4.6 + Math.random() * 0.4).toFixed(2));
        rainfall = 6.8;
      } else if (override.type === 'low_battery') {
        battery = Number((12 + Math.random() * 5).toFixed(1));
      } else if (override.type === 'recovery') {
        soilMoisture = 48.5;
        airTemp = 26.2;
        soilTemp = 23.8;
        humidity = 71.0;
        soilPh = 6.6;
        battery = 94.0;
      }
      override.ticksLeft -= 1;
      if (override.ticksLeft <= 0) {
        anomalyOverrides.delete(device.device_id);
      }
    }

    return {
      soil_moisture_pct: soilMoisture,
      soil_temp_c: soilTemp,
      air_temp_c: airTemp,
      humidity_pct: humidity,
      soil_ph: soilPh,
      light_lux: lightLux,
      rainfall_mm: rainfall,
      battery_pct: battery,
      signal_rssi: Math.round(-55 - Math.random() * 22)
    };
  }

  function tick() {
    if (mode !== 'demo' || !running) {
      return { skipped: true, reason: 'Normal mode active (simulation disabled).' };
    }
    const devices = db.prepare("SELECT * FROM iot_devices WHERE status != 'offline'").all();
    if (devices.length === 0) return { skipped: false, emitted: 0 };

    // Emit readings for 2 devices per tick so the live feed feels lively without flooding DB
    const count = Math.min(2, devices.length);
    const startIdx = Math.floor(Math.random() * devices.length);
    for (let i = 0; i < count; i++) {
      const dev = devices[(startIdx + i) % devices.length];
      const payload = generateReadingForDevice(dev);
      ingestTelemetry(db, dev, payload, broadcast);
    }
    return { skipped: false, emitted: count };
  }

  function persistSetting(nextMode, enabled) {
    try {
      db.prepare(
        `INSERT INTO app_settings (key, value) VALUES ('app_mode', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(nextMode);
      db.prepare(
        `INSERT INTO app_settings (key, value) VALUES ('simulator_enabled', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(enabled ? '1' : '0');
    } catch {
      // ignore
    }
  }

  function status() {
    return {
      mode,
      running,
      serverless,
      intervalMs,
      activeOverrides: Array.from(anomalyOverrides.entries()).map(([id, val]) => ({
        device_id: id,
        type: val.type
      }))
    };
  }

  function start(customIntervalMs) {
    if (customIntervalMs && customIntervalMs >= 2000) {
      intervalMs = customIntervalMs;
    }
    mode = 'demo';
    running = true;
    persistSetting('demo', true);
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (!serverless) {
      timer = setInterval(tick, intervalMs);
    }
    const st = status();
    if (broadcast) broadcast({ type: 'simulator:status', data: st });
    return st;
  }

  function stop() {
    mode = 'normal';
    running = false;
    anomalyOverrides.clear();
    persistSetting('normal', false);
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    const st = status();
    if (broadcast) broadcast({ type: 'simulator:status', data: st });
    return st;
  }

  function setMode(nextMode) {
    if (nextMode === 'normal') return stop();
    if (nextMode === 'demo') return start(intervalMs);
    return status();
  }

  function toggle() {
    return running ? stop() : start();
  }

  function triggerAnomaly(deviceId, anomalyType) {
    if (mode !== 'demo' || !running) {
      return {
        blocked: true,
        error: 'Simulation is turned off in Normal Mode. Switch to Demo Mode to simulate anomalies.'
      };
    }
    const device = db
      .prepare('SELECT * FROM iot_devices WHERE device_id = ?')
      .get(deviceId);
    if (!device) return null;

    anomalyOverrides.set(deviceId, { type: anomalyType, ticksLeft: 1 });
    const payload = generateReadingForDevice(device);
    return ingestTelemetry(db, device, payload, broadcast);
  }

  // Respect saved mode / simulation preference across restarts
  if (mode === 'demo' && running && !serverless) {
    timer = setInterval(tick, intervalMs);
  }

  return {
    start,
    stop,
    setMode,
    toggle,
    tick,
    triggerAnomaly,
    status
  };
}
