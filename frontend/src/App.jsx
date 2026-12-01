import React, { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  STAGES, ROLE_LABELS, connectWallet, hasWallet, loadRoles, loadBatches, loadHives, loadTrace,
  readContract, short, fmtDate, errMsg, fingerprintReport, sha256Hex,
} from "./chain.js";

const ro = readContract();

/* ----------------------------- small helpers ----------------------------- */
const Badge = ({ stage }) => <span className={`badge s${stage}`}>{STAGES[stage]}</span>;

function Field({ label, ...p }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input {...p} />
    </label>
  );
}

/* --------------------------- public verification -------------------------- */
function Verify({ initialId }) {
  const [batchId, setBatchId] = useState(initialId || "");
  const [trace, setTrace] = useState(null);
  const [qr, setQr] = useState("");
  const [err, setErr] = useState("");
  const [fileMsg, setFileMsg] = useState("");

  const search = useCallback(async (idv) => {
    setErr(""); setTrace(null); setFileMsg("");
    if (!idv) return;
    try {
      const t = await loadTrace(ro, Number(idv));
      setTrace(t);
      const url = `${location.origin}${location.pathname}?batch=${idv}`;
      setQr(await QRCode.toDataURL(url, { margin: 1, width: 180 }));
    } catch (e) {
      setErr(errMsg(e) === "NotFound" ? "Lot introuvable." : "Lecture impossible : " + errMsg(e));
    }
  }, []);

  useEffect(() => { if (initialId) search(initialId); }, [initialId, search]);

  const checkFile = async (file) => {
    if (!file || !trace) return;
    const rep = trace.batch.report;
    if (!rep.startsWith("sha256:")) return setFileMsg("Rapport stocké sur IPFS : ouvrez-le via le lien ci-dessus.");
    const h = "sha256:" + (await sha256Hex(file));
    setFileMsg(h === rep ? "✅ Le fichier correspond exactement au rapport enregistré." : "❌ Le fichier ne correspond PAS au rapport enregistré.");
  };

  return (
    <section>
      <h2>Vérifier un lot</h2>
      <form className="row" onSubmit={(e) => { e.preventDefault(); search(batchId); }}>
        <Field label="Numéro de lot" type="number" min="1" value={batchId} onChange={(e) => setBatchId(e.target.value)} />
        <button>Vérifier</button>
      </form>
      {err && <p className="error">{err}</p>}
      {trace && (
        <div className="card">
          <div className={`verdict ${trace.authentic ? "ok" : "ko"}`}>
            {trace.authentic ? "✅ Miel authentique : lot certifié par le laboratoire" : "❌ Lot non authentique (rejeté ou non certifié)"}
          </div>
          <div className="grid">
            <div>
              <p><b>Lot n°{trace.batch.id}</b> <Badge stage={trace.batch.stage} /></p>
              <p>Type : {trace.batch.type} · {trace.batch.grams} g</p>
              <p>Récolté le : {fmtDate(trace.batch.harvestDate)}</p>
              {trace.batch.lot && <p>Lot de fabrication : {trace.batch.lot} ({trace.batch.units} pots)</p>}
              <p>Ruche : {trace.hive.name} · {trace.hive.location} · {trace.hive.flora}</p>
              <p>Apiculteur : <code>{short(trace.hive.beekeeper)}</code></p>
              <p>Rapport labo : {trace.batch.report.startsWith("ipfs:")
                ? <a href={`https://ipfs.io/ipfs/${trace.batch.report.slice(5)}`} target="_blank" rel="noreferrer">ouvrir sur IPFS</a>
                : <code>{trace.batch.report || "—"}</code>}</p>
              <label className="field"><span>Contrôler un rapport (fichier)</span>
                <input type="file" onChange={(e) => checkFile(e.target.files[0])} /></label>
              {fileMsg && <p>{fileMsg}</p>}
            </div>
            {qr && <div className="qr"><img src={qr} alt="QR" /><small>QR du lot</small></div>}
          </div>
          <h3>Historique ({trace.count} événements)</h3>
          <ol className="timeline">
            {trace.history.map((h, i) => (
              <li key={i}>
                <Badge stage={h.stage} /> <b>{h.note}</b>
                <div className="muted">{fmtDate(h.time)} · {h.location || "—"} · <code>{short(h.actor)}</code></div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

/* ------------------------------- dashboard -------------------------------- */
function Dashboard({ batches }) {
  const count = (s) => batches.filter((b) => b.stage === s).length;
  return (
    <section>
      <h2>Tous les lots</h2>
      <div className="stats">
        {STAGES.map((s, i) => <div key={s} className="stat"><b>{count(i)}</b><span>{s}</span></div>)}
      </div>
      <table>
        <thead><tr><th>#</th><th>Type</th><th>Quantité</th><th>Étape</th><th>Propriétaire</th><th>Lot</th></tr></thead>
        <tbody>
          {batches.map((b) => (
            <tr key={b.id}>
              <td><a href={`?batch=${b.id}`}>{b.id}</a></td><td>{b.type}</td><td>{b.grams} g</td>
              <td><Badge stage={b.stage} /></td><td><code>{short(b.owner)}</code></td><td>{b.lot || "—"}</td>
            </tr>
          ))}
          {!batches.length && <tr><td colSpan="6" className="muted">Aucun lot pour le moment.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}

/* ----------------------------- role workspaces ---------------------------- */
function Beekeeper({ run, hives, me }) {
  const [h, setH] = useState({ name: "", location: "", flora: "" });
  const [r, setR] = useState({ hiveId: "", grams: "", type: "" });
  const mine = hives.filter((x) => x.beekeeper.toLowerCase() === me.toLowerCase());
  return (
    <div className="grid">
      <div className="card">
        <h3>Enregistrer une ruche</h3>
        <Field label="Nom" value={h.name} onChange={(e) => setH({ ...h, name: e.target.value })} />
        <Field label="Localisation" value={h.location} onChange={(e) => setH({ ...h, location: e.target.value })} />
        <Field label="Source florale" value={h.flora} onChange={(e) => setH({ ...h, flora: e.target.value })} />
        <button onClick={() => run((c) => c.registerHive(h.name, h.location, h.flora), "Ruche enregistrée")}>Enregistrer</button>
      </div>
      <div className="card">
        <h3>Déclarer une récolte</h3>
        <label className="field"><span>Ruche</span>
          <select value={r.hiveId} onChange={(e) => setR({ ...r, hiveId: e.target.value })}>
            <option value="">— choisir —</option>
            {mine.map((x) => <option key={x.id} value={x.id}>#{x.id} {x.name}</option>)}
          </select></label>
        <Field label="Quantité (grammes)" type="number" min="1" value={r.grams} onChange={(e) => setR({ ...r, grams: e.target.value })} />
        <Field label="Type de miel" value={r.type} onChange={(e) => setR({ ...r, type: e.target.value })} />
        <button onClick={() => run((c) => c.recordHarvest(r.hiveId, r.grams, r.type), "Récolte enregistrée")}>Déclarer</button>
      </div>
    </div>
  );
}

function Lab({ run, batches }) {
  const [files, setFiles] = useState({});
  const pending = batches.filter((b) => b.stage === 0);
  const decide = (b, passed) =>
    run(async (c) => {
      const f = files[b.id];
      if (!f) throw new Error("Joignez d'abord le rapport d'analyse.");
      return c.certifyBatch(b.id, passed, await fingerprintReport(f));
    }, passed ? "Lot certifié" : "Lot rejeté");
  return (
    <div className="card">
      <h3>Lots en attente d'analyse</h3>
      {!pending.length && <p className="muted">Aucun lot en attente.</p>}
      {pending.map((b) => (
        <div key={b.id} className="item">
          <b>Lot {b.id}</b> · {b.type} · {b.grams} g
          <input type="file" onChange={(e) => setFiles({ ...files, [b.id]: e.target.files[0] })} />
          <button onClick={() => decide(b, true)}>Certifier</button>
          <button className="danger" onClick={() => decide(b, false)}>Rejeter</button>
        </div>
      ))}
    </div>
  );
}

function Custody({ run, batches, me, roles }) {
  const [f, setF] = useState({});
  const set = (id, k, v) => setF({ ...f, [id]: { ...f[id], [k]: v } });
  const mine = batches.filter((b) => b.owner.toLowerCase() === me.toLowerCase() && b.stage !== 2);
  const nextRole = { 1: "Transformateur", 3: "Distributeur", 4: "Détaillant" };
  return (
    <div className="card">
      <h3>Mes lots</h3>
      {!mine.length && <p className="muted">Vous ne détenez aucun lot.</p>}
      {mine.map((b) => {
        const x = f[b.id] || {};
        return (
          <div key={b.id} className="item col">
            <div><b>Lot {b.id}</b> · {b.type} · {b.grams} g <Badge stage={b.stage} /> {b.lot && <i>({b.lot})</i>}</div>
            {b.stage === 3 && roles.proc && !b.lot && (
              <div className="row">
                <Field label="N° de lot fab." value={x.lot || ""} onChange={(e) => set(b.id, "lot", e.target.value)} />
                <Field label="Nb de pots" type="number" min="1" value={x.units || ""} onChange={(e) => set(b.id, "units", e.target.value)} />
                <button onClick={() => run((c) => c.packageBatch(b.id, x.lot, x.units), "Lot conditionné")}>Conditionner</button>
              </div>
            )}
            {nextRole[b.stage] && (
              <div className="row">
                <Field label={`Adresse du ${nextRole[b.stage]}`} value={x.to || ""} onChange={(e) => set(b.id, "to", e.target.value)} />
                <Field label="Lieu" value={x.loc || ""} onChange={(e) => set(b.id, "loc", e.target.value)} />
                <Field label="Note" value={x.note || ""} onChange={(e) => set(b.id, "note", e.target.value)} />
                <button onClick={() => run((c) => c.transferBatch(b.id, x.to, x.loc || "", x.note || ""), "Lot transféré")}>Transférer</button>
              </div>
            )}
            {b.stage === 5 && <span className="muted">Lot arrivé en point de vente.</span>}
          </div>
        );
      })}
    </div>
  );
}

function Admin({ run }) {
  const [role, setRole] = useState("bee");
  const [addr, setAddr] = useState("");
  return (
    <div className="card">
      <h3>Gestion des rôles</h3>
      <label className="field"><span>Rôle</span>
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {["bee", "lab", "proc", "dist", "ret"].map((k) => <option key={k} value={k}>{ROLE_LABELS[k]}</option>)}
        </select></label>
      <Field label="Adresse du compte" placeholder="0x…" value={addr} onChange={(e) => setAddr(e.target.value)} />
      <div className="row">
        <button onClick={() => run(async (c) => c.grantRole(await c[ROLE_CONST[role]](), addr), "Rôle attribué")}>Attribuer</button>
        <button className="danger" onClick={() => run(async (c) => c.revokeRole(await c[ROLE_CONST[role]](), addr), "Rôle retiré")}>Retirer</button>
      </div>
    </div>
  );
}
const ROLE_CONST = { bee: "BEEKEEPER_ROLE", lab: "LAB_ROLE", proc: "PROCESSOR_ROLE", dist: "DISTRIBUTOR_ROLE", ret: "RETAILER_ROLE" };

/* ---------------------------------- app ----------------------------------- */
export default function App() {
  const params = new URLSearchParams(location.search);
  const [tab, setTab] = useState("verify");
  const [wallet, setWallet] = useState(null);
  const [roles, setRoles] = useState({});
  const [batches, setBatches] = useState([]);
  const [hives, setHives] = useState([]);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const refresh = useCallback(async () => {
    try { setBatches(await loadBatches(ro)); setHives(await loadHives(ro)); }
    catch (e) { setMsg({ type: "error", text: "Impossible de lire la blockchain. Le nœud est-il démarré ? " + errMsg(e) }); }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const connect = async () => {
    try {
      const w = await connectWallet();
      setWallet(w); setRoles(await loadRoles(w.contract, w.address)); setMsg({ type: "", text: "" });
    } catch (e) { setMsg({ type: "error", text: errMsg(e) }); }
  };

  useEffect(() => {
    if (!hasWallet()) return;
    const h = () => { setWallet(null); setRoles({}); };
    window.ethereum.on?.("accountsChanged", h);
    return () => window.ethereum.removeListener?.("accountsChanged", h);
  }, []);

  const run = async (fn, okText) => {
    setMsg({ type: "info", text: "Transaction en cours…" });
    try {
      const tx = await fn(wallet.contract);
      await tx.wait();
      setMsg({ type: "ok", text: "✅ " + okText });
      await refresh();
    } catch (e) { setMsg({ type: "error", text: "❌ " + errMsg(e) }); }
  };

  const tabs = [["verify", "Vérifier"], ["all", "Tous les lots"]];
  if (wallet) tabs.push(["work", "Mon espace"]);
  if (roles.admin) tabs.push(["admin", "Admin"]);
  const myRoles = Object.keys(roles).filter((k) => roles[k]);

  return (
    <div className="app">
      <header>
        <h1>🍯 HoneyTrace</h1>
        <p>Traçabilité du miel, de la ruche au consommateur</p>
        {wallet ? (
          <div className="who">
            <code>{short(wallet.address)}</code>
            {myRoles.length ? myRoles.map((k) => <span key={k} className="role">{ROLE_LABELS[k]}</span>) : <span className="muted">aucun rôle</span>}
          </div>
        ) : (
          <button onClick={connect}>Connecter MetaMask</button>
        )}
      </header>
      <nav>{tabs.map(([k, l]) => <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}</button>)}</nav>
      {msg.text && <div className={`msg ${msg.type}`}>{msg.text}</div>}
      <main>
        {tab === "verify" && <Verify initialId={params.get("batch")} />}
        {tab === "all" && <Dashboard batches={batches} />}
        {tab === "work" && wallet && (
          <>
            {!myRoles.filter((k) => k !== "admin").length && <p className="muted">Ce compte n'a aucun rôle. Demandez à l'administrateur de vous en attribuer un.</p>}
            {roles.bee && <Beekeeper run={run} hives={hives} me={wallet.address} />}
            {roles.lab && <Lab run={run} batches={batches} />}
            {(roles.bee || roles.proc || roles.dist || roles.ret) && <Custody run={run} batches={batches} me={wallet.address} roles={roles} />}
          </>
        )}
        {tab === "admin" && roles.admin && <Admin run={run} />}
      </main>
      <footer>Données lues sur la blockchain · aucune base de données centrale</footer>
    </div>
  );
}
