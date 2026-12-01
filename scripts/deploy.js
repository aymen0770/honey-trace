const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { ethers } = hre;

const FRONT = path.join(__dirname, "..", "frontend", "src", "contract.json");

async function main() {
  const [admin, bee, lab, proc, dist, shop] = await ethers.getSigners();
  const net = hre.network.name;
  const c = await (await ethers.getContractFactory("HoneyTrace")).deploy();
  await c.waitForDeployment();
  const address = await c.getAddress();
  console.log(`HoneyTrace deployed to ${address} on ${net}`);

  const roles = [
    ["BEEKEEPER_ROLE", "BEEKEEPER_ADDRESS", bee],
    ["LAB_ROLE", "LAB_ADDRESS", lab],
    ["PROCESSOR_ROLE", "PROCESSOR_ADDRESS", proc],
    ["DISTRIBUTOR_ROLE", "DISTRIBUTOR_ADDRESS", dist],
    ["RETAILER_ROLE", "RETAILER_ADDRESS", shop],
  ];
  const isLocal = net === "localhost" || net === "hardhat";
  for (const [role, envKey, demo] of roles) {
    const who = isLocal ? demo?.address : process.env[envKey];
    if (!who) continue;
    await (await c.grantRole(await c[role](), who)).wait();
    console.log(`  ${role} -> ${who}`);
  }

  // Export address + ABI for the frontend
  const artifact = await hre.artifacts.readArtifact("HoneyTrace");
  const chainId = Number((await ethers.provider.getNetwork()).chainId);
  const rpcUrl = hre.network.config.url || "http://127.0.0.1:8545";
  fs.mkdirSync(path.dirname(FRONT), { recursive: true });
  fs.writeFileSync(FRONT, JSON.stringify({ address, chainId, rpcUrl, abi: artifact.abi }, null, 2));
  console.log("Frontend config written to frontend/src/contract.json");
}

main().catch((e) => { console.error(e); process.exit(1); });
