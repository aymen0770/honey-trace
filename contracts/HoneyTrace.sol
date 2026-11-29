// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title HoneyTrace
 * @notice Honey supply-chain traceability: hive -> harvest -> lab -> processor -> distributor -> retailer.
 *         Every step is an immutable on-chain event; anyone can verify a batch.
 */
contract HoneyTrace is AccessControl {
    // ---------------------------------------------------------------- Roles
    bytes32 public constant BEEKEEPER_ROLE   = keccak256("BEEKEEPER_ROLE");
    bytes32 public constant LAB_ROLE         = keccak256("LAB_ROLE");
    bytes32 public constant PROCESSOR_ROLE   = keccak256("PROCESSOR_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant RETAILER_ROLE    = keccak256("RETAILER_ROLE");

    // ---------------------------------------------------------------- Types
    enum Stage { Harvested, Certified, Rejected, Processing, Distribution, Retail }

    struct Hive {
        uint256 id;
        address beekeeper;
        string  name;
        string  location;
        string  floralSource;
        bool    active;
    }

    struct Batch {
        uint256 id;
        uint256 hiveId;
        address currentOwner;
        uint64  harvestDate;
        uint32  quantityGrams;
        string  honeyType;
        Stage   stage;
        string  labReportHash; // IPFS CID or SHA-256 of the lab report
        string  lotCode;       // set by the processor (packaging)
        uint32  units;         // number of jars
    }

    struct TraceEvent {
        Stage   stage;
        address actor;
        uint64  timestamp;
        string  location;
        string  note;
    }

    // ---------------------------------------------------------------- State
    uint256 public hiveCount;
    uint256 public batchCount;

    mapping(uint256 => Hive) private _hives;
    mapping(uint256 => Batch) private _batches;
    mapping(uint256 => TraceEvent[]) private _history;

    // --------------------------------------------------------------- Events
    event HiveRegistered(uint256 indexed hiveId, address indexed beekeeper, string name);
    event HarvestRecorded(uint256 indexed batchId, uint256 indexed hiveId, uint32 quantityGrams);
    event BatchCertified(uint256 indexed batchId, bool passed, string reportHash);
    event BatchTransferred(uint256 indexed batchId, address indexed from, address indexed to, Stage stage);
    event BatchPackaged(uint256 indexed batchId, string lotCode, uint32 units);

    // --------------------------------------------------------------- Errors
    error NotFound();
    error NotOwner();
    error WrongStage(Stage expected, Stage actual);
    error InvalidRecipient();
    error InvalidInput();

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    modifier batchExists(uint256 batchId) {
        if (batchId == 0 || batchId > batchCount) revert NotFound();
        _;
    }

    // -------------------------------------------------------- Beekeeper ops
    function registerHive(
        string calldata name,
        string calldata location,
        string calldata floralSource
    ) external onlyRole(BEEKEEPER_ROLE) returns (uint256 hiveId) {
        if (bytes(name).length == 0) revert InvalidInput();
        hiveId = ++hiveCount;
        _hives[hiveId] = Hive(hiveId, msg.sender, name, location, floralSource, true);
        emit HiveRegistered(hiveId, msg.sender, name);
    }

    function recordHarvest(
        uint256 hiveId,
        uint32 quantityGrams,
        string calldata honeyType
    ) external onlyRole(BEEKEEPER_ROLE) returns (uint256 batchId) {
        Hive storage h = _hives[hiveId];
        if (h.id == 0) revert NotFound();
        if (h.beekeeper != msg.sender) revert NotOwner();
        if (quantityGrams == 0) revert InvalidInput();

        batchId = ++batchCount;
        _batches[batchId] = Batch({
            id: batchId,
            hiveId: hiveId,
            currentOwner: msg.sender,
            harvestDate: uint64(block.timestamp),
            quantityGrams: quantityGrams,
            honeyType: honeyType,
            stage: Stage.Harvested,
            labReportHash: "",
            lotCode: "",
            units: 0
        });
        _log(batchId, Stage.Harvested, h.location, "Harvest recorded");
        emit HarvestRecorded(batchId, hiveId, quantityGrams);
    }

    // -------------------------------------------------------------- Lab ops
    function certifyBatch(
        uint256 batchId,
        bool passed,
        string calldata reportHash
    ) external onlyRole(LAB_ROLE) batchExists(batchId) {
        Batch storage b = _batches[batchId];
        if (b.stage != Stage.Harvested) revert WrongStage(Stage.Harvested, b.stage);

        b.labReportHash = reportHash;
        b.stage = passed ? Stage.Certified : Stage.Rejected;
        _log(batchId, b.stage, "", passed ? "Lab analysis passed" : "Lab analysis failed");
        emit BatchCertified(batchId, passed, reportHash);
    }

    // ------------------------------------------------------ Ownership chain
    /// @notice Hand the batch to the next actor: Certified -> Processor -> Distributor -> Retailer.
    function transferBatch(
        uint256 batchId,
        address to,
        string calldata location,
        string calldata note
    ) external batchExists(batchId) {
        Batch storage b = _batches[batchId];
        if (b.currentOwner != msg.sender) revert NotOwner();

        Stage next;
        if (b.stage == Stage.Certified) {
            if (!hasRole(PROCESSOR_ROLE, to)) revert InvalidRecipient();
            next = Stage.Processing;
        } else if (b.stage == Stage.Processing) {
            if (!hasRole(DISTRIBUTOR_ROLE, to)) revert InvalidRecipient();
            next = Stage.Distribution;
        } else if (b.stage == Stage.Distribution) {
            if (!hasRole(RETAILER_ROLE, to)) revert InvalidRecipient();
            next = Stage.Retail;
        } else {
            revert WrongStage(Stage.Certified, b.stage);
        }

        address from = b.currentOwner;
        b.currentOwner = to;
        b.stage = next;
        _log(batchId, next, location, note);
        emit BatchTransferred(batchId, from, to, next);
    }

    /// @notice Processor records packaging (lot code + jar count) while holding the batch.
    function packageBatch(
        uint256 batchId,
        string calldata lotCode,
        uint32 units
    ) external onlyRole(PROCESSOR_ROLE) batchExists(batchId) {
        Batch storage b = _batches[batchId];
        if (b.currentOwner != msg.sender) revert NotOwner();
        if (b.stage != Stage.Processing) revert WrongStage(Stage.Processing, b.stage);
        if (units == 0 || bytes(lotCode).length == 0) revert InvalidInput();

        b.lotCode = lotCode;
        b.units = units;
        _log(batchId, Stage.Processing, "", "Packaged");
        emit BatchPackaged(batchId, lotCode, units);
    }

    // ---------------------------------------------------------------- Views
    function getHive(uint256 hiveId) external view returns (Hive memory) {
        if (_hives[hiveId].id == 0) revert NotFound();
        return _hives[hiveId];
    }

    function getBatch(uint256 batchId) external view batchExists(batchId) returns (Batch memory) {
        return _batches[batchId];
    }

    function getHistory(uint256 batchId) external view batchExists(batchId) returns (TraceEvent[] memory) {
        return _history[batchId];
    }

    /// @notice Consumer verification: authentic only if the batch passed the lab.
    function verifyBatch(uint256 batchId)
        external
        view
        batchExists(batchId)
        returns (bool authentic, Batch memory batch, Hive memory hive, uint256 eventCount)
    {
        batch = _batches[batchId];
        hive = _hives[batch.hiveId];
        authentic = batch.stage != Stage.Rejected && bytes(batch.labReportHash).length > 0;
        eventCount = _history[batchId].length;
    }

    function _log(uint256 batchId, Stage stage, string memory location, string memory note) private {
        _history[batchId].push(TraceEvent(stage, msg.sender, uint64(block.timestamp), location, note));
    }
}
