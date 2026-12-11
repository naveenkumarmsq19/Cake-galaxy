"use client";

import styles from "./MaintenanceScreen.module.css";

// Hardcoded release switch: set true and rebuild to pause the customer storefront.
// Keep false until the customer-facing WhatsApp contact is verified.
export const MAINTENANCE_ENABLED = false;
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
        <span className={styles.status}><span aria-hidden="true"/> Scheduled maintenance</span>
        {preview ? <h2 className={styles.heading}>Something sweet is baking.</h2> : <h1 className={styles.heading}>Something sweet is baking.</h1>}
        <p>We're making your online cake ordering experience even better. Our website is taking a short break, but the celebrations don't have to.</p>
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
      <p className="admin-muted">This release uses a hardcoded setting. Change MAINTENANCE_ENABLED in MaintenanceScreen.jsx and rebuild to change the live storefront. Admin routes remain accessible.</p>
      {!whatsapp && <p role="status">WhatsApp contact not configured. Set NEXT_PUBLIC_SUPPORT_WHATSAPP to the verified customer ordering number (with country code) before enabling maintenance.</p>}
      <p className="admin-muted">Customer screen preview:</p>
    </div>
    <MaintenanceScreen preview/>
  </div>;
}
