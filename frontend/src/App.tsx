import { MotionConfig } from "motion/react";
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { DashboardSkeleton } from "./components/ui/Skeleton";
import { MonitorProvider } from "./context/MonitorProvider";
import { SettingsProvider } from "./context/SettingsProvider";
import { TermsGate } from "./context/TermsGate";
import { DashboardLayout } from "./layouts/DashboardLayout";

// Each page is its own chunk; the shell (layout, providers) loads first.
const pages = {
  overview: lazy(() => import("./pages/OverviewPage")),
  cpu: lazy(() => import("./pages/CpuPage")),
  memory: lazy(() => import("./pages/MemoryPage")),
  disk: lazy(() => import("./pages/DiskPage")),
  network: lazy(() => import("./pages/NetworkPage")),
  battery: lazy(() => import("./pages/BatteryPage")),
  system: lazy(() => import("./pages/SystemInfoPage")),
  reports: lazy(() => import("./pages/ReportsPage")),
  settings: lazy(() => import("./pages/SettingsPage")),
  notFound: lazy(() => import("./pages/NotFoundPage")),
};

function page(Component: LazyExoticComponent<ComponentType>) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Component />
    </Suspense>
  );
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <DashboardLayout />,
    children: [
      { index: true, element: page(pages.overview) },
      { path: "cpu", element: page(pages.cpu) },
      { path: "memory", element: page(pages.memory) },
      { path: "disk", element: page(pages.disk) },
      { path: "network", element: page(pages.network) },
      { path: "battery", element: page(pages.battery) },
      { path: "system", element: page(pages.system) },
      { path: "reports", element: page(pages.reports) },
      { path: "settings", element: page(pages.settings) },
      { path: "*", element: page(pages.notFound) },
    ],
  },
]);

export default function App() {
  return (
    // reducedMotion="user" honours the OS "reduce motion" accessibility setting.
    <MotionConfig reducedMotion="user">
      {/* Nothing below the gate (API calls, WebSocket) runs until the terms are accepted. */}
      <TermsGate>
        <SettingsProvider>
          <MonitorProvider>
            <RouterProvider router={router} />
          </MonitorProvider>
        </SettingsProvider>
      </TermsGate>
    </MotionConfig>
  );
}
