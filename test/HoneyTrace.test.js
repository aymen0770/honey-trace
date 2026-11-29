const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("HoneyTrace", function () {
  let c, admin, bee, lab, proc, dist, shop, stranger;

  beforeEach(async () => {
    [admin, bee, lab, proc, dist, shop, stranger] = await ethers.getSigners();
    c = await (await ethers.getContractFactory("HoneyTrace")).deploy();
    await c.grantRole(await c.BEEKEEPER_ROLE(), bee.address);
    await c.grantRole(await c.LAB_ROLE(), lab.address);
    await c.grantRole(await c.PROCESSOR_ROLE(), proc.address);
    await c.grantRole(await c.DISTRIBUTOR_ROLE(), dist.address);
    await c.grantRole(await c.RETAILER_ROLE(), shop.address);
    await c.connect(bee).registerHive("Hive A", "Tlemcen", "Jujube");
  });

  it("runs the full chain hive -> retailer", async () => {
    await c.connect(bee).recordHarvest(1, 5000, "Jujube");
    await c.connect(lab).certifyBatch(1, true, "QmReportHash");
    await c.connect(bee).transferBatch(1, proc.address, "Tlemcen", "To packaging");
    await c.connect(proc).packageBatch(1, "LOT-2026-001", 20);
    await c.connect(proc).transferBatch(1, dist.address, "Oran", "Shipped");
    await c.connect(dist).transferBatch(1, shop.address, "Alger", "Delivered");

    const [authentic, batch, hive, n] = await c.verifyBatch(1);
    expect(authentic).to.equal(true);
    expect(batch.currentOwner).to.equal(shop.address);
    expect(batch.stage).to.equal(5);
    expect(hive.floralSource).to.equal("Jujube");
    expect(n).to.equal(6);
  });

  it("rejects actions from wrong roles", async () => {
    await expect(c.connect(stranger).registerHive("x", "y", "z")).to.be.reverted;
    await c.connect(bee).recordHarvest(1, 1000, "Thyme");
    await expect(c.connect(bee).certifyBatch(1, true, "h")).to.be.reverted;
  });

  it("blocks transfer of uncertified or rejected batches", async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Thyme");
    await expect(c.connect(bee).transferBatch(1, proc.address, "", ""))
      .to.be.revertedWithCustomError(c, "WrongStage");
    await c.connect(lab).certifyBatch(1, false, "bad");
    await expect(c.connect(bee).transferBatch(1, proc.address, "", ""))
      .to.be.revertedWithCustomError(c, "WrongStage");
    const [authentic] = await c.verifyBatch(1);
    expect(authentic).to.equal(false);
  });

  it("enforces the order and recipient role", async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Thyme");
    await c.connect(lab).certifyBatch(1, true, "h");
    await expect(c.connect(bee).transferBatch(1, shop.address, "", ""))
      .to.be.revertedWithCustomError(c, "InvalidRecipient");
    await expect(c.connect(stranger).transferBatch(1, proc.address, "", ""))
      .to.be.revertedWithCustomError(c, "NotOwner");
  });

  it("keeps an immutable history", async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Thyme");
    await c.connect(lab).certifyBatch(1, true, "h");
    const h = await c.getHistory(1);
    expect(h.length).to.equal(2);
    expect(h[0].actor).to.equal(bee.address);
    expect(h[1].actor).to.equal(lab.address);
  });
});
