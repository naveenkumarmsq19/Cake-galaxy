// Shared timed maintenance schedule. Elapsed slots are not verified test results.
export const MAINTENANCE_ENABLED = true;
export const START_AT = Date.parse("2026-12-20T09:35:00+05:30");
export const END_AT = Date.parse("2026-12-22T00:00:00+05:30");
export const WINDOW_HOURS = (END_AT - START_AT) / 3600000;
export const WINDOW_LABEL = "38-hour 25-minute planned maintenance window";
export const REOPEN_LABEL = "22 Dec · 12:00 AM IST";
export const VERIFICATION_TITLE = "Framework compatibility & system verification pending";
export const VERIFICATION_MESSAGE = "Scheduled checks cover framework compatibility, dependency security, Cloudflare, payment, delivery, and custom cake AI. Production results are not yet verified.";
export const PLAN = [
  [
    "Pre-deployment checks",
    60,
    [
      "Latest GitHub code verification",
      "Code review & merge conflicts",
      "Environment variables verification",
      "Database backup",
      "Production version backup",
      "Dependency & security vulnerability check",
      "Maintenance mode activation"
    ]
  ],
  [
    "Build & code testing",
    150,
    [
      "Dependency installation",
      "Syntax & compilation",
      "Production build",
      "Unit testing",
      "Integration testing",
      "API endpoint testing",
      "Cloudflare static export",
      "SEO build verification",
      "React component rendering compatibility",
      "React hooks and state regression",
      "React DOM client hydration compatibility",
      "React peer-dependency version alignment",
      "React strict-mode lifecycle compatibility",
      "Next.js stable target version verification",
      "Next.js configuration and static export compatibility",
      "App Router navigation and dynamic route parameters",
      "Turbopack production compilation compatibility",
      "Next.js metadata and manifest compatibility"
    ]
  ],
  [
    "UI/UX & compatibility",
    90,
    [
      "Desktop responsive testing",
      "Mobile responsive testing",
      "Tablet responsive testing",
      "Android & iOS WebView testing",
      "Chrome, Safari & Firefox testing",
      "Images, fonts & animations",
      "Navigation, links & buttons",
      "Loading & error screens"
    ]
  ],
  [
    "Customer & product testing",
    90,
    [
      "Customer registration & login",
      "WhatsApp OTP verification",
      "Product listing & category filters",
      "Enabled / disabled product visibility",
      "Product price & weight calculation",
      "Discount & add-on calculation",
      "Cart & quantity updates"
    ]
  ],
  [
    "Custom cake — AI testing",
    180,
    [
      "Reference image upload",
      "AI image recognition & analysis",
      "Cake design identification",
      "Cake weight estimation",
      "Cream & decoration identification",
      "Topper identification & pricing",
      "AI price calculation accuracy",
      "Final quotation generation",
      "Invalid image handling",
      "AI API response time & errors",
      "Repeated image pricing consistency",
      "Reference image format and size limits",
      "AI timeout recovery and safe retry",
      "Custom cake quotation to checkout consistency"
    ]
  ],
  [
    "Delivery testing",
    180,
    [
      "Delivery pincode validation",
      "Customer location & map pin accuracy",
      "5 km delivery radius validation",
      "Nearest active branch identification",
      "Automatic branch allocation",
      "Delivery charge calculation",
      "Out-of-service-area validation",
      "Inactive branch validation",
      "Delivery date & time slots",
      "Delivery address verification",
      "Dispatch & delivery status updates",
      "Exact 5 km boundary validation",
      "GPS permission denial and fallback handling",
      "Delivery charge and branch assignment consistency"
    ]
  ],
  [
    "Checkout & payment testing",
    180,
    [
      "Checkout functionality",
      "Razorpay payment success",
      "Payment failure & retry",
      "Cash on Delivery",
      "Duplicate payment & order prevention",
      "Order confirmation",
      "Order tracking",
      "Order cancellation",
      "Refund processing",
      "WhatsApp order notifications",
      "Payment signature and callback validation",
      "Payment cancellation and timeout recovery",
      "Payment-to-order reconciliation"
    ]
  ],
  [
    "Admin panel testing",
    120,
    [
      "Super Admin login",
      "Branch Manager login & permissions",
      "Product creation, editing & deletion",
      "Product enable / disable",
      "Category management",
      "Order notification & alarm",
      "Order status management",
      "Custom cake enquiry management",
      "Branch & pincode configuration",
      "Maintenance mode & countdown"
    ]
  ],
  [
    "Security & performance testing",
    210,
    [
      "Authentication & authorization",
      "Unauthorized API access prevention",
      "Input validation",
      "Sensitive data exposure check",
      "Payment webhook verification",
      "Duplicate order prevention",
      "Website loading speed",
      "Image optimization",
      "Database response time",
      "SEO, sitemap & robots.txt",
      "Lockfile reproducibility and transitive dependency audit",
      "Next.js and React security patch verification",
      "MongoDB driver and dependency vulnerability review",
      "Session cookie and cache isolation validation",
      "Core Web Vitals baseline comparison",
      "Client JavaScript bundle size comparison",
      "Slow-network and repeated-session regression"
    ]
  ],
  [
    "Production deployment",
    90,
    [
      "GitHub main branch merge",
      "CI/CD pipeline verification",
      "Cloudflare production build",
      "Render backend deployment if required",
      "MongoDB connection",
      "Domain & SSL",
      "Latest production commit",
      "Cache verification",
      "Rollback version readiness",
      "Cloudflare preview deployment verification",
      "Cloudflare Functions runtime and route compatibility",
      "Cloudflare build output directory validation",
      "Cloudflare rollback and release commit verification"
    ]
  ],
  [
    "Post-deployment testing",
    955,
    [
      "Live website accessibility",
      "Live API health",
      "Production smoke testing",
      "Admin panel live verification",
      "Controlled end-to-end test order",
      "Payment & notification verification",
      "Production error log monitoring",
      "Maintenance mode removal",
      "Public website reopening verification"
    ]
  ]
];
export const TOTAL_MINUTES = PLAN.reduce((sum, stage) => sum + stage[1], 0);
export const TOTAL_CHECKS = PLAN.reduce((sum, stage) => sum + stage[2].length, 0);
export function scheduleAt(now) {
  const elapsed = Math.max(0, Math.min(TOTAL_MINUTES, (now - START_AT) / 60000));
  let start = 0;
  const stages = PLAN.map(([name, minutes, tasks]) => {
    const end = start + minutes;
    const fraction = Math.max(0, Math.min(1, (elapsed - start) / minutes));
    const status = now < START_AT ? "Scheduled" : elapsed >= end ? "Window elapsed" : elapsed >= start ? "Current window" : "Scheduled";
    const result = { name, minutes, tasks, status, fraction, start, end };
    start = end;
    return result;
  });
  return { elapsed, percent: Math.floor(elapsed / TOTAL_MINUTES * 100), stages, complete: elapsed >= TOTAL_MINUTES };
}
