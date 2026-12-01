import { BrowserProvider, Contract, JsonRpcProvider, ZeroHash, id } from "ethers";
import cfg from "./contract.json";

export const STAGES = ["Récolté", "Certifié", "Rejeté", "Transformation", "Distribution", "Détail"];
export const ROLE_IDS = {
  admin: ZeroHash,
  bee: id("BEEKEEPER_ROLE"),
  lab: id("LAB_ROLE"),
  proc: id("PROCESSOR_ROLE"),
  dist: id("DISTRIBUTOR_ROLE"),
  ret: id("RETAILER_ROLE"),
};
export const ROLE_LABELS = {
  admin: "Administrateur", bee: "Apiculteur", lab: "Laboratoire",
  proc: "Transformateur", dist: "Distributeur", ret: "Détaillant",
};

export const hasWallet = () => typeof window !== "undefined" && !!window.ethereum;

// Read-only contract: works without a wallet (public verification page).
export const readContract = () => new Contract(cfg.address, cfg.abi, new JsonRpcProvider(cfg.rpcUrl));

export async function connectWallet() {
  if (!hasWallet()) throw new Error("MetaMask n'est pas installé.");
  const provider = new BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  const net = await provider.getNetwork();
  if (Number(net.chainId) !== cfg.chainId) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x" + cfg.chainId.toString(16) }],
      });
    } catch {
      throw new Error(`Changez de réseau dans MetaMask (chainId ${cfg.chainId}).`);
    }
  }
  const signer = await new BrowserProvider(window.ethereum).getSigner();
  return { signer, address: await signer.getAddress(), contract: new Contract(cfg.address, cfg.abi, signer) };
}

export async function loadRoles(contract, address) {
  const out = {};
  for (const [k, v] of Object.entries(ROLE_IDS)) out[k] = await contract.hasRole(v, address);
  return out;
}

const plain = (b) => ({
  id: Number(b.id), hiveId: Number(b.hiveId), owner: b.currentOwner,
  harvestDate: Number(b.harvestDate), grams: Number(b.quantityGrams), type: b.honeyType,
  stage: Number(b.stage), report: b.labReportHash, lot: b.lotCode, units: Number(b.units),
});

export async function loadBatches(ro) {
  const n = Number(await ro.batchCount());
  return Promise.all(Array.from({ length: n }, (_, i) => ro.getBatch(i + 1).then(plain)));
}

export async function loadHives(ro) {
  const n = Number(await ro.hiveCount());
  return Promise.all(
    Array.from({ length: n }, (_, i) =>
      ro.getHive(i + 1).then((h) => ({
        id: Number(h.id), beekeeper: h.beekeeper, name: h.name, location: h.location, flora: h.floralSource,
      }))
    )
  );
}

export async function loadTrace(ro, batchId) {
  const [authentic, batch, hive, count] = await ro.verifyBatch(batchId);
  const history = await ro.getHistory(batchId);
  return {
    authentic,
    batch: plain(batch),
    hive: { id: Number(hive.id), beekeeper: hive.beekeeper, name: hive.name, location: hive.location, flora: hive.floralSource },
    count: Number(count),
    history: history.map((e) => ({
      stage: Number(e.stage), actor: e.actor, time: Number(e.timestamp), location: e.location, note: e.note,
    })),
  };
}

export const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export const fmtDate = (t) => new Date(t * 1000).toLocaleString("fr-FR");
export const errMsg = (e) =>
  e?.revert?.name || e?.info?.error?.message || e?.shortMessage || e?.reason || e?.message || String(e);

// ---- Lab report fingerprint (SHA-256) and optional IPFS upload via Pinata ----
export async function sha256Hex(file) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function fingerprintReport(file) {
  const jwt = import.meta.env.VITE_PINATA_JWT;
  if (jwt) {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("https://api.pinata.cloud/pinning/pinFileToIPFS", {
      method: "POST", headers: { Authorization: `Bearer ${jwt}` }, body: fd,
    });
    if (!r.ok) throw new Error("Échec de l'envoi vers IPFS.");
    return "ipfs:" + (await r.json()).IpfsHash;
  }
  return "sha256:" + (await sha256Hex(file));
}
