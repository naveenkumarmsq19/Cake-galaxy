"use client";

import styles from "./MaintenanceScreen.module.css";

// Hardcoded maintenance flag; stays enabled until manually switched off.
export const MAINTENANCE_ENABLED = true;
const contact = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "").replace(/\D/g, "");
const whatsapp = /^91[6-9]\d{9}$/.test(contact)
  ? "https://wa.me/" + contact + "?text=" + encodeURIComponent("Hi Cake Galaxy! I'd like to enquire about a cake order.")
  : "";

export function MaintenanceScreen({ preview = false }) {
  return <section className={styles.screen} aria-label="Website maintenance">
    <div className={styles.card}>
      <div className={styles.copy}>
        <div className={styles.brand}>
          <img src="/images/cake-galaxy-sage-logo.webp" width="64" height="64" alt=""/>
          <div><strong>Cake Galaxy</strong><small>MADE FOR YOUR MOMENTS</small></div>
        </div>
        <span className={styles.status}><span aria-hidden="true"/> Service unavailable</span>
        {preview ? <h2 className={styles.heading}>Database migration issue</h2> : <h1 className={styles.heading}>Database migration issue</h1>}
        <p>Please check the DB Settings.</p>
        <div role="status" style={{padding:"12px 16px",width:"100%",border:"1px solid #e4c3bd",borderRadius:12,background:"#fff1ee",color:"#8b3026",fontWeight:600}}>Error 503 — Service temporarily unavailable</div>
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
  return <div className={styles.admin}>
    <div className="admin-card">
      <h2>Website maintenance</h2>
      <p>Customer storefront: <strong>{MAINTENANCE_ENABLED ? "Maintenance" : "Live"}</strong></p>
      <p className="admin-muted">Maintenance is enabled without a countdown or automatic reopening. Admin routes remain accessible. Disable the maintenance flags in MaintenanceScreen.jsx and both Cloudflare middleware copies, then redeploy to reopen. The database issue text is a configured notice, not a verified diagnosis.</p>
      {!whatsapp && <p role="status">WhatsApp contact not configured. Set NEXT_PUBLIC_SUPPORT_WHATSAPP to the verified customer ordering number (with country code) to show the WhatsApp ordering button.</p>}
      <p className="admin-muted">Customer screen preview:</p>
    </div>
    <MaintenanceScreen preview/>
  </div>;
}
