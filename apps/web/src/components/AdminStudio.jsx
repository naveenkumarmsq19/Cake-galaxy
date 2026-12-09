"use client";

import { useEffect, useState } from "react";
import { approvedWeightsKg, money } from "@cake-galaxy/catalog";

const label = value => String(value).replaceAll("_", " ");
const toggle = (values, key) => values.includes(key) ? values.filter(value => value !== key) : [...values, key];

function Checks({ options, selected, change, display = label }) {
  return <div className="admin-checks">{options.map(key => <label key={key}>
    <input type="checkbox" checked={selected.includes(key)} onChange={() => change(toggle(selected, key))}/>{display(key)}
  </label>)}</div>;
}

function Weight({ value, change }) {
  return <select aria-label="Weight in kg" value={value} onChange={e => change(Number(e.target.value))}>
    {approvedWeightsKg.map(size => <option key={size} value={size}>{size} kg</option>)}
  </select>;
}

function Rates({ entries, change, structure = false }) {
  return Object.entries(entries).map(([key, entry]) => {
    const patch = fields => change({ ...entries, [key]: { ...entry, ...fields } });
    const fixed = ["paper_print", "photo_print"].includes(key);
    const modes = ["unsupported", "included", "flat", "set", ...(fixed ? [] : ["piece", "half_kg"])];
    return <div className="studio-rate" key={key}>
      <strong>{label(key)}</strong>
      {structure ? <label><input type="checkbox" checked={entry.supported}
        onChange={e => patch({ supported: e.target.checked })}/> Supported</label> :
        <select aria-label={label(key) + " pricing"} value={entry.mode} onChange={e => patch({ mode: e.target.value })}>
          {modes.map(mode => <option key={mode} value={mode}>{({ piece: "Per piece", half_kg: "Per 500 g", set: "One set per cake" })[mode] || label(mode)}</option>)}
        </select>}
      <label>Price (₹)<input type="number" min="0" step="0.01" required
        disabled={!structure && ["unsupported", "included"].includes(entry.mode)}
        value={entry.paise === "" ? "" : entry.paise / 100}
        onChange={e => patch({ paise: e.target.value === "" ? "" : Math.round(Number(e.target.value) * 100) })}/></label>
      <label>Minimum<Weight value={entry.minimumKg} change={minimumKg => patch({ minimumKg })}/></label>
    </div>;
  });
}

export default function AdminStudio({ request, products, branches, apiRoot }) {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    request("studio").then(setData).catch(error => setMessage(error.message));
  }, [request]);
  if (!data) return <p role="status">{message || "Loading pricing…"}</p>;
  const { rules, version, analyses, quotes } = data;
  const cakes = products.filter(p => p.unit === "kg" && !p.photo && !p.deletedAt && p.active);
  const update = patch => { setData({ ...data, rules: { ...rules, ...patch } }); setMessage(""); };
  const changeBranch = (code, config) => update({ branches: [...rules.branches.filter(b => b.code !== code), ...(config ? [config] : [])] });
  function changeDesign(productId, flavours) {
    const designs = rules.designs.filter(entry => entry.productId !== productId);
    if (flavours) designs.push({ productId, flavours });
    update({ designs });
  }
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const cleaned = { ...rules, designs: rules.designs.map(d => ({ ...d, flavours: d.flavours.map(f => f.trim()).filter(Boolean) })) };
      const result = await request("studio", "PUT", { version, rules: cleaned });
      setData({ ...data, version: result.version, rules: cleaned });
      setMessage("Saved pricing version " + result.version);
    } catch (error) { setMessage(error.message); }
    finally { setSaving(false); }
  }
  return <div className="studio-admin">
    <form onSubmit={save}>
      <fieldset disabled={saving}>
        <div className="admin-card">
          <h2>Design collection</h2>
          <p>Upload images and set sizes and selling prices in Products. Select the cakes to feature here. Each listed flavour uses that design’s catalogue price.</p>
          <div className="admin-fields"><label>Add a design<select value="" onChange={e => {
            const cake = cakes.find(p => p.id === e.target.value);
            if (cake) changeDesign(cake.id, [cake.flavour]);
          }}><option value="">Choose a product</option>
            {cakes.filter(p => !rules.designs.some(d => d.productId === p.id)).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}
          </select></label></div>
          {rules.designs.map(d => <div className="admin-fields" key={d.productId}>
            <label>{cakes.find(p => p.id === d.productId)?.name || d.productId} · flavours separated by commas
              <input required value={d.flavours.join(",")} onChange={e => changeDesign(d.productId, e.target.value.split(","))}/>
            </label>
            <button type="button" className="admin-text" onClick={() => changeDesign(d.productId, null)}>Remove from collection</button>
          </div>)}
        </div>
        <div className="admin-card">
          <h2>Reference uploads · Version {version}</h2>
          <p>{data.configured ? "Vision provider configured." : "Configure a server-side vision provider and model before opening uploads."}</p>
          <div className="admin-checks"><label><input type="checkbox" checked={rules.enabled}
            onChange={e => update({ enabled: e.target.checked })}/> Enable automatic quotes</label></div>
          <div className="admin-fields"><label>Catalogue base price
            <select value={rules.discount} onChange={e => update({ discount: e.target.value })}>
              <option value="pending">Awaiting approval</option><option value="none">Use list price</option>
              <option value="catalogue">10% off the base from 1 kg</option>
            </select></label></div>
          <p>Approved flavours · Edit base prices in Products</p>
          <Checks options={cakes.map(p => p.id)} selected={rules.flavours}
            display={id => cakes.find(p => p.id === id).name} change={flavours => update({ flavours })}/>
          <p>Shapes</p><Checks options={data.shapes} selected={rules.shapes} change={shapes => update({ shapes })}/>
          <p>Finishes</p><Checks options={data.finishes} selected={rules.finishes} change={finishes => update({ finishes })}/>
          {Object.entries(data.tierWeights).map(([tier, weights]) => <div key={tier}><p>Tier count · {tier}</p>
            <Checks options={weights} selected={rules.weights[tier]} display={size => size + " kg"}
              change={values => update({ weights: { ...rules.weights, [tier]: values } })}/></div>)}
        </div>
        <details className="admin-card"><summary>Decorations and charges</summary>
          <Rates entries={rules.charges} change={charges => update({ charges })}/>
        </details>
        <details className="admin-card"><summary>Structural requirements and labour</summary>
          <Rates structure entries={rules.structures} change={structures => update({ structures })}/>
        </details>
        <details className="admin-card"><summary>Fondant surcharge on list price</summary>
          {rules.slabs.map((band, i) => <div className="admin-fields" key={i}>
            {["upTo", "percent"].map(key => <label key={key}>{key === "upTo" ? "Coverage up to (%)" : "Surcharge (%)"}
              <input type="number" min="0" max="100" required value={band[key]} onChange={e =>
                update({ slabs: rules.slabs.map((b, n) => i === n ? { ...b, [key]: Number(e.target.value) } : b) })}/>
            </label>)}
          </div>)}
        </details>
        <details className="admin-card"><summary>Branch preparation capabilities</summary>
          {branches.map(({ code, name }) => {
            const entry = rules.branches.find(b => b.code === code);
            const patch = changes => changeBranch(code, { ...entry, ...changes });
            return <div key={code}>
              <p><label><input type="checkbox" checked={Boolean(entry)} onChange={e =>
                changeBranch(code, e.target.checked ? { code, maxKg: 1, structures: ["standard"], finishes: ["cream"] } : null)}/> {name}</label></p>
              {entry && <><label>Maximum weight <Weight value={entry.maxKg} change={maxKg => patch({ maxKg })}/></label>
                <Checks options={Object.keys(rules.structures)} selected={entry.structures} change={structures => patch({ structures })}/>
                <Checks options={data.finishes} selected={entry.finishes} change={finishes => patch({ finishes })}/></>}
            </div>;
          })}
        </details>
        <button className="admin-primary" type="submit">{saving ? "Saving…" : "Save new version"}</button>
        <p role="status">{message}</p>
      </fieldset>
    </form>
    <div className="admin-card"><h2>Recent analysis activity</h2>
      {analyses.map(row => <details key={row.id}>
        <summary>{new Date(row.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST · {row.state} · {row.usage?.calls || 0} calls · {row.hits} cache hits</summary>
        <p>{row.usage?.model} · {row.elapsedMs} ms · {row.usage?.input} input / {row.usage?.output} output tokens · {row.usage?.costUsd == null ? "Cost unavailable" : "$" + row.usage.costUsd.toFixed(5)}</p>
        {row.result && <><a className="admin-image-link" href={apiRoot + "/admin/studio/images/" + row.id} target="_blank" rel="noreferrer">View reference</a>
          <pre>{JSON.stringify(row.result, null, 2)}</pre></>}
      </details>)}
      <h2>Recent quotes</h2>
      {quotes.map(q => <details key={q.id}><summary>{q.flavour} · {q.size} kg · {money(q.breakdown.amount)} · v{q.version}</summary>
        <pre>{JSON.stringify(q, null, 2)}</pre></details>)}
    </div>
  </div>;
}
