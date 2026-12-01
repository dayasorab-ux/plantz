export interface Site {
  id: number;
  name: string;
  region: string;
  ecosystem_type: string;
  soil_type: string;
  area_hectares: number;
  target_trees: number;
  lat: number;
  lng: number;
  description: string;
  tree_count?: number;
  device_count?: number;
  carbon_kg?: number;
  avg_health?: number;
}

export interface Tree {
  id: number;
  tag_id: string;
  common_name: string;
  scientific_name: string;
  species_group: string;
  site_id: number;
  site_name?: string;
  zone_label: string;
  map_x: number;
  map_y: number;
  lat: number;
  lng: number;
  planted_date: string;
  survival_stage: string;
  health_status: 'healthy' | 'needs_attention' | 'critical';
  health_score: number;
  height_cm: number;
  trunk_diameter_cm: number;
  canopy_cm: number;
  carbon_sequestration_kg: number;
  iot_device_id: string | null;
  device_name?: string;
  device_status?: string;
  last_watered_at: string | null;
  notes: string;
}

export interface GrowthLog {
  id: number;
  tree_id: number;
  recorded_at: string;
  height_cm: number;
  trunk_diameter_cm: number;
  canopy_cm: number;
  health_score: number;
  observer: string;
  notes: string;
}

export interface CareLog {
  id: number;
  tree_id: number;
  action_type: string;
  performed_by: string;
  water_liters: number;
  notes: string;
  performed_at: string;
}

export interface TreeDetail extends Tree {
  site_region?: string;
  growth_logs: GrowthLog[];
  care_logs: CareLog[];
  recent_readings: SensorReading[];
}

export interface IoTDevice {
  id: number;
  device_id: string;
  name: string;
  site_id: number;
  site_name?: string;
  protocol: string;
  api_key: string;
  status: 'online' | 'warning' | 'offline';
  battery_pct: number;
  signal_rssi: number;
  firmware_version: string;
  sampling_interval_sec: number;
  map_x: number;
  map_y: number;
  last_seen_at: string;
  linked_trees?: number;
  latest_soil_moisture?: number;
  latest_air_temp?: number;
  latest_humidity?: number;
  latest_soil_ph?: number;
}

export interface SensorReading {
  id: number;
  device_id: string;
  device_name?: string;
  site_id: number;
  site_name?: string;
  recorded_at: string;
  soil_moisture_pct: number;
  soil_temp_c: number;
  air_temp_c: number;
  humidity_pct: number;
  soil_ph: number;
  light_lux: number;
  rainfall_mm: number;
  battery_pct: number;
}

export interface AlertRule {
  id: number;
  name: string;
  metric: string;
  operator: '<' | '<=' | '>' | '>=';
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  cooldown_mins: number;
  enabled: number;
  description: string;
}

export interface AlertItem {
  id: number;
  rule_id: number | null;
  rule_name?: string;
  device_id: string;
  device_name?: string;
  site_id: number;
  site_name?: string;
  metric: string;
  observed_value: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  status: 'active' | 'acknowledged' | 'resolved';
  created_at: string;
  acknowledged_at?: string | null;
  acknowledged_by?: string | null;
  resolved_at?: string | null;
}

export interface NotificationLog {
  id: number;
  alert_id: number;
  channel: string;
  recipient: string;
  status: string;
  payload_summary: string;
  sent_at: string;
}

export interface MaintenanceTask {
  id: number;
  title: string;
  task_type: string;
  site_id: number | null;
  site_name?: string;
  tree_id: number | null;
  tree_tag?: string;
  tree_name?: string;
  assigned_to: string;
  priority: 'low' | 'medium' | 'high';
  status: 'pending' | 'in_progress' | 'completed';
  due_date: string;
  completed_at?: string | null;
  notes: string;
}

export type AppMode = 'demo' | 'normal';

export interface DashboardSummary {
  trees: {
    total_trees: number;
    healthy_trees: number;
    attention_trees: number;
    critical_trees: number;
    avg_health_score: number;
    total_carbon_kg: number;
    survival_rate_pct: number;
  };
  devices: {
    total_devices: number;
    online_devices: number;
    warning_devices: number;
    offline_devices: number;
    avg_battery_pct: number;
  };
  alerts: {
    active_alerts: number;
    critical_alerts: number;
    acknowledged_alerts: number;
    resolved_alerts: number;
  };
  environment: {
    avg_soil_moisture: number;
    avg_air_temp: number;
    avg_humidity: number;
    avg_soil_ph: number;
  };
  sites: Site[];
  mode?: AppMode;
  simulator: {
    mode?: AppMode;
    running: boolean;
    serverless?: boolean;
    intervalMs?: number;
  };
}

export interface AnalyticsData {
  speciesBreakdown: Array<{
    species: string;
    count: number;
    avg_health: number;
    total_carbon_kg: number;
    avg_height_cm: number;
  }>;
  healthBreakdown: Array<{ health_status: string; count: number }>;
  stageBreakdown: Array<{ survival_stage: string; count: number }>;
  hourlyEnvTrend: Array<{
    hour_bucket: string;
    soil_moisture_pct: number;
    air_temp_c: number;
    humidity_pct: number;
    soil_ph: number;
    rainfall_mm: number;
  }>;
  siteComparison: Array<{
    site_name: string;
    planted_trees: number;
    target_trees: number;
    carbon_kg: number;
    avg_health: number;
  }>;
}

export interface CropProfile {
  id: number;
  name: string;
  category: string;
  optimal_moisture_min: number;
  optimal_moisture_max: number;
  optimal_temp_min: number;
  optimal_temp_max: number;
  base_water_liters: number;
  heat_multiplier: number;
  soil_drainage_factor: number;
  ph_min: number;
  ph_max: number;
  description: string;
}

export interface FarmPlant {
  id: number;
  plant_code: string;
  name: string;
  crop_profile_id: number | null;
  crop_name?: string;
  crop_category?: string;
  optimal_moisture_min?: number;
  optimal_moisture_max?: number;
  optimal_temp_max?: number;
  base_water_liters?: number;
  site_id: number | null;
  site_name?: string;
  iot_device_id: string | null;
  row_zone: string;
  moisture_pct: number;
  temp_c: number;
  target_water_liters: number;
  last_watered_at: string | null;
}

export interface FarmPlantsResponse {
  plants: FarmPlant[];
  summary: {
    total_plants: number;
    dry_count: number;
    optimal_count: number;
    saturated_count: number;
    avg_moisture_pct: number;
  };
  watered_count?: number;
  total_liters?: number;
}

export interface AdaptiveWaterPlan {
  crop_name: string;
  optimal_moisture_range: [number, number];
  target_moisture_pct: number;
  observed_moisture_pct: number;
  observed_temp_c: number;
  moisture_deficit_pct: number;
  water_per_plant_liters: number;
  total_water_liters: number;
  plant_count: number;
  recommended_drip_minutes: number;
  status: string;
  urgency: string;
}

export interface PlantVisionScan {
  id: number;
  plant_name: string;
  crop_profile_id: number | null;
  crop_name?: string | null;
  health_score: number;
  diagnosis: string;
  status: string;
  green_ratio: number;
  yellow_ratio: number;
  brown_ratio: number;
  tips: string[];
  issues?: string[];
  biomarkers?: {
    green_pct: number;
    yellow_pct: number;
    brown_pct: number;
    brightness_pct: number;
  };
  image_preview?: string;
  scanned_at: string;
}

export interface UserProfile {
  id: number;
  name: string;
  role: string;
  organization: string;
  email: string;
  phone: string;
  preferred_site_id: number | null;
  preferred_site_name?: string | null;
  avatar_color: string;
  is_active: number;
  notes: string;
  created_at: string;
}

export interface MapArrangementCell {
  slot_index: number;
  row: number;
  col: number;
  tree_id?: number | null;
  tag_id?: string;
  label: string;
  health_status?: 'healthy' | 'needs_attention' | 'critical' | 'empty';
  iot_device_id?: string | null;
  moisture_hint?: number;
}

export interface MapTab {
  id: number;
  title: string;
  site_id: number | null;
  site_name?: string | null;
  site_region?: string | null;
  layout_mode: 'grid' | 'geo';
  rows_count: number;
  cols_count: number;
  row_spacing_m: number;
  col_spacing_m: number;
  arrangement: MapArrangementCell[];
  notes: string;
  sort_order: number;
  updated_at: string;
}

export interface PhoneSubscriber {
  id: number;
  label: string;
  phone_number: string;
  channel: 'sms' | 'whatsapp' | 'webhook' | 'ntfy';
  packet_format: 'compact' | 'json';
  auto_alerts: number;
  created_at: string;
}

export interface SmsGatewayConfig {
  provider: 'native' | 'ntfy' | 'fast2sms' | 'twilio' | 'webhook';
  webhook_url: string;
  twilio_sid: string;
  twilio_from: string;
  has_twilio_token: boolean;
}

export interface SmsMessageLog {
  id: number;
  phone_number: string;
  recipient_label: string;
  channel: string;
  packet_format: string;
  message_packet: string;
  payload_json: string;
  delivery_status: string;
  provider_response: string;
  sent_at: string;
  sms_uri?: string;
  whatsapp_uri?: string;
  ntfy_url?: string;
}

export interface EmailGatewayConfig {
  provider: 'mailto' | 'smtp' | 'resend';
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  from_email: string;
  has_smtp_pass: boolean;
  has_resend_key: boolean;
}

export interface EmailMessageLog {
  id: number;
  to_email: string;
  recipient_name: string;
  subject: string;
  body_text: string;
  delivery_status: string;
  provider_response: string;
  sent_at: string;
  mailto_uri?: string;
}

export interface BotanicalLookupResult {
  query: string;
  matched: boolean;
  scientific_name: string;
  canonical_name: string;
  family: string;
  genus: string;
  order: string;
  kingdom: string;
  match_type: string;
  confidence_pct: number;
  gbif_key: number | null;
  wikipedia_title: string;
  wikipedia_summary: string;
  wikipedia_url: string;
  thumbnail_url: string;
  source: string;
}

export interface BotanicalIdentifyResult {
  identified: boolean;
  identification_mode: string;
  provider_used: string;
  requires_vision_key: boolean;
  top_match: {
    scientific_name: string;
    common_names: string[];
    family: string;
    genus: string;
    score_pct: number;
  } | null;
  candidates: Array<{
    scientific_name: string;
    common_names: string[];
    family: string;
    genus: string;
    score_pct: number;
  }>;
  botanical: BotanicalLookupResult | null;
  matched_profile: CropProfile | null;
  notice?: string;
}
