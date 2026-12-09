"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { images, money, unitPrice } from "@cake-galaxy/catalog";
import { useStore, Icon } from "../components/Storefront";
import { orderLine } from "../components/bagPricing.mjs";
import PhoneVerification from "../components/PhoneVerification";
import CakeLoader from "../components/CakeLoader";
import { imageDelivery } from "../components/imageDelivery.mjs";
import styles from "./CakeStudio.module.css";

function Weights({ weights, size, onChange, disabled }) {
  return <fieldset className={styles.weights} disabled={disabled}>
    <legend>Cake weight</legend>
    <div className="option-row">{weights.map(kg => <label className="choice" key={kg}>
      <input type="radio" name="design-weight" checked={size === kg} onChange={() => onChange(kg)}/>
      <span>{kg === 0.5 ? "500 g" : kg + " kg"}</span>
    </label>)}</div>
  </fieldset>;
}

function Collection({ designs }) {
  const { catalog, addItem } = useStore();
  const router = useRouter();
  const entries = designs.map(entry => ({ ...entry, product: catalog.find(p => p.id === entry.productId) }))
    .filter(entry => entry.product?.unit === "kg" && !entry.product.photo && entry.product.weights.length);
  const [selection, setSelection] = useState({});
  const chosen = entries.find(item => item.productId === selection.id) || entries[0];
  if (!chosen) return <div className="panel"><p>Our design collection is being updated.</p>
    <Link className="text-link" href="/shop">Browse available cakes →</Link></div>;
  const { product, flavours } = chosen;
  const size = product.weights.includes(selection.size) ? selection.size : product.weights[0];
  const flavour = flavours.includes(selection.flavour) ? selection.flavour : flavours[0];
  const item = { productId: product.id, flavour: product.flavour, designFlavour: flavour, size, quantity: 1, addons: [] };
  return <>
    {entries.length > 1 && <div className={styles.gallery}>{entries.map(({ product: cake }) =>
      <button key={cake.id} type="button" aria-pressed={cake.id === product.id} onClick={() => setSelection({ id: cake.id })}>
        <img {...imageDelivery(cake.image, "102px", [120, 240])} alt=""/>{cake.name}
      </button>)}</div>}
    <div className={styles.layout}>
      <img className={styles.preview} {...imageDelivery(product.image, "(max-width: 680px) 95vw, 50vw")} alt={product.name}/>
      <div className={styles.fields}>
        <h2>{product.name}</h2>
        <label>Flavour<select value={flavour} onChange={e => setSelection({ ...selection, flavour: e.target.value })}>
          {flavours.map(name => <option key={name}>{name}</option>)}
        </select></label>
        <Weights weights={product.weights} size={size} onChange={size => setSelection({ ...selection, size })}/>
        <strong className="detail-price">{money(unitPrice(item, product))}</strong>
        <button className="button full" onClick={() => { addItem(item); router.push("/cart"); }}>Add to bag <Icon name="bag"/></button>
      </div>
    </div>
  </>;
}

function UploadDesign() {
  const { api, session, sessionLoaded, addItem, catalog } = useStore();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [preview, setPreview] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [selection, setSelection] = useState({});
  const [quote, setQuote] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const flavour = analysis?.flavours.find(p => p.id === selection.productId);
  async function price(result, productId, size) {
    setSelection({ productId, size });
    setQuote(null);
    setError("");
    setBusy("Calculating your cake price…");
    try {
      const next = await api("/studio/quotes", { method: "POST", body: { analysisId: result.analysisId, productId, size } });
      setQuote(next);
    } catch (error) { setError(error.message); }
    finally { setBusy(""); }
  }
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy) return;
    setError("");
    setQuote(null);
    setAnalysis(null);
    setPreview("");
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError("Choose a JPG, PNG or WebP file up to 5 MB.");
      return;
    }
    const data = new FormData();
    data.append("reference", file);
    setPreview(URL.createObjectURL(file));
    setBusy("Checking the cake and its decorations…");
    try {
      const result = await api("/studio/analyse", { method: "POST", formData: data });
      const first = result.flavours[0];
      setAnalysis(result);
      await price(result, first.id, first.weights[0]);
    } catch (error) { setError(error.message); setBusy(""); }
  }
  async function add() {
    setBusy("Confirming your price…");
    setError("");
    try {
      const item = await api("/studio/bag", { method: "POST", body: orderLine({ ...quote, quantity: 1 }) });
      if (!catalog.some(product => product.id === item.productId && product.weights.includes(item.size)))
        throw new Error("The flavour list changed. Refresh this page and try again.");
      addItem(item);
      router.push("/cart");
    } catch (error) { setError(error.message); setBusy(""); }
  }
  return <div className={styles.layout}>
    <img className={styles.preview} src={preview || images.custom} alt={preview ? "Your reference cake" : "Berry celebration cake"}/>
    <div className={styles.fields}>
      {!sessionLoaded ? <CakeLoader size="small" label="Checking account…"/> : !session.authenticated ?
        <><h2>Verify your mobile number</h2><p>Sign in to keep your cake photo and quote private.</p>
          <PhoneVerification phone={phone} onPhoneChange={setPhone}/></> :
        <>
          <label className={styles.upload}>{preview ? "Choose another photo" : "Upload a cake photo"}
            <input type="file" disabled={Boolean(busy)} onChange={upload} accept="image/jpeg,image/png,image/webp"/>
            <small>JPG, PNG or WebP · Up to 5 MB</small>
          </label>
          {!preview && <p className="subtle">Use a clear photo of the whole cake. AI checks the design for sizing and pricing.</p>}
          {flavour && <>
            <label>Flavour<select value={flavour.id} disabled={Boolean(busy)} onChange={e => {
              const next = analysis.flavours.find(p => p.id === e.target.value);
              price(analysis, next.id, next.weights.includes(selection.size) ? selection.size : next.weights[0]);
            }}>{analysis.flavours.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <Weights weights={flavour.weights} size={selection.size} disabled={Boolean(busy)}
              onChange={size => price(analysis, flavour.id, size)}/>
          </>}
          {busy && <CakeLoader variant="progress" size="small" label={busy}/>}
          {quote && <><strong className="detail-price" aria-live="polite">{money(quote.quotedPaise)}</strong>
            <span className="subtle">Cake price valid until {new Date(quote.expiresAt).toLocaleTimeString("en-IN", {
              hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST. Delivery and tax at checkout.</span>
            <button className="button full" disabled={Boolean(busy)} onClick={add}>Add to bag <Icon name="bag"/></button></>}
          {error && <p className="form-message" role="alert">{error}</p>}
          {error && flavour && <button className="button outline" onClick={() => price(analysis, flavour.id, selection.size)}>Refresh price</button>}
        </>}
    </div>
  </div>;
}

export default function CakeStudio() {
  const { api, session } = useStore();
  const [studio, setStudio] = useState(null);
  const [mode, setMode] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api("/studio").then(data => { if (active) setStudio(data); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return <div className={"wrap page " + styles.studio}>
    <div className="breadcrumb"><Link href="/">Home</Link><span>/</span>Design Cake</div>
    <h1>Design your cake</h1>
    <div className={styles.paths}>
      {[["collection", "Explore Our Designs", images.floral], ["upload", "Upload Your Own Design", images.custom]].map(([key, label, image]) =>
        <button type="button" aria-pressed={mode === key} key={key} onClick={() => setMode(key)}>
          <img alt="" src={image}/><span>{label}</span><Icon name="arrow"/>
        </button>)}
    </div>
    {failed ? <p role="alert">Design Cake is temporarily unavailable. <Link className="text-link" href="/shop">Shop cakes</Link></p> :
      !studio ? <CakeLoader label="Loading designs…" size="small"/> :
      mode === "collection" ? <Collection designs={studio.designs}/> :
      mode === "upload" && (studio.enabled ? <UploadDesign key={session.phone}/> :
        <div className="panel"><p>Reference uploads are currently unavailable.</p>
          <button className="button outline" onClick={() => setMode("collection")}>Explore Our Designs</button></div>)}
  </div>;
}
