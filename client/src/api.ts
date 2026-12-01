const API_BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {})
    },
    ...options
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  getSummary: () => request<import('./types').DashboardSummary>('/dashboard/summary'),
  getSites: () => request<import('./types').Site[]>('/sites'),
  createSite: (data: Partial<import('./types').Site>) =>
    request<import('./types').Site>('/sites', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getTrees: (params?: { site_id?: string; health_status?: string; search?: string }) => {
    const q = new URLSearchParams();
    if (params?.site_id && params.site_id !== 'all') q.set('site_id', params.site_id);
    if (params?.health_status && params.health_status !== 'all')
      q.set('health_status', params.health_status);
    if (params?.search) q.set('search', params.search);
    const qs = q.toString();
    return request<import('./types').Tree[]>(`/trees${qs ? `?${qs}` : ''}`);
  },
  getTreeDetail: (id: number) => request<import('./types').TreeDetail>(`/trees/${id}`),
  createTree: (data: Record<string, unknown>) =>
    request<import('./types').Tree>('/trees', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateTree: (id: number, data: Record<string, unknown>) =>
    request<import('./types').Tree>(`/trees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  logTreeGrowth: (id: number, data: Record<string, unknown>) =>
    request<import('./types').Tree>(`/trees/${id}/growth`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  logTreeCare: (id: number, data: Record<string, unknown>) =>
    request<import('./types').CareLog>(`/trees/${id}/care`, {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getDevices: () => request<import('./types').IoTDevice[]>('/iot/devices'),
  createDevice: (data: Record<string, unknown>) =>
    request<import('./types').IoTDevice>('/iot/devices', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getDeviceSnippets: (deviceId: string) =>
    request<{
      device_id: string;
      endpoint: string;
      mqtt_topic: string;
      api_key: string;
      snippets: { curl: string; python: string; esp32: string };
    }>(`/iot/devices/${encodeURIComponent(deviceId)}/snippets`),
  getReadings: (params?: { device_id?: string; site_id?: string; hours?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.device_id) q.set('device_id', params.device_id);
    if (params?.site_id) q.set('site_id', params.site_id);
    if (params?.hours) q.set('hours', String(params.hours));
    if (params?.limit) q.set('limit', String(params.limit));
    return request<import('./types').SensorReading[]>(`/iot/readings?${q.toString()}`);
  },
  getSystemMode: () =>
    request<{ mode: 'demo' | 'normal'; running: boolean; serverless?: boolean; intervalMs?: number }>(
      '/system/mode'
    ),
  setSystemMode: (mode: 'demo' | 'normal') =>
    request<{ mode: 'demo' | 'normal'; running: boolean; serverless?: boolean; intervalMs?: number }>(
      '/system/mode',
      {
        method: 'POST',
        body: JSON.stringify({ mode })
      }
    ),
  controlSimulator: (action: 'start' | 'stop' | 'toggle' | 'tick', intervalMs?: number) =>
    request<{ mode?: 'demo' | 'normal'; running: boolean; intervalMs?: number }>('/iot/simulator', {
      method: 'POST',
      body: JSON.stringify({ action, intervalMs })
    }),
  simulateAnomaly: (device_id: string, anomaly_type: string) =>
    request<{ reading: import('./types').SensorReading; triggeredAlerts: import('./types').AlertItem[] }>(
      '/iot/simulate-anomaly',
      {
        method: 'POST',
        body: JSON.stringify({ device_id, anomaly_type })
      }
    ),
  ingestManual: (apiKey: string, payload: Record<string, unknown>) =>
    request<{ accepted: boolean; reading: import('./types').SensorReading; alerts_triggered: number }>(
      '/iot/ingest',
      {
        method: 'POST',
        headers: { 'x-api-key': apiKey },
        body: JSON.stringify(payload)
      }
    ),

  getAlerts: (params?: { status?: string; severity?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.severity) q.set('severity', params.severity);
    return request<import('./types').AlertItem[]>(`/alerts?${q.toString()}`);
  },
  acknowledgeAlert: (id: number) =>
    request<import('./types').AlertItem>(`/alerts/${id}/acknowledge`, {
      method: 'PATCH',
      body: JSON.stringify({ acknowledged_by: 'Field Operator' })
    }),
  resolveAlert: (id: number) =>
    request<import('./types').AlertItem>(`/alerts/${id}/resolve`, {
      method: 'PATCH'
    }),
  getAlertRules: () => request<import('./types').AlertRule[]>('/alert-rules'),
  createAlertRule: (data: Record<string, unknown>) =>
    request<import('./types').AlertRule>('/alert-rules', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateAlertRule: (id: number, data: Record<string, unknown>) =>
    request<import('./types').AlertRule>(`/alert-rules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteAlertRule: (id: number) =>
    request<{ deleted: boolean }>(`/alert-rules/${id}`, { method: 'DELETE' }),
  getNotifications: () => request<import('./types').NotificationLog[]>('/notifications'),

  getTasks: () => request<import('./types').MaintenanceTask[]>('/tasks'),
  createTask: (data: Record<string, unknown>) =>
    request<import('./types').MaintenanceTask>('/tasks', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateTask: (id: number, status: string) =>
    request<import('./types').MaintenanceTask>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    }),
  deleteTask: (id: number) =>
    request<{ deleted: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),

  getAnalytics: () => request<import('./types').AnalyticsData>('/analytics'),

  getCropProfiles: () => request<import('./types').CropProfile[]>('/crop-profiles'),
  createCropProfile: (data: Record<string, unknown>) =>
    request<import('./types').CropProfile>('/crop-profiles', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  deleteCropProfile: (id: number) =>
    request<{ deleted: boolean }>(`/crop-profiles/${id}`, { method: 'DELETE' }),

  calculateAdaptiveWater: (data: {
    crop_profile_id: number | null;
    moisture_pct: number;
    temperature_c: number;
    plant_count: number;
  }) =>
    request<import('./types').AdaptiveWaterPlan>('/irrigation/calculate', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getFarmPlants: () => request<import('./types').FarmPlantsResponse>('/farm-plants'),
  addFarmPlants: (data: Record<string, unknown>) =>
    request<import('./types').FarmPlantsResponse>('/farm-plants', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  resizeFarmPlants: (data: {
    target_count: number;
    crop_profile_id?: number;
    site_id?: number;
    row_zone?: string;
  }) =>
    request<import('./types').FarmPlantsResponse>('/farm-plants/resize', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  removeFarmPlant: (id: number) =>
    request<import('./types').FarmPlantsResponse>(`/farm-plants/${id}`, {
      method: 'DELETE'
    }),
  waterFarmPlants: (data: {
    plant_ids?: number[];
    only_dry?: boolean;
    liters_per_plant?: number;
    use_adaptive?: boolean;
  }) =>
    request<import('./types').FarmPlantsResponse>('/farm-plants/water', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getIdeTemplates: () =>
    request<{ python: string; java: string }>('/ide/templates'),
  runIdeScript: (language: 'python' | 'java', code: string) =>
    request<{
      exitCode: number;
      stdout: string;
      stderr: string;
      durationMs: number;
    }>('/ide/run', {
      method: 'POST',
      body: JSON.stringify({ language, code })
    }),

  getVisionScans: () => request<import('./types').PlantVisionScan[]>('/vision/scans'),
  analyzePlantPicture: (data: Record<string, unknown>) =>
    request<import('./types').PlantVisionScan>('/vision/analyze', {
      method: 'POST',
      body: JSON.stringify(data)
    }),

  getUserProfiles: () => request<import('./types').UserProfile[]>('/profiles'),
  createUserProfile: (data: Record<string, unknown>) =>
    request<import('./types').UserProfile>('/profiles', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateUserProfile: (id: number, data: Record<string, unknown>) =>
    request<import('./types').UserProfile>(`/profiles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteUserProfile: (id: number) =>
    request<{ deleted: boolean }>(`/profiles/${id}`, { method: 'DELETE' }),

  getMapTabs: () => request<import('./types').MapTab[]>('/map-tabs'),
  createMapTab: (data: Record<string, unknown>) =>
    request<import('./types').MapTab>('/map-tabs', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updateMapTab: (id: number, data: Record<string, unknown>) =>
    request<import('./types').MapTab>(`/map-tabs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deleteMapTab: (id: number) =>
    request<{ deleted: boolean }>(`/map-tabs/${id}`, { method: 'DELETE' }),

  getPhoneSubscribers: () =>
    request<import('./types').PhoneSubscriber[]>('/sms/subscribers'),
  createPhoneSubscriber: (data: Record<string, unknown>) =>
    request<import('./types').PhoneSubscriber>('/sms/subscribers', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  updatePhoneSubscriber: (id: number, data: Record<string, unknown>) =>
    request<import('./types').PhoneSubscriber>(`/sms/subscribers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    }),
  deletePhoneSubscriber: (id: number) =>
    request<{ deleted: boolean }>(`/sms/subscribers/${id}`, { method: 'DELETE' }),

  getSmsGateway: () => request<import('./types').SmsGatewayConfig>('/sms/gateway'),
  saveSmsGateway: (data: Record<string, unknown>) =>
    request<import('./types').SmsGatewayConfig>('/sms/gateway', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  previewSmsPacket: (data: Record<string, unknown>) =>
    request<{ payload: Record<string, unknown>; messagePacket: string }>(
      '/sms/preview-packet',
      {
        method: 'POST',
        body: JSON.stringify(data)
      }
    ),
  sendSmsPacket: (data: Record<string, unknown>) =>
    request<import('./types').SmsMessageLog>('/sms/send', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getSmsLogs: () => request<import('./types').SmsMessageLog[]>('/sms/logs'),

  getEmailGateway: () => request<import('./types').EmailGatewayConfig>('/email/gateway'),
  saveEmailGateway: (data: Record<string, unknown>) =>
    request<import('./types').EmailGatewayConfig>('/email/gateway', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  sendEmail: (data: Record<string, unknown>) =>
    request<import('./types').EmailMessageLog>('/email/send', {
      method: 'POST',
      body: JSON.stringify(data)
    }),
  getEmailLogs: () => request<import('./types').EmailMessageLog[]>('/email/logs'),

  getBotanicalConfig: () =>
    request<{
      provider: 'gbif_keyless' | 'plantnet' | 'plant_id';
      has_plantnet_key: boolean;
      has_plant_id_key: boolean;
    }>('/botanical/config'),
  saveBotanicalConfig: (data: Record<string, unknown>) =>
    request<{
      provider: 'gbif_keyless' | 'plantnet' | 'plant_id';
      has_plantnet_key: boolean;
      has_plant_id_key: boolean;
    }>('/botanical/config', {
      method: 'PUT',
      body: JSON.stringify(data)
    }),
  lookupBotanical: (q: string) =>
    request<import('./types').BotanicalLookupResult>(
      `/botanical/lookup?q=${encodeURIComponent(q)}`
    ),
  identifyBotanicalImage: (data: {
    image_data_url?: string;
    organ?: string;
    hint_name?: string;
  }) =>
    request<import('./types').BotanicalIdentifyResult>('/botanical/identify', {
      method: 'POST',
      body: JSON.stringify(data)
    })
};
