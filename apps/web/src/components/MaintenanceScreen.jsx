"use client";

import { useEffect, useState } from "react";
import styles from "./MaintenanceScreen.module.css";

// Hardcoded release switch: set true and rebuild to pause the customer storefront.
// Fixed shared maintenance window, 18 hours 37 minutes total, including the 7-hour extension.
// Redeploy after reconnecting Cloudflare Pages Git integration; original deadline unchanged.
export const MAINTENANCE_ENABLED = true;
const START_AT = Date.parse("2026-12-11T06:46:29+05:30");
const END_AT = Date.parse("2026-12-12T01:23:29+05:30");
export function useMaintenanceRemaining(initial = END_AT - START_AT) {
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
    <span className={styles.countLabel}>{remaining > 0 ? "We will be live in" : "Maintenance window ended"}</span>
    <div className={styles.digits} role="timer" aria-label={parts.map(([n, label]) => n + " " + label).join(", ")}>
      {parts.map(([n, label]) => <div className={styles.timeUnit} key={label}><strong>{twoDigits(n)}</strong><small>{label}</small></div>)}
    </div>
    <small className={styles.reopen}>Expected reopening: 12 Dec · 1:23 AM IST</small>
  </div>;
}
const contact = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
const whatsapp = /^91[6-9]\d{9}$/.test(contact)
  ? "https://wa.me/" + contact + "?text=" + encodeURIComponent("Hi Cake Galaxy! I'd like to enquire about a cake order.")
  : "";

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
      <p className="admin-muted">Maintenance is enabled until 12 Dec 2026, 1:23:29 AM IST. The customer storefront automatically returns after the deadline. Admin routes remain accessible. Change MAINTENANCE_ENABLED in MaintenanceScreen.jsx and rebuild to disable early.</p>
      {!whatsapp && <p role="status">WhatsApp contact not configured. Set NEXT_PUBLIC_SUPPORT_WHATSAPP to the verified customer ordering number (with country code) to show the WhatsApp ordering button.</p>}
      <p className="admin-muted">Customer screen preview:</p>
    </div>
    <MaintenanceScreen preview/>
  </div>;
}
