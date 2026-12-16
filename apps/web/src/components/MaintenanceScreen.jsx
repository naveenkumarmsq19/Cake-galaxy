"use client";

import { useEffect, useState } from "react";
import styles from "./MaintenanceScreen.module.css";

import { MAINTENANCE_ENABLED, START_AT, END_AT, REOPEN_LABEL, scheduleAt } from "./maintenance-plan.mjs";
export { MAINTENANCE_ENABLED };
export function useMaintenanceRemaining(initial = 13 * 60 * 60 * 1000) {
  const [remaining, setRemaining] = useState(initial);
  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, END_AT - Date.now()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  return remaining;
}
const twoDigits = (value) => String(value).padStart(2, "0");
function Countdown({ remaining }) {
  const seconds = Math.ceil(remaining / 1000);
  const parts = [[Math.floor(seconds / 3600), "Hours"], [Math.floor(seconds / 60) % 60, "Minutes"], [seconds % 60, "Seconds"]];
  return <div className={styles.countdown}>
    <span className={styles.countLabel}>{remaining > 0 ? "Expected reopening in" : "Maintenance window ended"}</span>
    <div className={styles.digits} role="timer" aria-label={parts.map(([n, label]) => n + " " + label).join(", ")}>
      {parts.map(([n, label]) => <div className={styles.timeUnit} key={label}><strong>{twoDigits(n)}</strong><small>{label}</small></div>)}
    </div>
    <small className={styles.reopen}>Expected reopening: {REOPEN_LABEL}</small>
  </div>;
}
const contact = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
const whatsapp = /^91[6-9]\d{9}$/.test(contact)
  ? "https://wa.me/" + contact + "?text=" + encodeURIComponent("Hi Cake Galaxy! I'd like to enquire about a cake order.")
  : "";

function QualityTimeline({ remaining }) {
  const plan = scheduleAt(END_AT - remaining);
  return <section className={styles.qa} aria-label="Planned testing schedule">
    <div role="status" style={{width:"100%",border:"1px solid #e4c3bd",borderRadius:12,padding:12,background:"#fff1ee",color:"#8b3026",fontSize:13}}><strong>Dependency security audit failed</strong><p style={{fontSize:12,margin:"4px 0",color:"#8b3026"}}>{plan.remediation ? "Security remediation window — " + Math.ceil(plan.remediationRemaining / 60000) + " minutes remaining. Testing restarts after this scheduled window." : "Scheduled remediation window elapsed. Verification of the fix is pending; the testing schedule has restarted."}</p></div>
    <div className={styles.qaHead}><strong>Testing &amp; deployment schedule</strong><b>{plan.percent}%</b></div>
    <progress className={styles.qaProgress} max="100" value={plan.percent} aria-label="Elapsed maintenance time"/>
    <small>{plan.complete ? "Scheduled maintenance window completed." : "12-hour planned maintenance window"} · Time elapsed, not test pass rate.</small>
    {plan.stages.map(stage => <details key={stage.name} className={styles.qaStage}>
      <summary><span>{stage.name}<small>{stage.minutes} min · {stage.tasks.length} checks</small></span><span className={styles.qaState} data-state={stage.status}>{stage.status}</span></summary>
      <progress className={styles.qaProgress} max="1" value={stage.fraction} aria-label={stage.name + " planned time elapsed"}/>
      <ul>{stage.tasks.map(task => <li key={task}>{task}</li>)}</ul>
    </details>)}
    <small>Schedule estimates only. Individual test results require verification.</small>
  </section>;
}

export function MaintenanceScreen({ preview = false }) {
  const remaining = useMaintenanceRemaining();
  return <section className={styles.screen} aria-label="Website maintenance">
    <div className={styles.card}>
      <div className={styles.copy}>
        <div className={styles.brand}>
          <img src="/images/cake-galaxy-sage-logo.webp" width="64" height="64" alt=""/>
          <div><strong>Cake Galaxy</strong><small>MADE FOR YOUR MOMENTS</small></div>
        </div>
        <span className={styles.status}><span aria-hidden="true"/> Scheduled maintenance</span>
        {preview ? <h2 className={styles.heading}>Something sweet is baking.</h2> : <h1 className={styles.heading}>Something sweet is baking.</h1>}
        <p>We're making your online cake ordering experience even better. Our website is taking a short break, but the celebrations don't have to.</p>
        <Countdown remaining={remaining}/>
        <QualityTimeline remaining={remaining}/>
        {whatsapp ? <a className={styles.action} href={whatsapp} target="_blank" rel="noopener noreferrer">Order via WhatsApp <span aria-hidden="true">↗</span></a> : <p className={styles.contactNote}>For cake orders, please visit your nearest Cake Galaxy store.</p>}
        <small className={styles.thanks}>Thank you for your patience. See you soon!</small>
      </div>
      <div className={styles.art} aria-hidden="true">
        <img src="/images/celebration-banner.webp" alt="" />
        <span>Freshly baked. Worth the wait.</span>
      </div>
    </div>
  </section>;
}

export function MaintenanceAdmin() {
  const remaining = useMaintenanceRemaining();
  return <div className={styles.admin}>
    <div className="admin-card">
      <h2>Website maintenance</h2>
      <p>Customer storefront: <strong>{MAINTENANCE_ENABLED && remaining > 0 ? "Maintenance" : "Live"}</strong></p>
      <p className="admin-muted">Maintenance is enabled until 17 Dec 2026, 3:35:50 AM IST. The customer storefront automatically returns after the deadline. Admin routes remain accessible. Change MAINTENANCE_ENABLED in MaintenanceScreen.jsx and rebuild to disable early.</p>
      {!whatsapp && <p role="status">WhatsApp contact not configured. Set NEXT_PUBLIC_SUPPORT_WHATSAPP to the verified customer ordering number (with country code) to show the WhatsApp ordering button.</p>}
      <p className="admin-muted">Previous release checks (commit f299859, run 49666991799): automated functional/build, static export, SEO and delivery-radius unit checks passed; dependency vulnerability inventory failed (2 critical, 1 moderate). The one-hour remediation window is scheduled, not a confirmed fix. Current release and manual tests are not verified. Scheduled time does not establish a pass.</p>
      <p className="admin-muted">Customer screen preview:</p>
    </div>
    <MaintenanceScreen preview/>
  </div>;
}
