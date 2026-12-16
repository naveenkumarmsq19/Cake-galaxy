// Shared timed maintenance schedule. Elapsed slots are not verified test results.
export const MAINTENANCE_ENABLED = true;
export const START_AT = Date.parse("2026-12-17T03:16:00+05:30");
export const WINDOW_HOURS = 24;
export const END_AT = START_AT + WINDOW_HOURS * 60 * 60 * 1000;
export const REOPEN_LABEL = "18 Dec · 3:16 AM IST";
export const VERIFICATION_TITLE = "Payment gateway & delivery verification pending";
export const VERIFICATION_MESSAGE = "Extended maintenance for payment confirmation, gateway callbacks, delivery radius and branch allocation checks. Production results are not yet verified.";
export const PLAN = [
  [
    "Pre-deployment checks",
    45,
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
    90,
    [
      "Dependency installation",
      "Syntax & compilation",
      "Production build",
      "Unit testing",
      "Integration testing",
      "API endpoint testing",
      "Cloudflare static export",
      "SEO build verification"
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
    75,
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
      "Repeated image pricing consistency"
    ]
  ],
  [
    "Delivery testing",
    300,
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
      "Dispatch & delivery status updates"
    ]
  ],
  [
    "Checkout & payment testing",
    300,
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
      "WhatsApp order notifications"
    ]
  ],
  [
    "Admin panel testing",
    90,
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
    120,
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
      "SEO, sitemap & robots.txt"
    ]
  ],
  [
    "Production deployment",
    60,
    [
      "GitHub main branch merge",
      "CI/CD pipeline verification",
      "Cloudflare production build",
      "Render backend deployment if required",
      "MongoDB connection",
      "Domain & SSL",
      "Latest production commit",
      "Cache verification",
      "Rollback version readiness"
    ]
  ],
  [
    "Post-deployment testing",
    90,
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
