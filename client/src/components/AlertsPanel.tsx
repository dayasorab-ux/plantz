import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ShieldAlert,
  SlidersHorizontal,
  Plus,
  Trash2,
  MailCheck
} from 'lucide-react';
import { api } from '../api';
import type { AlertItem, AlertRule, NotificationLog } from '../types';

interface AlertsPanelProps {
  alerts: AlertItem[];
  rules: AlertRule[];
  notifications: NotificationLog[];
  onRefresh: () => void;
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({
  alerts,
  rules,
  notifications,
  onRefresh
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'acknowledged' | 'resolved'>(
    'all'
  );
  const [showNewRule, setShowNewRule] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [metric, setMetric] = useState('soil_moisture_pct');
  const [operator, setOperator] = useState('<');
  const [threshold, setThreshold] = useState('25');
  const [severity, setSeverity] = useState<'warning' | 'critical' | 'info'>('warning');

  const filteredAlerts = alerts.filter((a) =>
    statusFilter === 'all' ? true : a.status === statusFilter
  );

  const handleAck = async (id: number) => {
    await api.acknowledgeAlert(id);
    onRefresh();
  };

  const handleResolve = async (id: number) => {
    await api.resolveAlert(id);
    onRefresh();
  };

  const handleToggleRule = async (rule: AlertRule) => {
    await api.updateAlertRule(rule.id, { enabled: !rule.enabled });
    onRefresh();
  };

  const handleDeleteRule = async (id: number) => {
    await api.deleteAlertRule(id);
    onRefresh();
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createAlertRule({
      name: ruleName,
      metric,
      operator,
      threshold: Number(threshold),
      severity,
      cooldown_mins: 20
    });
    setRuleName('');
    setShowNewRule(false);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Alert Feed */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-rose-400" />
            <div>
              <h2 className="text-base font-bold text-white">Real-Time Environmental Alert Center</h2>
              <p className="text-xs text-slate-400">
                Automated threshold detection across soil moisture, canopy temperature, pH & node health
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 p-1">
            {(['all', 'active', 'acknowledged', 'resolved'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`rounded-lg px-3 py-1 text-xs font-medium capitalize transition ${
                  statusFilter === tab
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredAlerts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 py-10 text-center text-xs text-slate-500">
              No alerts matching "{statusFilter}".
            </div>
          ) : (
            filteredAlerts.map((a) => (
              <div
                key={a.id}
                className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  a.status === 'resolved'
                    ? 'border-slate-800 bg-slate-950/50 opacity-70'
                    : a.severity === 'critical'
                    ? 'border-rose-500/40 bg-rose-950/20'
                    : 'border-amber-500/35 bg-amber-950/15'
                }`}
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      a.severity === 'critical' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          a.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {a.severity}
                      </span>
                      <span className="text-xs font-semibold text-white">{a.message}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      Site: {a.site_name || '—'} • Device: {a.device_id} •{' '}
                      {new Date(a.created_at).toLocaleString()} • Status:{' '}
                      <span className="uppercase font-medium text-slate-300">{a.status}</span>
                    </div>
                  </div>
                </div>

                {a.status !== 'resolved' && (
                  <div className="flex items-center gap-2 shrink-0">
                    {a.status === 'active' && (
                      <button
                        onClick={() => handleAck(a.id)}
                        className="rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200"
                      >
                        Acknowledge
                      </button>
                    )}
                    <button
                      onClick={() => handleResolve(a.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Rules Builder + Notification Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
              Configurable Alert Threshold Rules
            </h3>
            <button
              onClick={() => setShowNewRule(!showNewRule)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="w-3.5 h-3.5" /> Add Rule
            </button>
          </div>

          {showNewRule && (
            <form
              onSubmit={handleCreateRule}
              className="mb-4 rounded-xl border border-slate-700 bg-slate-950 p-3.5 space-y-3"
            >
              <input
                required
                placeholder="Rule name (e.g., High Alkaline Soil)"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
              />
              <div className="grid grid-cols-4 gap-2">
                <select
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="soil_moisture_pct">Soil Moisture (%)</option>
                  <option value="air_temp_c">Air Temp (°C)</option>
                  <option value="soil_ph">Soil pH</option>
                  <option value="humidity_pct">Humidity (%)</option>
                  <option value="battery_pct">Node Battery (%)</option>
                </select>
                <select
                  value={operator}
                  onChange={(e) => setOperator(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="<">&lt;</option>
                  <option value="<=">&lt;=</option>
                  <option value=">">&gt;</option>
                  <option value=">=">&gt;=</option>
                </select>
                <input
                  type="number"
                  step="0.1"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                />
              </div>
              <div className="flex items-center justify-between">
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as 'warning' | 'critical' | 'info')}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="warning">Warning</option>
                  <option value="critical">Critical</option>
                  <option value="info">Info</option>
                </select>
                <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">
                  Save Rule
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-semibold text-white flex items-center gap-2">
                    {r.name}
                    <span
                      className={`text-[10px] uppercase px-1.5 py-0.5 rounded ${
                        r.severity === 'critical'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {r.severity}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Condition: <code>{r.metric}</code> {r.operator} <strong>{r.threshold}</strong>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleRule(r)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                      r.enabled
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {r.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button
                    onClick={() => handleDeleteRule(r.id)}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    title="Delete rule"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Notification Dispatch Log */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-4">
            <MailCheck className="w-4 h-4 text-sky-400" />
            Alert Dispatch Log (SMS / Webhook / Email)
          </h3>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sky-300">{n.channel}</span>
                  <span className="text-[11px] text-emerald-400 uppercase">{n.status}</span>
                </div>
                <div className="text-slate-300 mt-1">{n.payload_summary}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  To: {n.recipient} • {new Date(n.sent_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
