// Shapes returned by the FastAPI backend (see backend/app/services/sampler.py).

export type HealthStatus = "healthy" | "warning" | "critical";
export type MetricKey = "cpu" | "memory" | "disk" | "battery";

export interface CpuMetrics {
  percent: number;
  per_core: number[];
  cores_logical: number;
  cores_physical: number | null;
  frequency: { current: number; min: number | null; max: number | null } | null;
  load_avg: number[] | null;
  model: string | null;
}

export interface SwapMetrics {
  total: number;
  used: number;
  free: number;
  percent: number;
}

export interface MemoryMetrics {
  total: number;
  used: number;
  available: number;
  percent: number;
  swap: SwapMetrics | null;
}

export interface Partition {
  device: string;
  mountpoint: string;
  fstype: string;
  removable: boolean;
  total: number;
  used: number;
  free: number;
  percent: number;
  status?: HealthStatus;
}

export interface DiskIo {
  read_bytes: number;
  write_bytes: number;
  read_count: number;
  write_count: number;
  read_speed: number | null;
  write_speed: number | null;
}

export interface DiskMetrics {
  total: number;
  used: number;
  free: number;
  percent: number | null;
  system_mount: string | null;
  system: Partition | null;
  partitions: Partition[];
  io: DiskIo | null;
}

export interface NetworkInterface {
  name: string;
  is_up: boolean | null;
  speed_mbps: number | null;
  mtu: number | null;
  bytes_sent: number;
  bytes_recv: number;
}

export interface NetworkMetrics {
  bytes_sent: number;
  bytes_recv: number;
  packets_sent: number;
  packets_recv: number;
  errors_in: number;
  errors_out: number;
  drops_in: number;
  drops_out: number;
  upload_speed: number | null;
  download_speed: number | null;
  interfaces: NetworkInterface[];
}

export interface HealthCheck {
  metric: MetricKey;
  label: string;
  value: number;
  status: HealthStatus;
  warning: number;
  critical: number;
  message: string;
  subject?: string;
  /** "below": the metric is unhealthy when it drops under the thresholds (battery health). */
  direction?: "below";
}

export interface HealthReport {
  status: HealthStatus;
  checks: HealthCheck[];
  summary: string;
  disclaimer: string;
}

export type BatteryState = "charging" | "discharging" | "plugged_in" | "full";

/** Charge (psutil) + capacity/wear data read from the battery firmware. */
export interface BatteryInfo {
  percent: number | null;
  plugged_in: boolean | null;
  seconds_left: number | null;
  state: BatteryState | null;
  name: string | null;
  manufacturer: string | null;
  chemistry: string | null;
  capacity_unit: "mWh" | "mAh" | null;
  design_capacity: number | null;
  full_charge_capacity: number | null;
  current_capacity: number | null;
  health_percent: number | null;
  wear_percent: number | null;
  cycle_count: number | null;
  voltage_v: number | null;
  /** Signed watts: positive while charging, negative while discharging. */
  power_w: number | null;
  battery_count: number;
}

export interface Snapshot {
  timestamp: string;
  epoch: number;
  interval: number;
  cpu: CpuMetrics;
  memory: MemoryMetrics;
  disk: DiskMetrics;
  network: NetworkMetrics;
  system: { boot_time: string; uptime_seconds: number; process_count: number | null };
  health: HealthReport;
  battery: BatteryInfo | null;
}

export interface HistoryPoint {
  t: number;
  cpu: number;
  memory: number;
  swap: number | null;
  disk: number | null;
  upload: number | null;
  download: number | null;
  read: number | null;
  write: number | null;
  battery?: number | null;
  battery_power?: number | null;
}

export interface SystemInfo {
  hostname: string;
  os_name: string;
  os_version: string;
  os_release: string;
  platform: string;
  architecture: string | null;
  cpu_model: string | null;
  cpu_cores_logical: number;
  cpu_cores_physical: number | null;
  memory_total: number;
  python_version: string;
  python_implementation: string;
  psutil_version: string;
  boot_time: string;
  uptime_seconds: number;
  battery: BatteryInfo | null;
  temperatures: { sensor: string; current: number; high: number | null; critical: number | null }[] | null;
}

export interface Thresholds {
  warning: number;
  critical: number;
}

export interface AppSettings {
  refresh_interval: number;
  cpu: Thresholds;
  memory: Thresholds;
  disk: Thresholds;
  /** Battery health % below which it is Warning / Critical. */
  battery: Thresholds;
  auto_report: { enabled: boolean; interval_hours: number };
}

export interface ReportSummary {
  id: string;
  generated_at: string;
  source: "manual" | "automatic";
  status: HealthStatus;
  hostname: string;
  cpu_percent: number | null;
  memory_percent: number | null;
  disk_percent: number | null;
}

interface WindowStats {
  average: number | null;
  peak: number | null;
  minimum: number | null;
}

export interface Report {
  id: string;
  generated_at: string;
  source: "manual" | "automatic";
  app_version: string;
  health: HealthReport;
  system: {
    hostname: string;
    os_name: string;
    os_version: string;
    platform: string;
    architecture: string | null;
    cpu_model: string | null;
    python_version: string;
    boot_time: string;
    uptime_seconds: number;
    process_count: number | null;
  };
  cpu: {
    percent: number;
    cores_logical: number;
    cores_physical: number | null;
    frequency_mhz: number | null;
    max_frequency_mhz: number | null;
    history: WindowStats;
  };
  memory: {
    total: number;
    used: number;
    available: number;
    percent: number;
    swap: SwapMetrics | null;
    history: WindowStats;
  };
  disk: { total: number; used: number; free: number; percent: number | null; partitions: Partition[] };
  network: {
    bytes_sent: number;
    bytes_recv: number;
    upload_speed: number | null;
    download_speed: number | null;
    upload_history: WindowStats;
    download_history: WindowStats;
  };
  battery: BatteryInfo | null;
  window: { samples: number; duration_seconds: number; interval_seconds: number };
  notes: string[];
}

export type ConnectionState = "connecting" | "live" | "reconnecting" | "offline";

export interface Alert {
  id: string;
  metric: MetricKey;
  status: HealthStatus;
  message: string;
  time: number;
  read: boolean;
}
