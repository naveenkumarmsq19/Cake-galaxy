"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Header, Footer } from "./Storefront";
import SmartChat from "./SmartChat";
import { MaintenanceScreen, MAINTENANCE_ENABLED } from "./MaintenanceScreen";

export default function SiteShell({ children }) {
  const path = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (path === "/admin" || path.startsWith("/admin/")) return <main id="main">{children}</main>;
  if (MAINTENANCE_ENABLED && mounted) return <main id="main"><MaintenanceScreen/></main>;
  return <><a className="skip-link" href="#main">Skip to content</a><Header/><main id="main">{children}</main><Footer/><SmartChat/></>;
}
