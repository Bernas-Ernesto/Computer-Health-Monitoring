import {
  BatteryMedium,
  Cpu,
  FileText,
  HardDrive,
  Info,
  LayoutDashboard,
  MemoryStick,
  Network,
  Settings,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/cpu", label: "CPU Monitoring", icon: Cpu },
  { to: "/memory", label: "Memory Monitoring", icon: MemoryStick },
  { to: "/disk", label: "Disk Storage", icon: HardDrive },
  { to: "/network", label: "Network Monitoring", icon: Network },
  { to: "/battery", label: "Battery Health", icon: BatteryMedium },
  { to: "/system", label: "System Information", icon: Info },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/settings", label: "Settings", icon: Settings },
];
