// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title ArcadiaWager
/// @notice Escrowed 1v1 staking plus spectator parimutuel betting in a single ERC-20 (ARB on Arbitrum).
///
/// Lifecycle of a match:
///   1. `createMatch(playerA, playerB, stake, bettingWindow)` by either player or a RESOLVER (game server).
///   2. Both players `deposit(matchId)` exactly `stake` before betting closes. Spectators `placeBet` on side A/B
///      while betting is open. A player may back themself but never the opponent.
///   3. Betting closes when a RESOLVER calls `lock` (match started) or `bettingCloses` passes.
///   4. Settlement before `deadline`: `settle` (RESOLVER_ROLE) or `settleWithSignature` (anyone relays an EIP-712
///      `Result(uint256 matchId,uint8 outcome,uint256 deadline)` signed by a GAME_SIGNER_ROLE key).
///   5. Pull-based `claim(matchId)`:
///      - winner: `2 * stake - fee`; draw: each player gets `stake` back;
///      - winning-side bettors: `bet * (poolA + poolB - fee) / winningPool`; if the winning side has no bets,
///        every bet is refunded in full (no fee);
///      - draw, cancel, timeout (no settlement by `deadline`) or a match not fully funded when betting closes:
///        full refunds to everyone, no fee.
/// @dev The fee (bps, capped at 5%) is snapshotted per match at creation. Rounding dust from the pro-rata split
///      goes to the treasury when the last winning bettor claims, so the contract never strands tokens.
///      Intended for standard ERC-20s (no fee-on-transfer / rebasing tokens).
contract ArcadiaWager is AccessControl, Pausable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;

    bytes32 public constant RESOLVER_ROLE = keccak256("RESOLVER_ROLE");
    bytes32 public constant GAME_SIGNER_ROLE = keccak256("GAME_SIGNER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant RESULT_TYPEHASH = keccak256("Result(uint256 matchId,uint8 outcome,uint256 deadline)");

    uint16 public constant MAX_FEE_BPS = 500; // 5%
    uint16 private constant BPS = 10_000;
    uint64 public constant MAX_BETTING_WINDOW = 7 days;

    enum Side {
        A,
        B
    }

    enum Outcome {
        None,
        AWins,
        BWins,
        Draw
    }

    enum Status {
        None,
        Open,
        Locked,
        Settled,
        Cancelled
    }

    /// @notice UI-friendly phase that folds in time-based transitions.
    enum Phase {
        None, // 0 unknown match
        Open, // 1 deposits/bets accepted
        Locked, // 2 betting closed, awaiting result
        Settled, // 3 winner decided (A or B); claims open
        Refunding // 4 draw / cancelled / timed out / unfunded: full refunds
    }

    struct Match {
        address playerA;
        address playerB;
        uint128 stake;
        uint128 poolA;
        uint128 poolB;
        uint128 betPayoutPool; // bet pool after fee (set on settle when winning side has bets)
        uint128 betPaidOut; // paid to winning bettors so far
        uint128 winClaimed; // winning-side bet principal that has claimed
        uint64 bettingCloses;
        uint64 deadline;
        uint16 feeBps;
        Status status;
        Outcome outcome;
        bool depositedA;
        bool depositedB;
    }

    IERC20 public immutable token;
    address public treasury;
    uint16 public feeBps;
    uint64 public resolveWindow; // time after bettingCloses for a result to land
    uint128 public minStake;
    uint128 public maxStake;
    uint128 public minBet;
    uint128 public maxBet; // per bettor per match (both sides combined)

    uint256 public matchCount;
    uint256 public accruedFees;

    mapping(uint256 matchId => Match) private _matches;
    mapping(uint256 matchId => mapping(address bettor => uint256[2] amounts)) private _bets;
    mapping(uint256 matchId => mapping(address account => bool)) public playerClaimed;
    mapping(uint256 matchId => mapping(address account => bool)) public betClaimed;

    event MatchCreated(
        uint256 indexed matchId,
        address indexed playerA,
        address indexed playerB,
        uint256 stake,
        uint64 bettingCloses,
        uint64 deadline,
        uint16 feeBps,
        address creator
    );
    event Deposited(uint256 indexed matchId, address indexed player, uint256 amount);
    event BetPlaced(
        uint256 indexed matchId, address indexed bettor, Side side, uint256 amount, uint256 poolA, uint256 poolB
    );
    event MatchLocked(uint256 indexed matchId);
    event MatchSettled(uint256 indexed matchId, Outcome outcome, address indexed resolver, uint256 fee);
    event MatchCancelled(uint256 indexed matchId, address indexed by);
    event Claimed(uint256 indexed matchId, address indexed account, uint256 playerAmount, uint256 betAmount);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event FeeSet(uint16 feeBps);
    event TreasurySet(address treasury);
    event LimitsSet(uint128 minStake, uint128 maxStake, uint128 minBet, uint128 maxBet);
    event ResolveWindowSet(uint64 window);

    error ZeroAddress();
    error SamePlayers();
    error NotAuthorized();
    error FeeTooHigh(uint16 feeBps);
    error InvalidLimits();
    error StakeOutOfRange(uint256 stake);
    error BetOutOfRange(uint256 total);
    error InvalidWindow();
    error UnknownMatch(uint256 matchId);
    error NotPlayer();
    error AlreadyDeposited();
    error BettingClosed();
    error CannotBetOnOpponent();
    error NotFunded();
    error BadStatus(Status status);
    error PastDeadline();
    error InvalidOutcome();
    error Expired(uint256 deadline);
    error InvalidSigner(address recovered);
    error NothingToClaim();

    constructor(
        address admin,
        IERC20 token_,
        address treasury_,
        address signer,
        address resolver,
        uint16 feeBps_,
        uint128 minStake_,
        uint128 maxStake_,
        uint128 minBet_,
        uint128 maxBet_
    ) EIP712("ArcadiaWager", "1") {
        if (
            admin == address(0) || address(token_) == address(0) || treasury_ == address(0) || signer == address(0)
                || resolver == address(0)
        ) revert ZeroAddress();
        token = token_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(GAME_SIGNER_ROLE, signer);
        _grantRole(RESOLVER_ROLE, resolver);
        _setTreasury(treasury_);
        _setFee(feeBps_);
        _setLimits(minStake_, maxStake_, minBet_, maxBet_);
        resolveWindow = 1 days;
        emit ResolveWindowSet(1 days);
    }

    // ================================================================== admin

    function setFee(uint16 feeBps_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setFee(feeBps_);
    }

    function setTreasury(address treasury_) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setTreasury(treasury_);
    }

    function setLimits(uint128 minStake_, uint128 maxStake_, uint128 minBet_, uint128 maxBet_)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        _setLimits(minStake_, maxStake_, minBet_, maxBet_);
    }

    function setResolveWindow(uint64 window) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (window < 5 minutes || window > 30 days) revert InvalidWindow();
        resolveWindow = window;
        emit ResolveWindowSet(window);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    /// @notice Sends accrued protocol fees (incl. rounding dust) to the treasury. Callable by anyone.
    function withdrawFees() external nonReentrant {
        uint256 amount = accruedFees;
        if (amount == 0) revert NothingToClaim();
        accruedFees = 0;
        address to = treasury;
        emit FeesWithdrawn(to, amount);
        token.safeTransfer(to, amount);
    }

    // ================================================================== match flow

    /// @notice Create a match. Caller must be one of the players or hold RESOLVER_ROLE (game server).
    /// @param bettingWindow seconds from now during which deposits and bets are accepted (1 min .. 7 days).
    function createMatch(address playerA, address playerB, uint128 stake, uint64 bettingWindow)
        external
        whenNotPaused
        returns (uint256 matchId)
    {
        if (playerA == address(0) || playerB == address(0)) revert ZeroAddress();
        if (playerA == playerB) revert SamePlayers();
        if (msg.sender != playerA && msg.sender != playerB && !hasRole(RESOLVER_ROLE, msg.sender)) {
            revert NotAuthorized();
        }
        if (stake < minStake || stake > maxStake) revert StakeOutOfRange(stake);
        if (bettingWindow < 1 minutes || bettingWindow > MAX_BETTING_WINDOW) revert InvalidWindow();

        matchId = ++matchCount;
        uint64 closes = uint64(block.timestamp) + bettingWindow;
        uint64 deadline = closes + resolveWindow;
        Match storage m = _matches[matchId];
        m.playerA = playerA;
        m.playerB = playerB;
        m.stake = stake;
        m.bettingCloses = closes;
        m.deadline = deadline;
        m.feeBps = feeBps;
        m.status = Status.Open;
        emit MatchCreated(matchId, playerA, playerB, stake, closes, deadline, m.feeBps, msg.sender);
    }

    /// @notice Player escrows their stake (requires prior ERC-20 approve of `stake`).
    function deposit(uint256 matchId) external whenNotPaused nonReentrant {
        Match storage m = _get(matchId);
        if (!_bettingOpen(m)) revert BettingClosed();
        if (msg.sender == m.playerA) {
            if (m.depositedA) revert AlreadyDeposited();
            m.depositedA = true;
        } else if (msg.sender == m.playerB) {
            if (m.depositedB) revert AlreadyDeposited();
            m.depositedB = true;
        } else {
            revert NotPlayer();
        }
        emit Deposited(matchId, msg.sender, m.stake);
        token.safeTransferFrom(msg.sender, address(this), m.stake);
    }

    /// @notice Spectator bet on `side` (0 = A, 1 = B). Requires prior ERC-20 approve of `amount`.
    function placeBet(uint256 matchId, Side side, uint128 amount) external whenNotPaused nonReentrant {
        Match storage m = _get(matchId);
        if (!_bettingOpen(m)) revert BettingClosed();
        if ((msg.sender == m.playerA && side == Side.B) || (msg.sender == m.playerB && side == Side.A)) {
            revert CannotBetOnOpponent();
        }
        uint256[2] storage b = _bets[matchId][msg.sender];
        uint256 total = b[0] + b[1] + amount;
        if (amount < minBet || total > maxBet) revert BetOutOfRange(total);
        b[uint8(side)] += amount;
        if (side == Side.A) m.poolA += amount;
        else m.poolB += amount;
        emit BetPlaced(matchId, msg.sender, side, amount, m.poolA, m.poolB);
        token.safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Game server marks the match as started: closes betting early. Both stakes must be in.
    function lock(uint256 matchId) external onlyRole(RESOLVER_ROLE) {
        Match storage m = _get(matchId);
        if (m.status != Status.Open) revert BadStatus(m.status);
        if (!(m.depositedA && m.depositedB)) revert NotFunded();
        if (block.timestamp > m.deadline) revert PastDeadline();
        m.status = Status.Locked;
        emit MatchLocked(matchId);
    }

    /// @notice Cancel => full refunds. RESOLVER any time before settlement; a player only while the match is not
    ///         fully funded.
    function cancel(uint256 matchId) external {
        Match storage m = _get(matchId);
        if (m.status != Status.Open && m.status != Status.Locked) revert BadStatus(m.status);
        if (!hasRole(RESOLVER_ROLE, msg.sender)) {
            bool isPlayer = msg.sender == m.playerA || msg.sender == m.playerB;
            if (!isPlayer || (m.depositedA && m.depositedB)) revert NotAuthorized();
        }
        m.status = Status.Cancelled;
        emit MatchCancelled(matchId, msg.sender);
    }

    /// @notice Direct settlement by a RESOLVER_ROLE account.
    function settle(uint256 matchId, Outcome outcome) external onlyRole(RESOLVER_ROLE) whenNotPaused {
        _settle(matchId, outcome, msg.sender);
    }

    /// @notice Relay a game-server signed result. Anyone can submit; the signer must hold GAME_SIGNER_ROLE.
    ///         Replay-safe: bound to chain + contract (EIP-712 domain) and matchId, and a match settles only once.
    function settleWithSignature(uint256 matchId, Outcome outcome, uint256 sigDeadline, bytes calldata signature)
        external
        whenNotPaused
    {
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp > sigDeadline) revert Expired(sigDeadline);
        address signer = ECDSA.recover(hashResult(matchId, outcome, sigDeadline), signature);
        if (!hasRole(GAME_SIGNER_ROLE, signer)) revert InvalidSigner(signer);
        _settle(matchId, outcome, signer);
    }

    /// @notice Pull everything `msg.sender` is owed for `matchId` (player payout/refund + bet payout/refund).
    function claim(uint256 matchId) external nonReentrant returns (uint256 playerAmount, uint256 betAmount) {
        Match storage m = _get(matchId);
        uint256 dust;
        (playerAmount, betAmount, dust) = _claimable(m, matchId, msg.sender);
        if (playerAmount + betAmount == 0) revert NothingToClaim();

        if (playerAmount > 0) playerClaimed[matchId][msg.sender] = true;
        if (betAmount > 0) {
            betClaimed[matchId][msg.sender] = true;
            if (m.status == Status.Settled && m.betPayoutPool > 0) {
                uint256 principal = _bets[matchId][msg.sender][m.outcome == Outcome.AWins ? 0 : 1];
                m.winClaimed += uint128(principal);
                m.betPaidOut += uint128(betAmount);
                if (dust > 0) accruedFees += dust;
            }
        }
        emit Claimed(matchId, msg.sender, playerAmount, betAmount);
        token.safeTransfer(msg.sender, playerAmount + betAmount);
    }

    // ================================================================== views

    function getMatch(uint256 matchId) external view returns (Match memory) {
        return _matches[matchId];
    }

    function phaseOf(uint256 matchId) public view returns (Phase) {
        Match storage m = _matches[matchId];
        if (m.status == Status.None) return Phase.None;
        if (_refunding(m)) return Phase.Refunding;
        if (m.status == Status.Settled) return Phase.Settled;
        if (_bettingOpen(m)) return Phase.Open;
        return Phase.Locked;
    }

    function bettingOpen(uint256 matchId) external view returns (bool) {
        return _matches[matchId].status == Status.Open && _bettingOpen(_matches[matchId]);
    }

    /// @notice Amounts bet by `bettor` on side A and side B.
    function betOf(uint256 matchId, address bettor) external view returns (uint256 onA, uint256 onB) {
        uint256[2] storage b = _bets[matchId][bettor];
        return (b[0], b[1]);
    }

    /// @notice What `account` would receive from {claim} right now.
    function claimable(uint256 matchId, address account)
        external
        view
        returns (uint256 playerAmount, uint256 betAmount)
    {
        Match storage m = _matches[matchId];
        if (m.status == Status.None) return (0, 0);
        (playerAmount, betAmount,) = _claimable(m, matchId, account);
    }

    /// @notice Gross payout for a hypothetical winning bet given current pools (UI odds helper, before rounding).
    function quote(uint256 matchId, Side side, uint256 amount) external view returns (uint256) {
        Match storage m = _matches[matchId];
        uint256 winPool = (side == Side.A ? m.poolA : m.poolB) + amount;
        uint256 total = uint256(m.poolA) + m.poolB + amount;
        uint256 net = total - (total * m.feeBps) / BPS;
        return (amount * net) / winPool;
    }

    function hashResult(uint256 matchId, Outcome outcome, uint256 sigDeadline) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(RESULT_TYPEHASH, matchId, uint8(outcome), sigDeadline)));
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    // ================================================================== internal

    function _get(uint256 matchId) internal view returns (Match storage m) {
        m = _matches[matchId];
        if (m.status == Status.None) revert UnknownMatch(matchId);
    }

    function _bettingOpen(Match storage m) internal view returns (bool) {
        // forge-lint: disable-next-line(block-timestamp)
        return m.status == Status.Open && block.timestamp < m.bettingCloses;
    }

    function _refunding(Match storage m) internal view returns (bool) {
        if (m.status == Status.Cancelled) return true;
        if (m.status == Status.Settled) return m.outcome == Outcome.Draw;
        // Open or Locked, not settled:
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp > m.deadline) return true; // timeout
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp >= m.bettingCloses && !(m.depositedA && m.depositedB)) return true; // never funded
        return false;
    }

    function _settle(uint256 matchId, Outcome outcome, address resolver) internal {
        Match storage m = _get(matchId);
        if (m.status != Status.Open && m.status != Status.Locked) revert BadStatus(m.status);
        if (outcome == Outcome.None) revert InvalidOutcome();
        if (!(m.depositedA && m.depositedB)) revert NotFunded();
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp > m.deadline) revert PastDeadline();

        m.status = Status.Settled;
        m.outcome = outcome;
        uint256 fee;
        if (outcome != Outcome.Draw) {
            fee = (2 * uint256(m.stake) * m.feeBps) / BPS;
            uint256 winPool = outcome == Outcome.AWins ? m.poolA : m.poolB;
            if (winPool > 0) {
                uint256 total = uint256(m.poolA) + m.poolB;
                uint256 betFee = (total * m.feeBps) / BPS;
                m.betPayoutPool = uint128(total - betFee);
                fee += betFee;
            }
            accruedFees += fee;
        }
        emit MatchSettled(matchId, outcome, resolver, fee);
    }

    function _claimable(Match storage m, uint256 matchId, address account)
        internal
        view
        returns (uint256 playerAmount, uint256 betAmount, uint256 dust)
    {
        uint256[2] storage b = _bets[matchId][account];
        bool isA = account == m.playerA;
        bool isB = account == m.playerB;

        if (_refunding(m)) {
            if (!playerClaimed[matchId][account] && ((isA && m.depositedA) || (isB && m.depositedB))) {
                playerAmount = m.stake;
            }
            if (!betClaimed[matchId][account]) betAmount = b[0] + b[1];
            return (playerAmount, betAmount, 0);
        }
        if (m.status != Status.Settled) return (0, 0, 0);

        bool aWon = m.outcome == Outcome.AWins;
        if (!playerClaimed[matchId][account] && ((aWon && isA) || (!aWon && isB))) {
            uint256 pot = 2 * uint256(m.stake);
            playerAmount = pot - (pot * m.feeBps) / BPS;
        }
        if (!betClaimed[matchId][account]) {
            if (m.betPayoutPool == 0) {
                // nobody backed the winner: refund every bet
                betAmount = b[0] + b[1];
            } else {
                uint256 principal = aWon ? b[0] : b[1];
                if (principal > 0) {
                    uint256 winPool = aWon ? m.poolA : m.poolB;
                    betAmount = (principal * m.betPayoutPool) / winPool;
                    if (m.winClaimed + principal == winPool) {
                        // last winning claimer: remaining rounding dust goes to the treasury
                        dust = m.betPayoutPool - m.betPaidOut - betAmount;
                    }
                }
            }
        }
    }

    function _setFee(uint16 feeBps_) internal {
        if (feeBps_ > MAX_FEE_BPS) revert FeeTooHigh(feeBps_);
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }

    function _setTreasury(address treasury_) internal {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasurySet(treasury_);
    }

    function _setLimits(uint128 minStake_, uint128 maxStake_, uint128 minBet_, uint128 maxBet_) internal {
        if (minStake_ == 0 || minStake_ > maxStake_ || minBet_ == 0 || minBet_ > maxBet_) revert InvalidLimits();
        minStake = minStake_;
        maxStake = maxStake_;
        minBet = minBet_;
        maxBet = maxBet_;
        emit LimitsSet(minStake_, maxStake_, minBet_, maxBet_);
    }
}
