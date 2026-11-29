const { ethers } = require("hardhat");

async function main() {
  const [admin, bee, lab, proc, dist, shop] = await ethers.getSigners();
  const c = await (await ethers.getContractFactory("HoneyTrace")).deploy();
  await c.waitForDeployment();
  console.log("HoneyTrace deployed to:", await c.getAddress());

  // Demo roles (local network only)
  await c.grantRole(await c.BEEKEEPER_ROLE(), bee.address);
  await c.grantRole(await c.LAB_ROLE(), lab.address);
  await c.grantRole(await c.PROCESSOR_ROLE(), proc.address);
  await c.grantRole(await c.DISTRIBUTOR_ROLE(), dist.address);
  await c.grantRole(await c.RETAILER_ROLE(), shop.address);
  console.log({ beekeeper: bee.address, lab: lab.address, processor: proc.address,
                distributor: dist.address, retailer: shop.address });
}

main().catch((e) => { console.error(e); process.exit(1); });
