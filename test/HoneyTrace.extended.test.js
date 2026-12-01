const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("HoneyTrace - extended", function () {
  let c, admin, bee, bee2, lab, proc, dist, shop, stranger;

  beforeEach(async () => {
    [admin, bee, bee2, lab, proc, dist, shop, stranger] = await ethers.getSigners();
    c = await (await ethers.getContractFactory("HoneyTrace")).deploy();
    for (const [role, who] of [
      ["BEEKEEPER_ROLE", bee], ["BEEKEEPER_ROLE", bee2], ["LAB_ROLE", lab],
      ["PROCESSOR_ROLE", proc], ["DISTRIBUTOR_ROLE", dist], ["RETAILER_ROLE", shop],
    ]) await c.grantRole(await c[role](), who.address);
    await c.connect(bee).registerHive("Hive A", "Tlemcen", "Jujube");
  });

  const certified = async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Jujube");
    await c.connect(lab).certifyBatch(1, true, "sha256:abc");
  };

  it("emits the expected events", async () => {
    await expect(c.connect(bee).registerHive("H2", "Oran", "Thyme"))
      .to.emit(c, "HiveRegistered").withArgs(2, bee.address, "H2");
    await expect(c.connect(bee).recordHarvest(1, 1000, "Jujube"))
      .to.emit(c, "HarvestRecorded").withArgs(1, 1, 1000);
    await expect(c.connect(lab).certifyBatch(1, true, "h"))
      .to.emit(c, "BatchCertified").withArgs(1, true, "h");
    await expect(c.connect(bee).transferBatch(1, proc.address, "T", "n"))
      .to.emit(c, "BatchTransferred").withArgs(1, bee.address, proc.address, 3);
    await expect(c.connect(proc).packageBatch(1, "LOT-1", 10))
      .to.emit(c, "BatchPackaged").withArgs(1, "LOT-1", 10);
  });

  it("increments hive and batch counters", async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Jujube");
    await c.connect(bee).recordHarvest(1, 2000, "Jujube");
    expect(await c.hiveCount()).to.equal(1);
    expect(await c.batchCount()).to.equal(2);
  });

  it("rejects empty hive names and zero quantities", async () => {
    await expect(c.connect(bee).registerHive("", "x", "y")).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.connect(bee).recordHarvest(1, 0, "x")).to.be.revertedWithCustomError(c, "InvalidInput");
  });

  it("prevents a beekeeper from harvesting another beekeeper's hive", async () => {
    await expect(c.connect(bee2).recordHarvest(1, 1000, "x")).to.be.revertedWithCustomError(c, "NotOwner");
  });

  it("reverts on unknown hive or batch ids", async () => {
    await expect(c.getHive(99)).to.be.revertedWithCustomError(c, "NotFound");
    await expect(c.getBatch(0)).to.be.revertedWithCustomError(c, "NotFound");
    await expect(c.verifyBatch(5)).to.be.revertedWithCustomError(c, "NotFound");
    await expect(c.connect(bee).recordHarvest(42, 1000, "x")).to.be.revertedWithCustomError(c, "NotFound");
  });

  it("does not allow certifying a batch twice", async () => {
    await certified();
    await expect(c.connect(lab).certifyBatch(1, false, "h2")).to.be.revertedWithCustomError(c, "WrongStage");
  });

  it("validates packaging inputs, owner and stage", async () => {
    await certified();
    await expect(c.connect(proc).packageBatch(1, "LOT", 5)).to.be.revertedWithCustomError(c, "NotOwner");
    await c.connect(bee).transferBatch(1, proc.address, "T", "n");
    await expect(c.connect(proc).packageBatch(1, "", 5)).to.be.revertedWithCustomError(c, "InvalidInput");
    await expect(c.connect(proc).packageBatch(1, "LOT", 0)).to.be.revertedWithCustomError(c, "InvalidInput");
    await c.connect(proc).packageBatch(1, "LOT-1", 12);
    const b = await c.getBatch(1);
    expect(b.lotCode).to.equal("LOT-1");
    expect(b.units).to.equal(12);
  });

  it("cannot package after leaving the processor", async () => {
    await certified();
    await c.connect(bee).transferBatch(1, proc.address, "T", "n");
    await c.connect(proc).transferBatch(1, dist.address, "O", "n");
    await expect(c.connect(proc).packageBatch(1, "LOT", 5)).to.be.revertedWithCustomError(c, "NotOwner");
  });

  it("blocks any transfer once the batch reached retail", async () => {
    await certified();
    await c.connect(bee).transferBatch(1, proc.address, "T", "n");
    await c.connect(proc).transferBatch(1, dist.address, "O", "n");
    await c.connect(dist).transferBatch(1, shop.address, "A", "n");
    await expect(c.connect(shop).transferBatch(1, stranger.address, "x", "x"))
      .to.be.revertedWithCustomError(c, "WrongStage");
  });

  it("only allows transfer to an address holding the right role", async () => {
    await certified();
    await expect(c.connect(bee).transferBatch(1, stranger.address, "x", "x"))
      .to.be.revertedWithCustomError(c, "InvalidRecipient");
    await c.connect(bee).transferBatch(1, proc.address, "T", "n");
    await expect(c.connect(proc).transferBatch(1, proc.address, "x", "x"))
      .to.be.revertedWithCustomError(c, "InvalidRecipient");
  });

  it("revoked roles lose their permissions", async () => {
    await c.revokeRole(await c.BEEKEEPER_ROLE(), bee.address);
    await expect(c.connect(bee).recordHarvest(1, 1000, "x")).to.be.reverted;
  });

  it("only the admin can grant roles", async () => {
    const role = await c.LAB_ROLE();
    await expect(c.connect(stranger).grantRole(role, stranger.address)).to.be.reverted;
  });

  it("stores lab report hash and marks rejected batches as not authentic", async () => {
    await c.connect(bee).recordHarvest(1, 1000, "Jujube");
    await c.connect(lab).certifyBatch(1, false, "sha256:bad");
    const [authentic, batch] = await c.verifyBatch(1);
    expect(authentic).to.equal(false);
    expect(batch.stage).to.equal(2);
    expect(batch.labReportHash).to.equal("sha256:bad");
  });

  it("history records actor, stage and notes in order", async () => {
    await certified();
    await c.connect(bee).transferBatch(1, proc.address, "Tlemcen", "Vers conditionnement");
    const h = await c.getHistory(1);
    expect(h.map((e) => Number(e.stage))).to.deep.equal([0, 1, 3]);
    expect(h[2].location).to.equal("Tlemcen");
    expect(h[2].note).to.equal("Vers conditionnement");
  });
});
