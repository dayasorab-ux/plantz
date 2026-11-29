import { evaluateAlertsForReading } from './alerts.js';

export function ingestTelemetry(db, device, payload, broadcast) {
  const nowIso = payload.recorded_at || new Date().toISOString();

  const soilMoisture = Number(payload.soil_moisture_pct);
  const soilTemp = Number(
    payload.soil_temp_c !== undefined ? payload.soil_temp_c : Number(payload.air_temp_c) - 2.4
  );
  const airTemp = Number(payload.air_temp_c);
  const humidity = Number(payload.humidity_pct);
  const soilPh = Number(payload.soil_ph !== undefined ? payload.soil_ph : 6.5);
  const lightLux = Number(payload.light_lux !== undefined ? payload.light_lux : 22000);
  const rainfall = Number(payload.rainfall_mm !== undefined ? payload.rainfall_mm : 0);
  const battery = Number(
    payload.battery_pct !== undefined ? payload.battery_pct : device.battery_pct
  );
  const rssi = Number(
    payload.signal_rssi !== undefined ? payload.signal_rssi : device.signal_rssi
  );

  const insertRes = db
    .prepare(
      `INSERT INTO sensor_readings (
        device_id, site_id, recorded_at, soil_moisture_pct, soil_temp_c,
        air_temp_c, humidity_pct, soil_ph, light_lux, rainfall_mm, battery_pct
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      device.device_id,
      device.site_id,
      nowIso,
      soilMoisture,
      soilTemp,
      airTemp,
      humidity,
      soilPh,
      lightLux,
      rainfall,
      battery
    );

  // Update device heartbeat and battery
  const healthyStatus =
    soilMoisture >= 22 && airTemp <= 38 && battery >= 20 ? 'online' : 'warning';

  db.prepare(
    `UPDATE iot_devices
     SET last_seen_at = ?, battery_pct = ?, signal_rssi = ?, status = ?
     WHERE device_id = ?`
  ).run(nowIso, battery, rssi, healthyStatus, device.device_id);

  const reading = db
    .prepare(
      `SELECT r.*, d.name AS device_name, s.name AS site_name
       FROM sensor_readings r
       LEFT JOIN iot_devices d ON r.device_id = d.device_id
       LEFT JOIN sites s ON r.site_id = s.id
       WHERE r.id = ?`
    )
    .get(insertRes.lastInsertRowid);

  if (broadcast) {
    broadcast({ type: 'telemetry:new', data: reading });
  }

  const triggeredAlerts = evaluateAlertsForReading(db, device, reading, broadcast);

  return { reading, triggeredAlerts };
}
