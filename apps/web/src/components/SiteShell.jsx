"use client";

import { usePathname } from "next/navigation";
import { Header, Footer } from "./Storefront";
import SmartChat from "./SmartChat";
import { MaintenanceScreen, MAINTENANCE_ENABLED, useMaintenanceRemaining } from "./MaintenanceScreen";

export default function SiteShell({ children }) {
  const path = usePathname();
  const remaining = useMaintenanceRemaining(0);
  if (path === "/admin" || path.startsWith("/admin/")) return <main id="main">{children}</main>;
  if (MAINTENANCE_ENABLED && remaining > 0) return <main id="main"><MaintenanceScreen/></main>;
  return <><a className="skip-link" href="#main">Skip to content</a><Header/><main id="main">{children}</main><Footer/><SmartChat/></>;
}
