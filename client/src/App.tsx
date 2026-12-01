import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Trees,
  Radio,
  BellRing,
  BarChart3,
  MapPin,
  ClipboardCheck,
  LayoutDashboard,
  Droplets,
  Thermometer,
  Wind,
  Leaf,
  AlertTriangle,
  X,
  Sprout,
  Code2,
  Camera,
  Calculator,
  Menu,
  Users,
  ChevronRight,
  Smartphone
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from 'recharts';
import { api } from './api';
import type {
  AlertItem,
  AlertRule,
  AnalyticsData,
  AppMode,
  CropProfile,
  DashboardSummary,
  FarmPlant,
  IoTDevice,
  MaintenanceTask,
  NotificationLog,
  SensorReading,
  Site,
  Tree,
  UserProfile
} from './types';
import { PlantationMap } from './components/PlantationMap';
import { TreeDetailDrawer } from './components/TreeDetailDrawer';
import { IoTConsole } from './components/IoTConsole';
import { AlertsPanel } from './components/AlertsPanel';
import { AnalyticsView } from './components/AnalyticsView';
import { TasksView } from './components/TasksView';
import { TreesView } from './components/TreesView';
import { FarmNurseryView } from './components/FarmNurseryView';
import { CropProfilesView } from './components/CropProfilesView';
import { IdeRunnerView } from './components/IdeRunnerView';
import { PlantVisionView } from './components/PlantVisionView';
import { ProfilesView } from './components/ProfilesView';
import { SiteMapsWorkspace } from './components/SiteMapsWorkspace';
import { PhoneMessagingView } from './components/PhoneMessagingView';

type TabKey =
  | 'overview'
  | 'nursery'
  | 'crops'
  | 'map'
  | 'trees'
  | 'iot'
  | 'ide'
  | 'vision'
  | 'sms'
  | 'alerts'
  | 'analytics'
  | 'tasks'
  | 'profiles';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [trees, setTrees] = useState<Tree[]>([]);
  const [devices, setDevices] = useState<IoTDevice[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [notifications, setNotifications] = useState<NotificationLog[]>([]);
  const [tasks, setTasks] = useState<MaintenanceTask[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [cropProfiles, setCropProfiles] = useState<CropProfile[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [farmPlants, setFarmPlants] = useState<FarmPlant[]>([]);
  const [liveReadings, setLiveReadings] = useState<SensorReading[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<number | 'all'>(1);
  const [selectedTreeId, setSelectedTreeId] = useState<number | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [appMode, setAppMode] = useState<AppMode>('demo');
  const [simulatorRunning, setSimulatorRunning] = useState(true);
  const [toastAlert, setToastAlert] = useState<AlertItem | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const isVercelDeployment =
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    window.location.hostname.endsWith('.vercel.app');

  const wsRef = useRef<WebSocket | null>(null);

  const loadAll = useCallback(async () => {
    const [sum, st, tr, dv, al, rl, nt, tk, an, rd, cp, up, fp] = await Promise.all([
      api.getSummary(),
      api.getSites(),
      api.getTrees(),
      api.getDevices(),
      api.getAlerts(),
      api.getAlertRules(),
      api.getNotifications(),
      api.getTasks(),
      api.getAnalytics(),
      api.getReadings({ hours: 24, limit: 60 }),
      api.getCropProfiles(),
      api.getUserProfiles(),
      api.getFarmPlants()
    ]);
    setSummary(sum);
    const resolvedMode: AppMode =
      sum?.mode || (sum?.simulator?.running ? 'demo' : 'normal');
    setAppMode(resolvedMode);
    setSimulatorRunning(Boolean(sum?.simulator?.running));
    setSites(st);
    setTrees(tr);
    setDevices(dv);
    setAlerts(al);
    setRules(rl);
    setNotifications(nt);
    setTasks(tk);
    setAnalytics(an);
    setLiveReadings(rd);
    setCropProfiles(cp);
    setUserProfiles(up);
    setFarmPlants(fp.plants);
    setSelectedSiteId((prev) => (prev === 'all' && st.length > 0 ? st[0].id : prev));
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // WebSocket live telemetry & alerts subscription (with graceful polling fallback on serverless)
  useEffect(() => {
    const isLocalHost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocalHost && window.location.hostname.endsWith('.vercel.app')) {
      const pollId = window.setInterval(() => {
        api.getSummary().then(setSummary).catch(() => {});
        api.getDevices().then(setDevices).catch(() => {});
      }, 15000);
      return () => clearInterval(pollId);
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let reconnectTimer: number | undefined;
    let attempts = 0;

    const connect = () => {
      if (attempts > 5) return;
      attempts++;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempts = 0;
        setWsConnected(true);
      };
      ws.onclose = () => {
        setWsConnected(false);
        reconnectTimer = window.setTimeout(connect, 4000);
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'telemetry:new' && msg.data) {
            setLiveReadings((prev) => [...prev.slice(-79), msg.data]);
            api.getSummary().then(setSummary);
            api.getDevices().then(setDevices);
          } else if (msg.type === 'alert:new' && msg.data) {
            setToastAlert(msg.data);
            api.getAlerts().then(setAlerts);
            api.getNotifications().then(setNotifications);
            api.getSummary().then(setSummary);
          } else if (msg.type === 'alert:updated') {
            api.getAlerts().then(setAlerts);
            api.getSummary().then(setSummary);
          } else if (msg.type === 'task:new') {
            api.getTasks().then(setTasks);
          } else if (msg.type === 'simulator:status' && msg.data) {
            setSimulatorRunning(Boolean(msg.data.running));
            if (msg.data.mode === 'demo' || msg.data.mode === 'normal') {
              setAppMode(msg.data.mode);
            }
          }
        } catch {
          // ignore malformed frames
        }
      };
    };

    connect();
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const activeAlertsCount = summary?.alerts.active_alerts || 0;
  const activeProfile =
    userProfiles.find((p) => p.is_active) || userProfiles[0] || null;

  const handleSetAppMode = async (nextMode: AppMode) => {
    const next = await api.setSystemMode(nextMode);
    const resolved: AppMode = next.mode || (next.running ? 'demo' : 'normal');
    setAppMode(resolved);
    setSimulatorRunning(Boolean(next.running));
    api.getSummary().then(setSummary).catch(() => {});
  };

  const navItems: Array<{
    key: TabKey;
    label: string;
    section: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: 'overview',
      label: 'Overview',
      section: 'Core',
      icon: <LayoutDashboard className="w-4 h-4" />
    },
    {
      key: 'map',
      label: 'Sites & Maps',
      section: 'Core',
      icon: <MapPin className="w-4 h-4" />
    },
    {
      key: 'nursery',
      label: 'Nursery & Farm',
      section: 'Plant & Crop',
      icon: <Sprout className="w-4 h-4" />
    },
    {
      key: 'crops',
      label: 'Crops & Water',
      section: 'Plant & Crop',
      icon: <Calculator className="w-4 h-4" />
    },
    {
      key: 'trees',
      label: 'Trees & Growth',
      section: 'Plant & Crop',
      icon: <Trees className="w-4 h-4" />
    },
    {
      key: 'iot',
      label: 'IoT & Sensors',
      section: 'Automation & AI',
      icon: <Radio className="w-4 h-4" />
    },
    {
      key: 'ide',
      label: 'Python / Java IDE',
      section: 'Automation & AI',
      icon: <Code2 className="w-4 h-4" />
    },
    {
      key: 'vision',
      label: 'Photo Health AI',
      section: 'Automation & AI',
      icon: <Camera className="w-4 h-4" />
    },
    {
      key: 'sms',
      label: 'Phone & Email',
      section: 'Automation & AI',
      icon: <Smartphone className="w-4 h-4" />
    },
    {
      key: 'alerts',
      label: 'Alert System',
      section: 'Operations',
      icon: <BellRing className="w-4 h-4" />,
      badge: activeAlertsCount
    },
    {
      key: 'analytics',
      label: 'Data Analytics',
      section: 'Operations',
      icon: <BarChart3 className="w-4 h-4" />
    },
    {
      key: 'tasks',
      label: 'Care & Tasks',
      section: 'Operations',
      icon: <ClipboardCheck className="w-4 h-4" />
    },
    {
      key: 'profiles',
      label: 'Profiles',
      section: 'Account',
      icon: <Users className="w-4 h-4" />
    }
  ];

  const sections = ['Core', 'Plant & Crop', 'Automation & AI', 'Operations', 'Account'];

  const overviewChartData = liveReadings.slice(-28).map((r) => ({
    time: new Date(r.recorded_at).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    }),
    moisture: r.soil_moisture_pct,
    temp: r.air_temp_c
  }));

  const currentNav = navItems.find((n) => n.key === activeTab);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-950 border-r border-slate-800/90">
      {/* Brand */}
      <div className="px-4 py-4 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Leaf className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">plantz</div>
            <div className="text-[10px] font-medium text-emerald-400">
              IoT & Nursery OS
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileSidebarOpen(false)}
          className="md:hidden p-1.5 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Profile Card */}
      <div className="px-3 pt-3 pb-2">
        <button
          onClick={() => {
            setActiveTab('profiles');
            setMobileSidebarOpen(false);
          }}
          className="w-full rounded-xl border border-slate-800 bg-slate-900/70 hover:border-emerald-500/40 p-2.5 flex items-center gap-2.5 text-left transition"
        >
          <div
            className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0"
            style={{ backgroundColor: activeProfile?.avatar_color || '#10b981' }}
          >
            {activeProfile ? activeProfile.name.slice(0, 2).toUpperCase() : 'PZ'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">
              {activeProfile?.name || 'Create Profile'}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {activeProfile?.role || 'Manage operator profiles'}
            </div>
          </div>
          <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        </button>
      </div>

      {/* Sidebar Features Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
        {sections.map((sec) => (
          <div key={sec}>
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {sec}
            </div>
            <div className="space-y-0.5">
              {navItems
                .filter((i) => i.section === sec)
                .map((item) => (
                  <button
                    key={item.key}
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium transition ${
                      activeTab === item.key
                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {item.badge}
                      </span>
                    )}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Demo / Normal Mode Switcher + Stream Footer */}
      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-white">Operating Mode</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                appMode === 'demo'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {appMode === 'demo' ? 'Demo' : 'Normal'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-950 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => handleSetAppMode('normal')}
              className={`rounded-md py-1 text-[11px] font-semibold transition ${
                appMode === 'normal'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Real hardware & manual inputs only — all simulation turned off"
            >
              Normal
            </button>
            <button
              type="button"
              onClick={() => handleSetAppMode('demo')}
              className={`rounded-md py-1 text-[11px] font-semibold transition ${
                appMode === 'demo'
                  ? 'bg-emerald-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Live IoT telemetry simulation & sample anomalies enabled"
            >
              Demo
            </button>
          </div>
          <div className="text-[10px] text-slate-400">
            {appMode === 'demo'
              ? 'Simulation ON (auto-streaming)'
              : 'Simulation OFF (real hardware & manual)'}
          </div>
        </div>

        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-medium ${
            wsConnected || isVercelDeployment
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-700 bg-slate-900 text-slate-400'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              wsConnected || isVercelDeployment ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          {wsConnected
            ? 'IoT WebSocket Live'
            : isVercelDeployment
            ? 'Vercel HTTP Live Sync'
            : 'Reconnecting...'}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Slide-out Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div className="w-72 h-full" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400">{currentNav?.icon}</span>
              <h1 className="text-sm sm:text-base font-bold text-white">
                {currentNav?.label || 'plantz'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className="inline-flex items-center rounded-xl border border-slate-800 bg-slate-900 p-0.5 text-[11px]"
              role="group"
              aria-label="Operating Mode"
            >
              <button
                type="button"
                onClick={() => handleSetAppMode('normal')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  appMode === 'normal'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Normal Mode — simulation removed, real hardware & manual only"
              >
                Normal
              </button>
              <button
                type="button"
                onClick={() => handleSetAppMode('demo')}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  appMode === 'demo'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
                title="Demo Mode — IoT telemetry simulation enabled"
              >
                Demo
              </button>
            </div>

            <button
              onClick={() => setActiveTab('profiles')}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeProfile?.avatar_color || '#10b981' }}
              />
              {activeProfile?.name || 'Profile'}
            </button>

            <button
              onClick={() => setActiveTab('alerts')}
              className="relative rounded-xl border border-slate-800 bg-slate-900 hover:bg-slate-800 p-2 text-slate-300"
              title="Open Alert Center"
            >
              <BellRing className="w-4 h-4" />
              {activeAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {activeAlertsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Live Toast Alert Popup */}
        {toastAlert && (
          <div className="fixed bottom-5 right-3 left-3 sm:left-auto sm:right-5 z-50 sm:max-w-sm rounded-2xl border border-rose-500/50 bg-slate-950/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <div className="text-xs font-bold uppercase text-rose-400">
                  New {toastAlert.severity} IoT Alert
                </div>
                <div className="mt-0.5 text-xs text-slate-200">{toastAlert.message}</div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => {
                      setActiveTab('alerts');
                      setToastAlert(null);
                    }}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Inspect Alert
                  </button>
                  <button
                    onClick={() => setToastAlert(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
              <button
                onClick={() => setToastAlert(null)}
                className="text-slate-500 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1 mx-auto w-full max-w-[1360px] px-3 sm:px-6 py-5">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Quick Launch Feature Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <button
                  onClick={() => setActiveTab('nursery')}
                  className="text-left rounded-2xl border border-emerald-500/25 bg-emerald-950/20 hover:bg-emerald-950/35 p-3.5 transition"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-300">
                    <span>Nursery & Farm</span>
                    <Sprout className="w-4 h-4" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Scale plant counts & monitor moisture per plant
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('map')}
                  className="text-left rounded-2xl border border-teal-500/25 bg-teal-950/20 hover:bg-teal-950/35 p-3.5 transition"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-teal-300">
                    <span>Plant Arrangement Tabs</span>
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Arrange plants in rows & save multiple map tabs
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('ide')}
                  className="text-left rounded-2xl border border-indigo-500/25 bg-indigo-950/20 hover:bg-indigo-950/35 p-3.5 transition"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-indigo-300">
                    <span>Python / Java IDE</span>
                    <Code2 className="w-4 h-4" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Run IoT scripts to check & water plants
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('vision')}
                  className="text-left rounded-2xl border border-amber-500/25 bg-amber-950/20 hover:bg-amber-950/35 p-3.5 transition"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                    <span>No-IoT Photo Health</span>
                    <Camera className="w-4 h-4" />
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Analyze plant picture & get care tips
                  </div>
                </button>
              </div>

              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Monitored Trees</span>
                    <Trees className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 text-xl sm:text-2xl font-bold text-white">
                    {summary?.trees.total_trees ?? '—'}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-400">
                    {summary?.trees.survival_rate_pct ?? 100}% survival • Score{' '}
                    {summary?.trees.avg_health_score ?? '—'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>CO₂ Sequestered</span>
                    <Leaf className="w-4 h-4 text-teal-400" />
                  </div>
                  <div className="mt-2 text-xl sm:text-2xl font-bold text-teal-300">
                    {summary?.trees.total_carbon_kg ?? 0} kg
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Across {sites.length} plantation zones
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>IoT Sensor Fleet</span>
                    <Radio className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="mt-2 text-xl sm:text-2xl font-bold text-white">
                    {summary?.devices.online_devices ?? 0}/
                    {summary?.devices.total_devices ?? 0}{' '}
                    <span className="text-xs font-normal text-slate-400">online</span>
                  </div>
                  <div className="mt-1 text-[11px] text-sky-300">
                    Avg battery {summary?.devices.avg_battery_pct ?? 0}%
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Active Alerts</span>
                    <BellRing className="w-4 h-4 text-rose-400" />
                  </div>
                  <div className="mt-2 text-xl sm:text-2xl font-bold text-rose-400">
                    {summary?.alerts.active_alerts ?? 0}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {summary?.alerts.critical_alerts ?? 0} critical •{' '}
                    {summary?.alerts.resolved_alerts ?? 0} resolved
                  </div>
                </div>
              </div>

              {/* Live Environment Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-3 flex items-center gap-3">
                  <Droplets className="w-5 h-5 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-[11px] text-slate-400">Soil Moisture</div>
                    <div className="text-sm font-bold text-cyan-300">
                      {summary?.environment.avg_soil_moisture ?? '—'}%
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-3 flex items-center gap-3">
                  <Thermometer className="w-5 h-5 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-[11px] text-slate-400">Canopy Temp</div>
                    <div className="text-sm font-bold text-amber-300">
                      {summary?.environment.avg_air_temp ?? '—'}°C
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-3 flex items-center gap-3">
                  <Wind className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="text-[11px] text-slate-400">Humidity</div>
                    <div className="text-sm font-bold text-emerald-300">
                      {summary?.environment.avg_humidity ?? '—'}%
                    </div>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-3 flex items-center gap-3">
                  <Leaf className="w-5 h-5 text-purple-400 shrink-0" />
                  <div>
                    <div className="text-[11px] text-slate-400">Soil pH</div>
                    <div className="text-sm font-bold text-purple-300">
                      {summary?.environment.avg_soil_ph ?? '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Map + Live Telemetry Stream */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <PlantationMap
                  sites={sites}
                  trees={trees}
                  devices={devices}
                  selectedSiteId={selectedSiteId}
                  onSelectSite={setSelectedSiteId}
                  onSelectTree={(t) => setSelectedTreeId(t.id)}
                  compact
                />

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white">
                        Live IoT Telemetry Pulse
                      </h3>
                      <p className="text-xs text-slate-400">
                        Streaming root-zone moisture (%) & canopy temp (°C)
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveTab('iot')}
                      className="text-xs font-medium text-sky-400 hover:text-sky-300"
                    >
                      Open IoT Hub →
                    </button>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={overviewChartData}>
                        <defs>
                          <linearGradient id="moistGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="time" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            borderColor: '#334155',
                            borderRadius: '8px',
                            fontSize: '12px'
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="moisture"
                          name="Soil Moisture %"
                          stroke="#06b6d4"
                          fill="url(#moistGrad)"
                          strokeWidth={2}
                        />
                        <Area
                          type="monotone"
                          dataKey="temp"
                          name="Air Temp °C"
                          stroke="#f59e0b"
                          fill="none"
                          strokeWidth={2}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'nursery' && (
            <FarmNurseryView
              profiles={cropProfiles}
              sites={sites}
              onRefreshGlobal={loadAll}
            />
          )}

          {activeTab === 'crops' && (
            <CropProfilesView
              profiles={cropProfiles}
              devices={devices}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'map' && (
            <SiteMapsWorkspace
              sites={sites}
              trees={trees}
              devices={devices}
              cropProfiles={cropProfiles}
              onSelectTree={(t) => setSelectedTreeId(t.id)}
              onRefreshGlobal={loadAll}
            />
          )}

          {activeTab === 'trees' && (
            <TreesView
              trees={trees}
              sites={sites}
              devices={devices}
              onSelectTree={(t) => setSelectedTreeId(t.id)}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'iot' && (
            <IoTConsole
              devices={devices}
              sites={sites}
              liveReadings={liveReadings}
              simulatorRunning={simulatorRunning}
              appMode={appMode}
              onSwitchMode={handleSetAppMode}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'ide' && <IdeRunnerView onRefreshGlobal={loadAll} />}

          {activeTab === 'vision' && (
            <PlantVisionView
              profiles={cropProfiles}
              trees={trees}
              farmPlants={farmPlants}
              appMode={appMode}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsPanel
              alerts={alerts}
              rules={rules}
              notifications={notifications}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'analytics' && <AnalyticsView analytics={analytics} />}

          {activeTab === 'tasks' && (
            <TasksView tasks={tasks} sites={sites} trees={trees} onRefresh={loadAll} />
          )}

          {activeTab === 'profiles' && (
            <ProfilesView
              profiles={userProfiles}
              sites={sites}
              onRefresh={loadAll}
            />
          )}

          {activeTab === 'sms' && (
            <PhoneMessagingView
              devices={devices}
              sites={sites}
              userProfiles={userProfiles}
            />
          )}
        </main>
      </div>

      {/* Slide-over Tree Passport */}
      <TreeDetailDrawer
        treeId={selectedTreeId}
        onClose={() => setSelectedTreeId(null)}
        onUpdated={loadAll}
      />
    </div>
  );
}
