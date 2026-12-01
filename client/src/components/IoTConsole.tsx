import React, { useEffect, useState } from 'react';
import {
  Radio,
  Cpu,
  Battery,
  Wifi,
  Play,
  Zap,
  Plus,
  Code2,
  Copy,
  Check,
  Send,
  AlertTriangle
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend
} from 'recharts';
import { api } from '../api';
import type { AppMode, IoTDevice, SensorReading, Site } from '../types';

interface IoTConsoleProps {
  devices: IoTDevice[];
  sites: Site[];
  liveReadings: SensorReading[];
  simulatorRunning: boolean;
  appMode: AppMode;
  onSwitchMode: (mode: AppMode) => void;
  onRefresh: () => void;
}

export const IoTConsole: React.FC<IoTConsoleProps> = ({
  devices,
  sites,
  liveReadings,
  simulatorRunning,
  appMode,
  onSwitchMode,
  onRefresh
}) => {
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('all');
  const [series, setSeries] = useState<SensorReading[]>([]);
  const [showRegister, setShowRegister] = useState(false);
  const [snippetDevice, setSnippetDevice] = useState<string | null>(null);
  const [snippets, setSnippets] = useState<{
    endpoint: string;
    mqtt_topic: string;
    api_key: string;
    snippets: { curl: string; python: string; esp32: string };
  } | null>(null);
  const [snippetTab, setSnippetTab] = useState<'esp32' | 'python' | 'curl'>('esp32');
  const [copied, setCopied] = useState(false);

  // Register device form
  const [newDevId, setNewDevId] = useState('SG-NODE-07');
  const [newDevName, setNewDevName] = useState('');
  const [newDevSite, setNewDevSite] = useState<number>(sites[0]?.id || 1);
  const [newDevProto, setNewDevProto] = useState('HTTP/REST');

  // Anomaly injector state
  const [anomalyDev, setAnomalyDev] = useState<string>(devices[0]?.device_id || 'SG-NODE-01');
  const [anomalyType, setAnomalyType] = useState<string>('drought');
  const [statusBanner, setStatusBanner] = useState('');

  useEffect(() => {
    api
      .getReadings({
        device_id: selectedDeviceId,
        hours: 24,
        limit: 80
      })
      .then(setSeries);
  }, [selectedDeviceId, liveReadings.length]);

  useEffect(() => {
    if (devices.length > 0 && !devices.find((d) => d.device_id === anomalyDev)) {
      setAnomalyDev(devices[0].device_id);
    }
  }, [devices]);

  const openSnippets = async (devId: string) => {
    setSnippetDevice(devId);
    const data = await api.getDeviceSnippets(devId);
    setSnippets(data);
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleInjectAnomaly = async () => {
    try {
      const res = await api.simulateAnomaly(anomalyDev, anomalyType);
      setStatusBanner(
        `Injected '${anomalyType}' telemetry on ${anomalyDev}: Soil Moisture ${res.reading.soil_moisture_pct}%, Temp ${res.reading.air_temp_c}°C (${res.triggeredAlerts.length} alert(s) triggered)`
      );
      onRefresh();
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Anomaly simulation failed.');
    }
  };

  const handleTestLiveIngest = async (dev: IoTDevice) => {
    try {
      const res = await api.ingestManual(dev.api_key, {
        device_id: dev.device_id,
        soil_moisture_pct: 44.2,
        soil_temp_c: 22.8,
        air_temp_c: 27.1,
        humidity_pct: 66.0,
        soil_ph: 6.5,
        light_lux: 31200,
        rainfall_mm: 0,
        battery_pct: dev.battery_pct
      });
      setStatusBanner(
        `HTTP POST /api/iot/ingest accepted for ${dev.device_id} (API Key verified, reading #${res.reading.id} stored).`
      );
      onRefresh();
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Telemetry ingest failed.');
    }
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createDevice({
        device_id: newDevId,
        name: newDevName || `Sensor Node ${newDevId}`,
        site_id: newDevSite || sites[0]?.id || 1,
        protocol: newDevProto
      });
      setShowRegister(false);
      setNewDevName('');
      setStatusBanner(`Provisioned new IoT node ${newDevId} with unique API key.`);
      onRefresh();
    } catch (err) {
      setStatusBanner(err instanceof Error ? err.message : 'Failed to provision IoT node.');
    }
  };

  const chartData = series.map((r) => ({
    time: new Date(r.recorded_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    }),
    moisture: r.soil_moisture_pct,
    temp: r.air_temp_c,
    humidity: r.humidity_pct
  }));

  return (
    <div className="space-y-6">
      {/* Top Control Bar: Live Simulator & Anomaly Lab */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center ${appMode === 'demo' && simulatorRunning
              ? 'bg-emerald-500/20 text-emerald-400 animate-pulse'
              : 'bg-sky-500/15 text-sky-400'
              }`}
          >
            <Radio className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">
              IoT Telemetry & Hardware Connectivity Hub
            </h2>
            <p className="text-xs text-slate-400">
              {appMode === 'demo'
                ? `Demo Mode • Simulation ${simulatorRunning ? 'LIVE (auto-streaming)' : 'ON'} • `
                : 'Normal Mode (Simulation OFF — Real Hardware Only) • '}
              REST API <code className="text-sky-300">POST /api/iot/ingest</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-xl border border-slate-700 bg-slate-950 p-1 text-xs">
            <button
              type="button"
              onClick={() => onSwitchMode('normal')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${appMode === 'normal'
                ? 'bg-sky-600 text-white'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              Normal Mode
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('demo')}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${appMode === 'demo'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-400 hover:text-white'
                }`}
            >
              Demo Mode
            </button>
          </div>

          {appMode === 'demo' && (
            <button
              onClick={async () => {
                try {
                  await api.controlSimulator('tick');
                  onRefresh();
                } catch (err) {
                  setStatusBanner(err instanceof Error ? err.message : 'Tick failed.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition"
            >
              <Play className="w-3.5 h-3.5 text-emerald-400" />
              Emit 1 Demo Reading
            </button>
          )}

          <button
            onClick={() => setShowRegister(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 px-3.5 py-2 text-xs font-semibold text-white transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Connect New IoT Sensor
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200 flex items-center justify-between">
          <span>{statusBanner}</span>
          <button onClick={() => setStatusBanner('')} className="text-sky-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Anomaly Testbed (Demo Mode only) */}
      {appMode === 'demo' && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-950/15 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <div className="text-xs font-semibold text-amber-200">
                Field Anomaly & Alert Pipeline Simulator
              </div>
              <div className="text-[11px] text-slate-400">
                Inject extreme field readings through the live ingestion pipeline to verify instant alerting & auto-irrigation tasks.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={anomalyDev}
              onChange={(e) => setAnomalyDev(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              {devices.map((d) => (
                <option key={d.device_id} value={d.device_id}>
                  {d.device_id}
                </option>
              ))}
            </select>
            <select
              value={anomalyType}
              onChange={(e) => setAnomalyType(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="drought">Drought Spike (Soil Moisture &lt; 19%)</option>
              <option value="heatwave">Heatwave (&gt; 40°C)</option>
              <option value="frost">Frost Event (&lt; 3°C)</option>
              <option value="acid_rain">Acid Rain (pH &lt; 5.0)</option>
              <option value="low_battery">Low Node Battery (&lt; 16%)</option>
              <option value="recovery">Restore Normal Baseline</option>
            </select>
            <button
              onClick={handleInjectAnomaly}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition"
            >
              <Zap className="w-3.5 h-3.5" />
              Trigger Event
            </button>
          </div>
        </div>
      )}

      {/* Live Telemetry Multi-Metric Chart */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Real-Time Sensor Telemetry (24h Window)
            </h3>
            <p className="text-xs text-slate-400">
              Soil Moisture (%), Air Temperature (°C), and Relative Humidity (%)
            </p>
          </div>
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="all">All IoT Nodes</option>
            {devices.map((d) => (
              <option key={d.device_id} value={d.device_id}>
                {d.device_id} — {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '10px',
                  fontSize: '12px'
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Line
                type="monotone"
                dataKey="moisture"
                name="Soil Moisture (%)"
                stroke="#06b6d4"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="temp"
                name="Air Temp (°C)"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="humidity"
                name="Humidity (%)"
                stroke="#10b981"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Connected Sensor Fleet */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {devices.map((dev) => (
          <div
            key={dev.device_id}
            className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="rounded-xl bg-sky-500/15 p-2 text-sky-400">
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{dev.device_id}</div>
                    <div className="text-xs text-slate-400">{dev.name}</div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${dev.status === 'online'
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                >
                  {dev.status}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-950/70 p-3 text-xs">
                <div>
                  <span className="text-slate-500">Soil Moisture</span>
                  <div className="font-semibold text-cyan-300">
                    {dev.latest_soil_moisture ?? '—'}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Air Temp</span>
                  <div className="font-semibold text-amber-300">
                    {dev.latest_air_temp ?? '—'}°C
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Humidity</span>
                  <div className="font-semibold text-emerald-300">
                    {dev.latest_humidity ?? '—'}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Soil pH</span>
                  <div className="font-semibold text-slate-200">
                    {dev.latest_soil_ph ?? '—'}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between text-[11px] text-slate-400">
                <span className="flex items-center gap-1">
                  <Battery className="w-3.5 h-3.5 text-emerald-400" /> {dev.battery_pct}%
                </span>
                <span className="flex items-center gap-1">
                  <Wifi className="w-3.5 h-3.5 text-sky-400" /> {dev.signal_rssi} dBm ({dev.protocol})
                </span>
                <span>{dev.site_name}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
              <button
                onClick={() => openSnippets(dev.device_id)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 py-1.5 text-xs font-medium text-slate-200 transition"
              >
                <Code2 className="w-3.5 h-3.5 text-sky-400" />
                Hardware Code / API Key
              </button>
              <button
                onClick={() => handleTestLiveIngest(dev)}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600/20 border border-emerald-500/30 hover:bg-emerald-600/30 px-2.5 py-1.5 text-xs font-medium text-emerald-300 transition"
                title="Send test authenticated HTTP telemetry packet"
              >
                <Send className="w-3.5 h-3.5" />
                Test Ping
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Hardware Code Snippet Modal */}
      {snippetDevice && snippets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-950 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold text-white">
                  Connect Physical Hardware: {snippetDevice}
                </h3>
                <p className="text-xs text-slate-400">
                  API Key: <code className="text-emerald-300">{snippets.api_key}</code> • MQTT Topic:{' '}
                  <code className="text-sky-300">{snippets.mqtt_topic}</code>
                </p>
              </div>
              <button
                onClick={() => setSnippetDevice(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex items-center gap-2">
              {(['esp32', 'python', 'curl'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setSnippetTab(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold uppercase ${snippetTab === t
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                >
                  {t === 'esp32' ? 'ESP32 / Arduino C++' : t === 'python' ? 'Raspberry Pi Python' : 'cURL'}
                </button>
              ))}
              <button
                onClick={() => handleCopy(snippets.snippets[snippetTab])}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <pre className="mt-3 max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-900 p-4 text-xs text-emerald-200 font-mono">
              {snippets.snippets[snippetTab]}
            </pre>
          </div>
        </div>
      )}

      {/* Register New IoT Device Modal */}
      {showRegister && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleCreateDevice}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">Provision New IoT Sensor Node</h3>
            <div>
              <label className="text-xs text-slate-400">Device ID</label>
              <input
                required
                value={newDevId}
                onChange={(e) => setNewDevId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400">Friendly Name</label>
              <input
                required
                value={newDevName}
                onChange={(e) => setNewDevName(e.target.value)}
                placeholder="e.g. Ridge East LoRa Moisture Probe"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400">Plantation Site</label>
                <select
                  value={newDevSite}
                  onChange={(e) => setNewDevSite(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400">Protocol</label>
                <select
                  value={newDevProto}
                  onChange={(e) => setNewDevProto(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="HTTP/REST">HTTP/REST</option>
                  <option value="LoRaWAN">LoRaWAN</option>
                  <option value="MQTT-Bridge">MQTT-Bridge</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegister(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button className="rounded-lg bg-sky-600 hover:bg-sky-500 px-4 py-2 text-xs font-semibold text-white">
                Provision Node
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
