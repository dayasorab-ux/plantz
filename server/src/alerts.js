import { buildDataPacket, dispatchToPhone } from './sms.js';
import { dispatchEmail } from './email.js';

const METRIC_LABELS = {
  soil_moisture_pct: { label: 'Soil Moisture', unit: '%' },
  soil_temp_c: { label: 'Soil Temperature', unit: '°C' },
  air_temp_c: { label: 'Air Temperature', unit: '°C' },
  humidity_pct: { label: 'Relative Humidity', unit: '%' },
  soil_ph: { label: 'Soil pH', unit: '' },
  light_lux: { label: 'Light Intensity', unit: 'lux' },
  rainfall_mm: { label: 'Rainfall', unit: 'mm' },
  battery_pct: { label: 'Node Battery', unit: '%' }
};

function compare(value, operator, threshold) {
  switch (operator) {
    case '<':
      return value < threshold;
    case '<=':
      return value <= threshold;
    case '>':
      return value > threshold;
    case '>=':
      return value >= threshold;
    default:
      return false;
  }
}

export function evaluateAlertsForReading(db, device, reading, broadcast) {
  const rules = db
    .prepare('SELECT * FROM alert_rules WHERE enabled = 1')
    .all();

  const triggered = [];

  for (const rule of rules) {
    const val = reading[rule.metric];
    if (typeof val !== 'number' || Number.isNaN(val)) continue;
    if (!compare(val, rule.operator, rule.threshold)) continue;

    // Cooldown check: avoid duplicate alert for same rule+device within cooldown_mins
    const recent = db
      .prepare(
        `SELECT id, created_at FROM alerts
         WHERE rule_id = ? AND device_id = ? AND status != 'resolved'
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(rule.id, device.device_id);

    if (recent) {
      const elapsedMins =
        (Date.now() - new Date(recent.created_at).getTime()) / 60000;
      if (elapsedMins < rule.cooldown_mins) {
        continue;
      }
    }

    const meta = METRIC_LABELS[rule.metric] || { label: rule.metric, unit: '' };
    const message = `${rule.name} on ${device.device_id} (${device.name}): ${meta.label} ${val}${meta.unit} ${rule.operator} ${rule.threshold}${meta.unit}`;
    const nowIso = new Date().toISOString();

    const res = db
      .prepare(
        `INSERT INTO alerts (
          rule_id, device_id, site_id, metric, observed_value, threshold, severity, message, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
      )
      .run(
        rule.id,
        device.device_id,
        device.site_id,
        rule.metric,
        val,
        rule.threshold,
        rule.severity,
        message,
        nowIso
      );

    const alertRow = db
      .prepare(
        `SELECT a.*, s.name AS site_name, d.name AS device_name
         FROM alerts a
         LEFT JOIN sites s ON a.site_id = s.id
         LEFT JOIN iot_devices d ON a.device_id = d.device_id
         WHERE a.id = ?`
      )
      .get(res.lastInsertRowid);

    // Log notification dispatch (Email / Webhook / SMS simulation)
    const channel =
      rule.severity === 'critical' ? 'Webhook + SMS Dispatch' : 'Email Digest';
    const recipient =
      rule.severity === 'critical'
        ? '+91-98450-11220 (On-Call Field Lead)'
        : 'rangers@sylvaguard.org';

    db.prepare(
      `INSERT INTO alert_notifications (alert_id, channel, recipient, status, payload_summary, sent_at)
       VALUES (?, ?, ?, 'dispatched', ?, ?)`
    ).run(alertRow.id, channel, recipient, message, nowIso);

    // Auto-dispatch structured alert data packet to subscribed phone numbers
    const autoSubs = db
      .prepare('SELECT * FROM phone_subscribers WHERE auto_alerts = 1')
      .all();
    for (const sub of autoSubs) {
      const { payload, messagePacket } = buildDataPacket({
        db,
        sourceType: 'alert',
        alert: alertRow,
        packetFormat: sub.packet_format || 'compact'
      });
      dispatchToPhone({
        db,
        phoneNumber: sub.phone_number,
        recipientLabel: sub.label,
        channel: sub.channel || 'sms',
        packetFormat: sub.packet_format || 'compact',
        messagePacket,
        payload,
        broadcast
      }).catch(() => {});
    }

    // Auto-email active user profiles if SMTP/Resend gateway is configured
    const emailCfg = db.prepare('SELECT provider FROM email_gateway_config WHERE id = 1').get();
    if (emailCfg && emailCfg.provider !== 'mailto') {
      const emailUsers = db
        .prepare("SELECT name, email FROM user_profiles WHERE email IS NOT NULL AND email != ''")
        .all();
      for (const eu of emailUsers) {
        const { payload, messagePacket } = buildDataPacket({
          db,
          sourceType: 'alert',
          alert: alertRow,
          packetFormat: 'compact'
        });
        dispatchEmail({
          db,
          toEmail: eu.email,
          recipientName: eu.name,
          subject: `[SylvaGuard ${String(alertRow.severity).toUpperCase()}] ${alertRow.device_id} Alert`,
          bodyText: `${messagePacket}\n\nDetails:\n${JSON.stringify(payload, null, 2)}`,
          payload,
          broadcast
        }).catch(() => {});
      }
    }

    // If critical soil moisture drop, create an auto-suggested irrigation task if none pending for site/device
    if (
      rule.metric === 'soil_moisture_pct' &&
      rule.severity === 'critical'
    ) {
      const linkedTree = db
        .prepare(
          'SELECT id, tag_id, common_name FROM trees WHERE iot_device_id = ? LIMIT 1'
        )
        .get(device.device_id);

      const existingTask = db
        .prepare(
          `SELECT id FROM maintenance_tasks
           WHERE site_id = ? AND task_type = 'irrigation' AND status IN ('pending', 'in_progress')
           LIMIT 1`
        )
        .get(device.site_id);

      if (!existingTask) {
        const dueDate = new Date(Date.now() + 86400000)
          .toISOString()
          .slice(0, 10);
        const taskRes = db
          .prepare(
            `INSERT INTO maintenance_tasks (title, task_type, site_id, tree_id, assigned_to, priority, status, due_date, notes)
             VALUES (?, 'irrigation', ?, ?, 'Field Team Alpha', 'high', 'pending', ?, ?)`
          )
          .run(
            `Auto-scheduled irrigation: ${device.name} (${val}% moisture)`,
            device.site_id,
            linkedTree ? linkedTree.id : null,
            dueDate,
            `Automatically generated from critical alert #${alertRow.id}: ${message}`
          );

        const newTask = db
          .prepare(
            `SELECT t.*, s.name AS site_name, tr.tag_id AS tree_tag
             FROM maintenance_tasks t
             LEFT JOIN sites s ON t.site_id = s.id
             LEFT JOIN trees tr ON t.tree_id = tr.id
             WHERE t.id = ?`
          )
          .get(taskRes.lastInsertRowid);

        if (broadcast) {
          broadcast({ type: 'task:new', data: newTask });
        }
      }
    }

    // Update device status to warning if critical/warning alert fires
    const newDeviceStatus = rule.severity === 'critical' ? 'warning' : device.status;
    if (newDeviceStatus !== device.status) {
      db.prepare('UPDATE iot_devices SET status = ? WHERE device_id = ?').run(
        newDeviceStatus,
        device.device_id
      );
    }

    triggered.push(alertRow);
    if (broadcast) {
      broadcast({ type: 'alert:new', data: alertRow });
    }
  }

  return triggered;
}
