// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {ArcadiaToken} from "./ArcadiaToken.sol";

/// @title ArcadiaRewards
/// @notice Converts off-chain gameplay into on-chain ARC. The game server (GAME_SIGNER_ROLE) signs an EIP-712
///         `Claim(address player,uint256 coins,uint256 nonce,uint256 deadline)`; the player submits it via
///         {claim} and receives `coins * 1e18` ARC (coins are whole tokens).
/// @dev Protections: signer allow-list via role, per-player single-use nonces (any order), deadline expiry,
///      per-player daily cap (UTC day buckets), pause switch, and `msg.sender` binding (a signature for player A
///      can only be redeemed by A, preventing front-running/redirect).
contract ArcadiaRewards is AccessControl, Pausable, ReentrancyGuard, EIP712 {
    bytes32 public constant GAME_SIGNER_ROLE = keccak256("GAME_SIGNER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant CLAIM_TYPEHASH =
        keccak256("Claim(address player,uint256 coins,uint256 nonce,uint256 deadline)");

    ArcadiaToken public immutable token;
    uint256 private immutable _unit;

    /// @notice Max whole coins a single player can claim per UTC day.
    uint256 public dailyCap;

    mapping(address player => mapping(uint256 nonce => bool)) public nonceUsed;
    mapping(address player => mapping(uint256 day => uint256 coins)) public claimedOnDay;

    event Claimed(address indexed player, uint256 coins, uint256 indexed nonce, address indexed signer);
    event DailyCapSet(uint256 cap);

    error ZeroAddress();
    error ZeroAmount();
    error Expired(uint256 deadline);
    error NonceAlreadyUsed(uint256 nonce);
    error InvalidSigner(address recovered);
    error DailyCapExceeded(uint256 requested, uint256 remaining);

    constructor(address admin, ArcadiaToken token_, address signer, uint256 dailyCap_) EIP712("ArcadiaRewards", "1") {
        if (admin == address(0) || address(token_) == address(0) || signer == address(0)) revert ZeroAddress();
        token = token_;
        _unit = 10 ** token_.decimals();
        dailyCap = dailyCap_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(GAME_SIGNER_ROLE, signer);
        emit DailyCapSet(dailyCap_);
    }

    // ================================================================== admin

    function setDailyCap(uint256 cap) external onlyRole(DEFAULT_ADMIN_ROLE) {
        dailyCap = cap;
        emit DailyCapSet(cap);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    // ================================================================== claim

    /// @notice Redeem a server-signed reward. `coins` are whole ARC.
    function claim(uint256 coins, uint256 nonce, uint256 deadline, bytes calldata signature)
        external
        whenNotPaused
        nonReentrant
    {
        if (coins == 0) revert ZeroAmount();
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp > deadline) revert Expired(deadline);
        if (nonceUsed[msg.sender][nonce]) revert NonceAlreadyUsed(nonce);

        address signer = ECDSA.recover(hashClaim(msg.sender, coins, nonce, deadline), signature);
        if (!hasRole(GAME_SIGNER_ROLE, signer)) revert InvalidSigner(signer);

        uint256 day = block.timestamp / 1 days;
        uint256 used = claimedOnDay[msg.sender][day];
        uint256 remaining = used >= dailyCap ? 0 : dailyCap - used;
        if (coins > remaining) revert DailyCapExceeded(coins, remaining);

        // effects
        nonceUsed[msg.sender][nonce] = true;
        claimedOnDay[msg.sender][day] = used + coins;
        emit Claimed(msg.sender, coins, nonce, signer);

        // interaction (trusted token)
        token.mint(msg.sender, coins * _unit);
    }

    // ================================================================== views

    /// @notice EIP-712 digest the signer must sign.
    function hashClaim(address player, uint256 coins, uint256 nonce, uint256 deadline) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(CLAIM_TYPEHASH, player, coins, nonce, deadline)));
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    /// @notice Whole coins `player` can still claim today.
    function remainingToday(address player) external view returns (uint256) {
        uint256 used = claimedOnDay[player][block.timestamp / 1 days];
        return used >= dailyCap ? 0 : dailyCap - used;
    }
}
