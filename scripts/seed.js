// Fills the local chain with demo data so the frontend has something to show.
const { ethers } = require("hardhat");
const cfg = require("../frontend/src/contract.json");

async function main() {
  const [, bee, lab, proc, dist, shop] = await ethers.getSigners();
  const c = await ethers.getContractAt("HoneyTrace", cfg.address);

  await (await c.connect(bee).registerHive("Ruche A", "Tlemcen", "Jujubier")).wait();
  await (await c.connect(bee).registerHive("Ruche B", "Sebdou", "Thym")).wait();

  // Batch 1: full chain to retail
  await (await c.connect(bee).recordHarvest(1, 5000, "Miel de jujubier")).wait();
  await (await c.connect(lab).certifyBatch(1, true, "sha256:demo-report-1")).wait();
  await (await c.connect(bee).transferBatch(1, proc.address, "Tlemcen", "Vers conditionnement")).wait();
  await (await c.connect(proc).packageBatch(1, "LOT-2026-001", 20)).wait();
  await (await c.connect(proc).transferBatch(1, dist.address, "Oran", "Expédié")).wait();
  await (await c.connect(dist).transferBatch(1, shop.address, "Alger", "Livré")).wait();

  // Batch 2: certified, waiting at the beekeeper
  await (await c.connect(bee).recordHarvest(2, 3000, "Miel de thym")).wait();
  await (await c.connect(lab).certifyBatch(2, true, "sha256:demo-report-2")).wait();

  // Batch 3: just harvested (waiting for the lab)
  await (await c.connect(bee).recordHarvest(1, 2000, "Miel de jujubier")).wait();

  // Batch 4: rejected by the lab
  await (await c.connect(bee).recordHarvest(2, 1500, "Miel de thym")).wait();
  await (await c.connect(lab).certifyBatch(4, false, "sha256:demo-report-4")).wait();

  console.log("Seed done: 2 hives, 4 batches (retail / certified / harvested / rejected).");
}

main().catch((e) => { console.error(e); process.exit(1); });
