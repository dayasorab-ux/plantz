import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Send,
  Plus,
  Trash2,
  Settings,
  MessageSquare,
  CheckCircle2,
  ExternalLink,
  Radio,
  Copy,
  Check,
  Bell,
  AlertTriangle,
  Mail
} from 'lucide-react';
import { api } from '../api';
import type {
  EmailGatewayConfig,
  EmailMessageLog,
  IoTDevice,
  PhoneSubscriber,
  Site,
  SmsGatewayConfig,
  SmsMessageLog,
  UserProfile
} from '../types';

interface PhoneMessagingViewProps {
  devices: IoTDevice[];
  sites: Site[];
  userProfiles: UserProfile[];
}

function toWhatsAppDigits(raw: string, defaultCc = '91') {
  const clean = raw.replace(/[^\d+]/g, '');
  if (clean.startsWith('+')) return clean.slice(1);
  if (clean.length === 10) return `${defaultCc}${clean}`;
  return clean;
}

export const PhoneMessagingView: React.FC<PhoneMessagingViewProps> = ({
  devices,
  sites,
  userProfiles
}) => {
  const [mode, setMode] = useState<'phone' | 'email'>('phone');
  const [subscribers, setSubscribers] = useState<PhoneSubscriber[]>([]);
  const [gateway, setGateway] = useState<SmsGatewayConfig | null>(null);
  const [logs, setLogs] = useState<SmsMessageLog[]>([]);

  // Email state
  const [emailGateway, setEmailGateway] = useState<EmailGatewayConfig | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailMessageLog[]>([]);
  const [toEmail, setToEmail] = useState('dayashankar@gmail.com');
  const [emailRecipientName, setEmailRecipientName] = useState('Dayashankar');
  const [emailSubject, setEmailSubject] = useState('SylvaGuard Plantation & IoT Report');
  const [showEmailSettings, setShowEmailSettings] = useState(false);
  const [emailProvider, setEmailProvider] = useState<'mailto' | 'smtp' | 'resend'>('mailto');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [resendKey, setResendKey] = useState('');

  // Composer state
  const [phoneNumber, setPhoneNumber] = useState('+919845011220');
  const [recipientLabel, setRecipientLabel] = useState('Field Lead');
  const [sourceType, setSourceType] = useState<'iot_device' | 'farm_summary' | 'site_summary'>(
    'iot_device'
  );
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    devices[0]?.device_id || ''
  );
  const [selectedSiteId, setSelectedSiteId] = useState<number>(sites[0]?.id || 1);
  const [packetFormat, setPacketFormat] = useState<'compact' | 'json'>('compact');
  const [customNote, setCustomNote] = useState('');
  const [previewPacket, setPreviewPacket] = useState('');
  const [channel, setChannel] = useState<'sms' | 'whatsapp' | 'webhook' | 'ntfy'>('sms');
  const [lastDispatched, setLastDispatched] = useState<SmsMessageLog | null>(null);
  const [copied, setCopied] = useState(false);

  // Add subscriber state
  const [subLabel, setSubLabel] = useState('');
  const [subPhone, setSubPhone] = useState('');
  const [subChannel, setSubChannel] = useState<'sms' | 'whatsapp' | 'ntfy'>('sms');

  // Gateway config UI state
  const [showGateway, setShowGateway] = useState(false);
  const [gwProvider, setGwProvider] = useState<
    'native' | 'ntfy' | 'fast2sms' | 'twilio' | 'webhook'
  >('native');
  const [gwWebhook, setGwWebhook] = useState('');
  const [gwSid, setGwSid] = useState('');
  const [gwToken, setGwToken] = useState('');
  const [gwFrom, setGwFrom] = useState('');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  const loadData = async () => {
    const [subs, gw, msgLogs, egw, eLogs] = await Promise.all([
      api.getPhoneSubscribers(),
      api.getSmsGateway(),
      api.getSmsLogs(),
      api.getEmailGateway(),
      api.getEmailLogs()
    ]);
    setSubscribers(subs);
    setGateway(gw);
    setLogs(msgLogs);
    setGwProvider(gw.provider);
    setGwWebhook(gw.webhook_url);
    setGwSid(gw.twilio_sid);
    setGwFrom(gw.twilio_from);

    setEmailGateway(egw);
    setEmailLogs(eLogs);
    setEmailProvider(egw.provider);
    setSmtpHost(egw.smtp_host);
    setSmtpPort(String(egw.smtp_port));
    setSmtpUser(egw.smtp_user);
    setFromEmail(egw.from_email);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedDeviceId && devices.length > 0) {
      setSelectedDeviceId(devices[0].device_id);
    }
  }, [devices, selectedDeviceId]);

  useEffect(() => {
    const activeProfile = userProfiles.find((p) => p.is_active);
    if (activeProfile?.phone) {
      setPhoneNumber(activeProfile.phone);
      setRecipientLabel(activeProfile.name);
    }
    if (activeProfile?.email) {
      setToEmail(activeProfile.email);
      setEmailRecipientName(activeProfile.name);
    }
  }, [userProfiles]);

  useEffect(() => {
    api
      .previewSmsPacket({
        source_type: sourceType,
        device_id: selectedDeviceId || null,
        site_id: selectedSiteId,
        custom_note: customNote,
        packet_format: packetFormat
      })
      .then((res) => setPreviewPacket(res.messagePacket))
      .catch(() => {});
  }, [sourceType, selectedDeviceId, selectedSiteId, customNote, packetFormat]);

  const dispatchWithChannel = async (overrideChannel?: 'sms' | 'whatsapp' | 'webhook' | 'ntfy') => {
    setSending(true);
    setBanner(null);
    const chosenChannel = overrideChannel || channel;
    try {
      const sent = await api.sendSmsPacket({
        phone_number: phoneNumber,
        recipient_label: recipientLabel,
        channel: chosenChannel,
        packet_format: packetFormat,
        source_type: sourceType,
        device_id: selectedDeviceId || null,
        site_id: selectedSiteId,
        custom_note: customNote,
        custom_message: previewPacket
      });
      setLastDispatched(sent);
      if (sent.delivery_status.startsWith('sent_')) {
        setBanner({
          kind: 'ok',
          text: `Delivered to ${sent.phone_number} via ${sent.delivery_status.replace('sent_', '').toUpperCase()}! (${sent.provider_response})`
        });
      } else if (sent.delivery_status === 'failed') {
        setBanner({
          kind: 'warn',
          text: `Gateway delivery failed: ${sent.provider_response}`
        });
      } else {
        setBanner({
          kind: 'warn',
          text: `Packet saved in log for ${sent.phone_number}, NOT yet sent to cellular SMS because no SMS carrier API key is configured. Tap "Send via WhatsApp", "Instant Phone Push (ntfy)", or configure Fast2SMS/Twilio.`
        });
      }
      api.getSmsLogs().then(setLogs);
    } catch (err) {
      setBanner({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Failed to send packet.'
      });
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchWithChannel();
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setBanner(null);
    try {
      const sent = await api.sendEmail({
        to_email: toEmail,
        recipient_name: emailRecipientName,
        subject: emailSubject,
        source_type: sourceType,
        device_id: selectedDeviceId || null,
        site_id: selectedSiteId,
        custom_note: customNote,
        packet_format: packetFormat,
        custom_body: previewPacket
      });

      if (sent.delivery_status.startsWith('sent_')) {
        setBanner({
          kind: 'ok',
          text: `Email delivered to ${sent.to_email} (${sent.provider_response})`
        });
      } else if (sent.delivery_status === 'failed') {
        setBanner({
          kind: 'warn',
          text: `Email delivery failed: ${sent.provider_response}`
        });
      } else {
        setBanner({
          kind: 'warn',
          text: `Email logged for ${sent.to_email}. Click "Open Email App" to send immediately from your mail client, or configure Gmail SMTP / Resend in Email Settings.`
        });
      }
      api.getEmailLogs().then(setEmailLogs);
    } catch (err) {
      setBanner({
        kind: 'warn',
        text: err instanceof Error ? err.message : 'Failed to send email.'
      });
    } finally {
      setSending(false);
    }
  };

  const handleSaveEmailGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.saveEmailGateway({
      provider: emailProvider,
      smtp_host: smtpHost,
      smtp_port: Number(smtpPort),
      smtp_user: smtpUser,
      smtp_pass: smtpPass,
      from_email: fromEmail || smtpUser,
      resend_api_key: resendKey
    });
    setShowEmailSettings(false);
    setBanner({
      kind: 'ok',
      text: `Saved Email delivery mode: ${emailProvider.toUpperCase()}.`
    });
    loadData();
  };

  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPhoneSubscriber({
      label: subLabel,
      phone_number: subPhone,
      channel: subChannel,
      packet_format: 'compact',
      auto_alerts: true
    });
    setSubLabel('');
    setSubPhone('');
    loadData();
  };

  const handleToggleAuto = async (sub: PhoneSubscriber) => {
    await api.updatePhoneSubscriber(sub.id, { auto_alerts: !sub.auto_alerts });
    loadData();
  };

  const handleDeleteSub = async (id: number) => {
    await api.deletePhoneSubscriber(id);
    loadData();
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.saveSmsGateway({
      provider: gwProvider,
      webhook_url: gwWebhook,
      twilio_sid: gwSid,
      twilio_token: gwToken,
      twilio_from: gwFrom
    });
    setShowGateway(false);
    setBanner({
      kind: 'ok',
      text: `Saved SMS gateway mode: ${gwProvider.toUpperCase()}.`
    });
    loadData();
  };

  const cleanDigits = phoneNumber.replace(/[^\d+]/g, '');
  const waDigits = toWhatsAppDigits(phoneNumber);
  const last10 = cleanDigits.replace(/\D/g, '').slice(-10) || 'sylvaguard';
  const ntfyTopicUrl = `https://ntfy.sh/sylvaguard-${last10}`;
  const smsHref = `sms:${cleanDigits}?body=${encodeURIComponent(previewPacket)}`;
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(previewPacket)}`;
  const mailtoHref = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(
    emailSubject
  )}&body=${encodeURIComponent(previewPacket)}`;

  return (
    <div className="space-y-6">
      {/* Header + Phone / Email Mode Switcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
            {mode === 'phone' ? <Smartphone className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              Phone Data Packets & User Email Dispatch
            </h2>
            <p className="text-xs text-slate-400">
              Send live IoT/farm telemetry packets directly to any phone number or user email address.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
            <button
              onClick={() => setMode('phone')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                mode === 'phone'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" /> Phone & SMS
            </button>
            <button
              onClick={() => setMode('email')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                mode === 'email'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" /> Send Email
            </button>
          </div>

          {mode === 'phone' ? (
            <button
              onClick={() => setShowGateway(!showGateway)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200"
            >
              <Settings className="w-4 h-4 text-sky-400" />
              SMS: <span className="uppercase text-emerald-400">{gateway?.provider || 'native'}</span>
            </button>
          ) : (
            <button
              onClick={() => setShowEmailSettings(!showEmailSettings)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200"
            >
              <Settings className="w-4 h-4 text-sky-400" />
              Email:{' '}
              <span className="uppercase text-sky-400">{emailGateway?.provider || 'mailto'}</span>
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs ${
            banner.kind === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            {banner.text}
          </span>
          <button onClick={() => setBanner(null)} className="opacity-75 hover:opacity-100 ml-3">
            Dismiss
          </button>
        </div>
      )}

      {mode === 'email' ? (
        <div className="space-y-6">
          {showEmailSettings && (
            <form
              onSubmit={handleSaveEmailGateway}
              className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-white">
                Email Delivery Settings (Gmail SMTP / Resend / Mailto)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Email Provider</label>
                  <select
                    value={emailProvider}
                    onChange={(e) =>
                      setEmailProvider(e.target.value as 'mailto' | 'smtp' | 'resend')
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="mailto">Default Mail App (mailto:) + Log</option>
                    <option value="smtp">SMTP (Gmail App Password / Custom)</option>
                    <option value="resend">Resend Cloud Email API</option>
                  </select>
                </div>

                {emailProvider === 'smtp' && (
                  <>
                    <div>
                      <label className="text-xs text-slate-400">SMTP Host</label>
                      <input
                        value={smtpHost}
                        onChange={(e) => setSmtpHost(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">SMTP Port</label>
                      <input
                        value={smtpPort}
                        onChange={(e) => setSmtpPort(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">SMTP Username / Email</label>
                      <input
                        value={smtpUser}
                        onChange={(e) => setSmtpUser(e.target.value)}
                        placeholder="you@gmail.com"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">
                        SMTP Password / App Password {emailGateway?.has_smtp_pass ? '(saved)' : ''}
                      </label>
                      <input
                        type="password"
                        value={smtpPass}
                        onChange={(e) => setSmtpPass(e.target.value)}
                        placeholder="16-char Gmail App Password"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">From Email</label>
                      <input
                        value={fromEmail}
                        onChange={(e) => setFromEmail(e.target.value)}
                        placeholder="alerts@sylvaguard.org"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </>
                )}

                {emailProvider === 'resend' && (
                  <>
                    <div>
                      <label className="text-xs text-slate-400">From Email</label>
                      <input
                        value={fromEmail}
                        onChange={(e) => setFromEmail(e.target.value)}
                        placeholder="SylvaGuard <onboarding@resend.dev>"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">
                        Resend API Key {emailGateway?.has_resend_key ? '(saved)' : ''}
                      </label>
                      <input
                        type="password"
                        value={resendKey}
                        onChange={(e) => setResendKey(e.target.value)}
                        placeholder="re_xxxxxxxxx"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmailSettings(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                >
                  Close
                </button>
                <button className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white">
                  Save Email Settings
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSendEmail}
              className="rounded-2xl border border-sky-500/25 bg-slate-900/70 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Mail className="w-4 h-4 text-sky-400" />
                Send Data Report / Alert Email to User
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Recipient Email *</label>
                  <input
                    required
                    type="email"
                    value={toEmail}
                    onChange={(e) => setToEmail(e.target.value)}
                    placeholder="user@gmail.com"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Pick From Operator Profiles</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const prof = userProfiles.find((p) => String(p.id) === e.target.value);
                      if (prof && prof.email) {
                        setToEmail(prof.email);
                        setEmailRecipientName(prof.name);
                      }
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="">Choose profile email...</option>
                    {userProfiles
                      .filter((p) => p.email)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.email})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">Email Subject</label>
                <input
                  required
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Attach Live Data</label>
                  <select
                    value={sourceType}
                    onChange={(e) =>
                      setSourceType(
                        e.target.value as 'iot_device' | 'farm_summary' | 'site_summary'
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="iot_device">Live IoT Node Data</option>
                    <option value="farm_summary">Nursery & Farm Summary</option>
                    <option value="site_summary">Plantation Site Summary</option>
                  </select>
                </div>
                {sourceType === 'iot_device' && (
                  <div>
                    <label className="text-xs text-slate-400">IoT Node</label>
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => setSelectedDeviceId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      {devices.map((d) => (
                        <option key={d.device_id} value={d.device_id}>
                          {d.device_id}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label className="text-xs text-slate-400">Format</label>
                  <select
                    value={packetFormat}
                    onChange={(e) => setPacketFormat(e.target.value as 'compact' | 'json')}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="compact">Compact Report</option>
                    <option value="json">JSON Telemetry</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">Email Body & Telemetry Data</label>
                <textarea
                  rows={4}
                  value={previewPacket}
                  onChange={(e) => setPreviewPacket(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-emerald-300"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 px-4 py-2.5 text-xs font-bold text-white transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Sending...' : 'Send Email via Server'}
                </button>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 px-3.5 py-2.5 text-xs font-semibold text-sky-200 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Email App (mailto:)
                </a>
              </div>
            </form>

            {/* Email Dispatch History */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-sm font-bold text-white mb-3">Sent Email History</h3>
              {emailLogs.length === 0 ? (
                <p className="text-xs text-slate-500">No emails dispatched yet.</p>
              ) : (
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                  {emailLogs.map((el) => (
                    <div
                      key={el.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white truncate">
                          To: <span className="text-sky-300">{el.to_email}</span>
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] uppercase ${
                            el.delivery_status.startsWith('sent_')
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : el.delivery_status === 'failed'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {el.delivery_status}
                        </span>
                      </div>
                      <div className="font-medium text-slate-300">{el.subject}</div>
                      <pre className="whitespace-pre-wrap font-mono text-[11px] text-emerald-200 bg-slate-900/80 rounded-lg p-2">
                        {el.body_text}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Honest Gateway Notice */}
          {gateway?.provider === 'native' && !banner && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong>Why cellular SMS won&apos;t arrive automatically yet:</strong> No SMS carrier API key is set on this server. To receive messages on your phone right now for free, either click{' '}
                <strong>Send via WhatsApp</strong>, click <strong>Instant Phone Push (ntfy)</strong> and open{' '}
                <a
                  href={ntfyTopicUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="underline text-sky-300"
                >
                  {ntfyTopicUrl}
                </a>{' '}
                on your mobile, or configure <strong>Fast2SMS / Twilio / GSM Webhook</strong> in SMS Settings.
              </div>
            </div>
          )}

          {/* Gateway Configuration */}
          {showGateway && (
            <form
              onSubmit={handleSaveGateway}
              className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">Configure Phone Delivery Gateway</h3>
                <span className="text-[11px] text-slate-400">
                  Choose how automated alerts & server packets reach your phone
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Delivery Mode</label>
                  <select
                    value={gwProvider}
                    onChange={(e) =>
                      setGwProvider(
                        e.target.value as 'native' | 'ntfy' | 'fast2sms' | 'twilio' | 'webhook'
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                  >
                    <option value="native">Manual WhatsApp / Phone SMS + Local Log</option>
                    <option value="ntfy">ntfy.sh Free Instant Phone Push (No API Key)</option>
                    <option value="fast2sms">Fast2SMS (India Cellular SMS API)</option>
                    <option value="twilio">Twilio Cloud SMS / WhatsApp API</option>
                    <option value="webhook">Custom SMS / SIM800L GSM Webhook</option>
                  </select>
                </div>

                {gwProvider === 'ntfy' && (
                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400">
                      ntfy Topic Name (default: sylvaguard-{last10})
                    </label>
                    <input
                      value={gwWebhook}
                      onChange={(e) => setGwWebhook(e.target.value)}
                      placeholder={`sylvaguard-${last10}`}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                {gwProvider === 'fast2sms' && (
                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400">Fast2SMS API Key</label>
                    <input
                      type="password"
                      value={gwToken}
                      onChange={(e) => setGwToken(e.target.value)}
                      placeholder="Enter your Fast2SMS API authorization key"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                {gwProvider === 'webhook' && (
                  <div className="md:col-span-2">
                    <label className="text-xs text-slate-400">
                      Webhook URL (POST receives {'{ to, message, packet }'})
                    </label>
                    <input
                      value={gwWebhook}
                      onChange={(e) => setGwWebhook(e.target.value)}
                      placeholder="https://your-gsm-gateway.local/send-sms"
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                    />
                  </div>
                )}

                {gwProvider === 'twilio' && (
                  <>
                    <div>
                      <label className="text-xs text-slate-400">Twilio Account SID</label>
                      <input
                        value={gwSid}
                        onChange={(e) => setGwSid(e.target.value)}
                        placeholder="ACxxxxxxxxxxxxxxxx"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-400">Twilio From Number</label>
                      <input
                        value={gwFrom}
                        onChange={(e) => setGwFrom(e.target.value)}
                        placeholder="+14155551234"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="text-xs text-slate-400">
                        Twilio Auth Token {gateway?.has_twilio_token ? '(saved)' : ''}
                      </label>
                      <input
                        type="password"
                        value={gwToken}
                        onChange={(e) => setGwToken(e.target.value)}
                        placeholder="Leave blank to keep existing token"
                        className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGateway(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
                >
                  Close
                </button>
                <button className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-1.5 text-xs font-semibold text-white">
                  Save Gateway
                </button>
              </div>
            </form>
          )}

          {/* Main Composer + Live Phone Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <form
              onSubmit={handleSend}
              className="xl:col-span-2 rounded-2xl border border-emerald-500/25 bg-slate-900/70 p-5 space-y-4"
            >
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                Compose & Send Data Message Packet
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Recipient Phone Number *</label>
                  <input
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+918073516950"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400">Quick Pick Saved Number</label>
                  <select
                    value=""
                    onChange={(e) => {
                      const sub = subscribers.find((s) => String(s.id) === e.target.value);
                      if (sub) {
                        setPhoneNumber(sub.phone_number);
                        setRecipientLabel(sub.label);
                        setChannel(sub.channel);
                      }
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
                  >
                    <option value="">Choose saved recipient...</option>
                    {subscribers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label} ({s.phone_number})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-slate-400">Data Source</label>
                  <select
                    value={sourceType}
                    onChange={(e) =>
                      setSourceType(
                        e.target.value as 'iot_device' | 'farm_summary' | 'site_summary'
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="iot_device">Live IoT Node Data</option>
                    <option value="farm_summary">Nursery & Farm Summary</option>
                    <option value="site_summary">Plantation Site Summary</option>
                  </select>
                </div>

                {sourceType === 'iot_device' ? (
                  <div>
                    <label className="text-xs text-slate-400">IoT Node</label>
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => setSelectedDeviceId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      {devices.map((d) => (
                        <option key={d.device_id} value={d.device_id}>
                          {d.device_id}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : sourceType === 'site_summary' ? (
                  <div>
                    <label className="text-xs text-slate-400">Site</label>
                    <select
                      value={selectedSiteId}
                      onChange={(e) => setSelectedSiteId(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs text-slate-400">Channel</label>
                    <select
                      value={channel}
                      onChange={(e) =>
                        setChannel(e.target.value as 'sms' | 'whatsapp' | 'webhook' | 'ntfy')
                      }
                      className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                    >
                      <option value="sms">SMS</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="ntfy">ntfy Push</option>
                      <option value="webhook">Webhook</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="text-xs text-slate-400">Packet Format</label>
                  <select
                    value={packetFormat}
                    onChange={(e) => setPacketFormat(e.target.value as 'compact' | 'json')}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="compact">Compact SMS Packet</option>
                    <option value="json">JSON Telemetry Packet</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">Custom Note / Command (Optional)</label>
                <input
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="e.g., Turn on drip valve #2 for 15 mins"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-slate-400">Generated Data Message Packet</label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(previewPacket);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copied ? 'Copied' : 'Copy Packet'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={previewPacket}
                  onChange={(e) => setPreviewPacket(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-emerald-300 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  disabled={sending}
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2.5 text-xs font-bold text-white transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Dispatching...' : 'Send via Server'}
                </button>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => dispatchWithChannel('ntfy')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-3.5 py-2.5 text-xs font-bold text-white transition"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Instant Phone Push (ntfy)
                </button>

                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 hover:bg-emerald-900/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-200 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Send via WhatsApp (+{waDigits})
                </a>

                <a
                  href={smsHref}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-950/30 hover:bg-sky-900/40 px-3.5 py-2.5 text-xs font-semibold text-sky-200 transition"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Phone SMS App
                </a>
              </div>
            </form>

            {/* Live Phone Screen Preview */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col items-center justify-between">
              <div className="w-full max-w-[280px] rounded-[28px] border-4 border-slate-800 bg-slate-950 p-4 shadow-2xl space-y-3">
                <div className="flex items-center justify-between text-[10px] text-slate-400 border-b border-slate-800 pb-2">
                  <span className="font-semibold text-white">Messages</span>
                  <span className="font-mono text-cyan-300">{phoneNumber || '+91...'}</span>
                </div>

                <div className="space-y-2 min-h-44 max-h-56 overflow-y-auto pr-1">
                  <div className="rounded-2xl rounded-tl-sm bg-emerald-600/20 border border-emerald-500/30 p-3 text-[11px] font-mono text-emerald-200 break-words">
                    {lastDispatched?.message_packet || previewPacket || 'Composing packet...'}
                  </div>
                  <div className="text-[10px] text-slate-500 text-right">
                    {lastDispatched
                      ? `${lastDispatched.delivery_status} • ${new Date(
                          lastDispatched.sent_at
                        ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Live preview'}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900 border border-slate-800 p-2 text-[10px] text-slate-400">
                  Free Phone Push Channel:{' '}
                  <a
                    href={ntfyTopicUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 underline break-all"
                  >
                    {ntfyTopicUrl}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Auto-Alert Subscribers + Packet Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-col gap-4">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Radio className="w-4 h-4 text-sky-400" />
                  Subscribed Phone Numbers (Auto-Alert Packets)
                </h3>
                <p className="text-xs text-slate-400">
                  Auto-dispatches structured data packets when IoT alerts trigger.
                </p>
              </div>

              <form
                onSubmit={handleAddSubscriber}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3"
              >
                <input
                  required
                  placeholder="Name / Label"
                  value={subLabel}
                  onChange={(e) => setSubLabel(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  required
                  placeholder="+918073516950"
                  value={subPhone}
                  onChange={(e) => setSubPhone(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-white"
                />
                <div className="flex gap-1.5">
                  <select
                    value={subChannel}
                    onChange={(e) => setSubChannel(e.target.value as 'sms' | 'whatsapp' | 'ntfy')}
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                  >
                    <option value="sms">SMS</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="ntfy">ntfy Push</option>
                  </select>
                  <button className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white">
                    <Plus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              </form>

              <div className="space-y-2 flex-1 overflow-y-auto max-h-72">
                {subscribers.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">{s.label}</div>
                      <div className="font-mono text-[11px] text-cyan-300">
                        {s.phone_number} • <span className="uppercase">{s.channel}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleAuto(s)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                          s.auto_alerts
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        {s.auto_alerts ? 'Auto-Alerts ON' : 'Paused'}
                      </button>
                      <button
                        onClick={() => handleDeleteSub(s.id)}
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Packet Dispatch Log */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h3 className="text-sm font-bold text-white mb-3">
                Dispatched Phone Data Packet History
              </h3>
              {logs.length === 0 ? (
                <p className="text-xs text-slate-500">No phone data packets dispatched yet.</p>
              ) : (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {logs.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          To: <span className="font-mono text-cyan-300">{l.phone_number}</span>{' '}
                          {l.recipient_label ? `(${l.recipient_label})` : ''}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] uppercase ${
                              l.delivery_status.startsWith('sent_')
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : l.delivery_status === 'failed'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {l.delivery_status}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {new Date(l.sent_at).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <pre className="whitespace-pre-wrap font-mono text-[11px] text-emerald-200 bg-slate-900/80 rounded-lg p-2">
                        {l.message_packet}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
