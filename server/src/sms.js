import crypto from 'node:crypto';

export function normalizePhone(raw) {
  return String(raw || '').replace(/[^\d+]/g, '').trim();
}

export function formatWhatsAppDigits(raw, defaultCountryCode = '91') {
  const clean = normalizePhone(raw);
  if (clean.startsWith('+')) return clean.slice(1);
  if (clean.length === 10 && defaultCountryCode) return `${defaultCountryCode}${clean}`;
  return clean;
}

export function buildDataPacket({
  db,
  sourceType = 'iot_device',
  deviceId = null,
  siteId = null,
  alert = null,
  customNote = '',
  packetFormat = 'compact'
}) {
  const packetId = 'PKT-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const timestamp = new Date().toISOString();

  let payload = {
    packet_id: packetId,
    source: sourceType,
    timestamp
  };

  if (alert) {
    payload = {
      ...payload,
      source: 'alert',
      severity: String(alert.severity || 'warning').toUpperCase(),
      device_id: alert.device_id,
      site: alert.site_name || `Site #${alert.site_id}`,
      metric: alert.metric,
      observed: alert.observed_value,
      threshold: alert.threshold,
      status: alert.status
    };
  } else if (sourceType === 'farm_summary') {
    const stats = db
      .prepare(
        `SELECT COUNT(*) AS total_plants,
          ROUND(AVG(moisture_pct), 1) AS avg_moisture,
          ROUND(AVG(temp_c), 1) AS avg_temp
         FROM farm_plants`
      )
      .get();
    const dry = db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM farm_plants fp
         LEFT JOIN crop_profiles cp ON fp.crop_profile_id = cp.id
         WHERE fp.moisture_pct < COALESCE(cp.optimal_moisture_min, 35)`
      )
      .get().cnt;

    payload = {
      ...payload,
      total_plants: stats.total_plants,
      avg_moisture_pct: stats.avg_moisture,
      avg_temp_c: stats.avg_temp,
      dry_plants_needing_water: dry
    };
  } else if (sourceType === 'site_summary' && siteId) {
    const site = db.prepare('SELECT * FROM sites WHERE id = ?').get(Number(siteId));
    const treeCount = db
      .prepare('SELECT COUNT(*) AS cnt FROM trees WHERE site_id = ?')
      .get(Number(siteId)).cnt;
    const latestEnv = db
      .prepare(
        `SELECT ROUND(AVG(soil_moisture_pct), 1) AS moisture, ROUND(AVG(air_temp_c), 1) AS temp
         FROM sensor_readings WHERE site_id = ?`
      )
      .get(Number(siteId));
    payload = {
      ...payload,
      site: site ? site.name : `Site #${siteId}`,
      trees: treeCount,
      avg_moisture_pct: latestEnv?.moisture ?? null,
      avg_temp_c: latestEnv?.temp ?? null
    };
  } else {
    const dev = deviceId
      ? db
          .prepare(
            `SELECT d.*, s.name AS site_name
             FROM iot_devices d LEFT JOIN sites s ON d.site_id = s.id
             WHERE d.device_id = ?`
          )
          .get(deviceId)
      : db
          .prepare(
            `SELECT d.*, s.name AS site_name
             FROM iot_devices d LEFT JOIN sites s ON d.site_id = s.id
             ORDER BY d.id ASC LIMIT 1`
          )
          .get();

    const latest = dev
      ? db
          .prepare(
            'SELECT * FROM sensor_readings WHERE device_id = ? ORDER BY recorded_at DESC LIMIT 1'
          )
          .get(dev.device_id)
      : null;

    payload = {
      ...payload,
      device_id: dev ? dev.device_id : 'NONE',
      site: dev?.site_name || 'Estate',
      status: dev ? dev.status : 'offline',
      soil_moisture_pct: latest ? latest.soil_moisture_pct : null,
      air_temp_c: latest ? latest.air_temp_c : null,
      humidity_pct: latest ? latest.humidity_pct : null,
      soil_ph: latest ? latest.soil_ph : null,
      battery_pct: dev ? dev.battery_pct : null
    };
  }

  if (customNote && customNote.trim()) {
    payload.note = customNote.trim();
  }

  let messagePacket = '';
  if (packetFormat === 'json') {
    messagePacket = JSON.stringify(payload);
  } else {
    if (payload.source === 'alert') {
      messagePacket = `[SYLVAGUARD ${payload.packet_id}] ${payload.severity} ALERT | ${payload.site} | ${payload.device_id} | ${payload.metric}=${payload.observed} (limit ${payload.threshold})${payload.note ? ` | ${payload.note}` : ''}`;
    } else if (payload.source === 'farm_summary') {
      messagePacket = `[SYLVAGUARD ${payload.packet_id}] FARM PKT | Plants:${payload.total_plants} | AvgMoist:${payload.avg_moisture_pct}% | Dry:${payload.dry_plants_needing_water} | Temp:${payload.avg_temp_c}C${payload.note ? ` | ${payload.note}` : ''}`;
    } else if (payload.source === 'site_summary') {
      messagePacket = `[SYLVAGUARD ${payload.packet_id}] SITE PKT | ${payload.site} | Trees:${payload.trees} | Moist:${payload.avg_moisture_pct ?? '-'}% | Temp:${payload.avg_temp_c ?? '-'}C${payload.note ? ` | ${payload.note}` : ''}`;
    } else {
      messagePacket = `[SYLVAGUARD ${payload.packet_id}] IOT PKT | ${payload.device_id} (${payload.site}) | Moist:${payload.soil_moisture_pct ?? '-'}% | Temp:${payload.air_temp_c ?? '-'}C | Hum:${payload.humidity_pct ?? '-'}% | pH:${payload.soil_ph ?? '-'} | Batt:${payload.battery_pct ?? '-'}%${payload.note ? ` | ${payload.note}` : ''}`;
    }
  }

  return { payload, messagePacket };
}

export async function dispatchToPhone({
  db,
  phoneNumber,
  recipientLabel = '',
  channel = 'sms',
  packetFormat = 'compact',
  messagePacket,
  payload = {},
  broadcast = null
}) {
  const cleanPhone = normalizePhone(phoneNumber);
  if (!cleanPhone || cleanPhone.length < 7) {
    throw new Error('Valid phone number (e.g., +919845011220) is required.');
  }

  const cfg = db.prepare('SELECT * FROM sms_gateway_config WHERE id = 1').get() || {
    provider: 'native'
  };

  const twilioSid = cfg.twilio_sid || process.env.TWILIO_ACCOUNT_SID || '';
  const twilioToken = cfg.twilio_token || process.env.TWILIO_AUTH_TOKEN || '';
  const twilioFrom = cfg.twilio_from || process.env.TWILIO_FROM_NUMBER || '';
  const webhookUrl = cfg.webhook_url || process.env.SMS_WEBHOOK_URL || '';

  const digitsOnly = formatWhatsAppDigits(cleanPhone);
  const ntfyTopic = `sylvaguard-${cleanPhone.replace(/\D/g, '').slice(-10)}`;

  let deliveryStatus = 'queued_native_app';
  let providerResponse =
    'Stored in SylvaGuard log only (no cellular SMS gateway configured). Use WhatsApp / Phone SMS app or configure ntfy / Fast2SMS / Twilio / Webhook.';

  try {
    if (cfg.provider === 'ntfy' || channel === 'ntfy') {
      const targetTopic = cfg.webhook_url?.trim() || ntfyTopic;
      const url = targetTopic.startsWith('http')
        ? targetTopic
        : `https://ntfy.sh/${targetTopic}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Title: `SylvaGuard Data Packet (${cleanPhone})`,
          Priority: 'high',
          Tags: 'seedling,satellite'
        },
        body: messagePacket
      });
      if (resp.ok) {
        deliveryStatus = 'sent_ntfy_push';
        providerResponse = `Delivered to phone push channel: ${url}`;
      } else {
        deliveryStatus = 'failed';
        providerResponse = `ntfy HTTP ${resp.status}`;
      }
    } else if (cfg.provider === 'fast2sms' && twilioToken) {
      const last10 = cleanPhone.replace(/\D/g, '').slice(-10);
      const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
        method: 'POST',
        headers: {
          authorization: twilioToken,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          route: 'q',
          message: messagePacket,
          language: 'english',
          flash: 0,
          numbers: last10
        })
      });
      const bodyText = await resp.text();
      if (resp.ok) {
        deliveryStatus = 'sent_fast2sms';
        providerResponse = bodyText.slice(0, 300);
      } else {
        deliveryStatus = 'failed';
        providerResponse = `Fast2SMS HTTP ${resp.status}: ${bodyText.slice(0, 300)}`;
      }
    } else if (cfg.provider === 'twilio' && twilioSid && twilioToken && twilioFrom) {
      const e164Phone = cleanPhone.startsWith('+') ? cleanPhone : `+${digitsOnly}`;
      const toValue =
        channel === 'whatsapp' && !e164Phone.startsWith('whatsapp:')
          ? `whatsapp:${e164Phone}`
          : e164Phone;
      const fromValue =
        channel === 'whatsapp' && !twilioFrom.startsWith('whatsapp:')
          ? `whatsapp:${twilioFrom}`
          : twilioFrom;

      const form = new URLSearchParams({
        To: toValue,
        From: fromValue,
        Body: messagePacket
      });
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: form.toString()
        }
      );
      const bodyText = await resp.text();
      if (resp.ok) {
        deliveryStatus = 'sent_twilio';
        providerResponse = bodyText.slice(0, 400);
      } else {
        deliveryStatus = 'failed';
        providerResponse = `Twilio HTTP ${resp.status}: ${bodyText.slice(0, 300)}`;
      }
    } else if (cfg.provider === 'webhook' && webhookUrl) {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: cleanPhone,
          recipient_label: recipientLabel,
          channel,
          packet_format: packetFormat,
          message: messagePacket,
          packet: payload
        })
      });
      const bodyText = await resp.text();
      if (resp.ok) {
        deliveryStatus = 'sent_webhook';
        providerResponse = `Webhook HTTP ${resp.status}: ${bodyText.slice(0, 300)}`;
      } else {
        deliveryStatus = 'failed';
        providerResponse = `Webhook HTTP ${resp.status}: ${bodyText.slice(0, 300)}`;
      }
    }
  } catch (err) {
    deliveryStatus = 'failed';
    providerResponse = err instanceof Error ? err.message : String(err);
  }

  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO sms_messages (
        phone_number, recipient_label, channel, packet_format,
        message_packet, payload_json, delivery_status, provider_response, sent_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanPhone,
      recipientLabel,
      channel,
      packetFormat,
      messagePacket,
      JSON.stringify(payload),
      deliveryStatus,
      providerResponse,
      nowIso
    );

  const saved = db
    .prepare('SELECT * FROM sms_messages WHERE id = ?')
    .get(res.lastInsertRowid);

  const smsUri = `sms:${cleanPhone}?body=${encodeURIComponent(messagePacket)}`;
  const whatsappUri = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(messagePacket)}`;
  const ntfyUrl = `https://ntfy.sh/${ntfyTopic}`;

  if (broadcast) {
    broadcast({ type: 'sms:dispatched', data: saved });
  }

  return {
    ...saved,
    sms_uri: smsUri,
    whatsapp_uri: whatsappUri,
    ntfy_url: ntfyUrl
  };
}
