import nodemailer from 'nodemailer';

export async function dispatchEmail({
  db,
  toEmail,
  recipientName = '',
  subject,
  bodyText,
  payload = {},
  broadcast = null
}) {
  const cleanEmail = String(toEmail || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('A valid recipient email address is required.');
  }

  const cfg = db.prepare('SELECT * FROM email_gateway_config WHERE id = 1').get() || {
    provider: 'mailto'
  };

  const smtpHost = cfg.smtp_host || process.env.SMTP_HOST || '';
  const smtpPort = Number(cfg.smtp_port || process.env.SMTP_PORT || 587);
  const smtpUser = cfg.smtp_user || process.env.SMTP_USER || '';
  const smtpPass = cfg.smtp_pass || process.env.SMTP_PASS || '';
  const fromEmail = cfg.from_email || process.env.FROM_EMAIL || smtpUser || 'alerts@sylvaguard.org';
  const resendKey = cfg.resend_api_key || process.env.RESEND_API_KEY || '';

  let deliveryStatus = 'queued_mailto';
  let providerResponse =
    'Stored locally (no SMTP / Resend API credentials configured). Click "Open Email App" or configure Gmail SMTP / Resend in Email Settings.';

  try {
    if (cfg.provider === 'smtp' && smtpHost && smtpUser && smtpPass) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });

      const info = await transporter.sendMail({
        from: `"SylvaGuard Forest OS" <${fromEmail}>`,
        to: cleanEmail,
        subject,
        text: bodyText,
        html: `<div style="font-family:sans-serif;background:#0f172a;color:#e2e8f0;padding:20px;border-radius:12px;">
          <h2 style="color:#34d399;margin-top:0;">SylvaGuard Telemetry & Alert Report</h2>
          <p style="color:#94a3b8;font-size:13px;">Recipient: ${recipientName || cleanEmail}</p>
          <pre style="background:#020617;color:#6ee7b7;padding:14px;border-radius:8px;white-space:pre-wrap;font-size:12px;">${bodyText.replace(/</g, '&lt;')}</pre>
        </div>`
      });

      deliveryStatus = 'sent_smtp';
      providerResponse = `SMTP Accepted (${info.messageId || 'ok'})`;
    } else if (cfg.provider === 'resend' && resendKey) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [cleanEmail],
          subject,
          text: bodyText
        })
      });
      const respText = await resp.text();
      if (resp.ok) {
        deliveryStatus = 'sent_resend';
        providerResponse = respText.slice(0, 300);
      } else {
        deliveryStatus = 'failed';
        providerResponse = `Resend HTTP ${resp.status}: ${respText.slice(0, 300)}`;
      }
    }
  } catch (err) {
    deliveryStatus = 'failed';
    providerResponse = err instanceof Error ? err.message : String(err);
  }

  const nowIso = new Date().toISOString();
  const insertRes = db
    .prepare(
      `INSERT INTO email_messages (
        to_email, recipient_name, subject, body_text, payload_json,
        delivery_status, provider_response, sent_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      cleanEmail,
      recipientName,
      subject,
      bodyText,
      JSON.stringify(payload),
      deliveryStatus,
      providerResponse,
      nowIso
    );

  const saved = db
    .prepare('SELECT * FROM email_messages WHERE id = ?')
    .get(insertRes.lastInsertRowid);

  const mailtoUri = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(bodyText)}`;

  if (broadcast) {
    broadcast({ type: 'email:dispatched', data: saved });
  }

  return {
    ...saved,
    mailto_uri: mailtoUri
  };
}
