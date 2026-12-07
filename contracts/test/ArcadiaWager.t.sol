// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ArcadiaWager} from "../src/ArcadiaWager.sol";
import {MockERC20} from "../src/MockERC20.sol";

contract ReentrantToken is MockERC20 {
    ArcadiaWager public target;
    uint256 public id;

    constructor() MockERC20("R", "R", 18) {}

    function arm(ArcadiaWager t, uint256 id_) external {
        target = t;
        id = id_;
    }

    function transfer(address to, uint256 amount) public override returns (bool) {
        bool ok = super.transfer(to, amount);
        if (address(target) != address(0)) {
            ArcadiaWager t = target;
            target = ArcadiaWager(address(0));
            t.claim(id); // must revert (nonReentrant)
        }
        return ok;
    }
}

contract ArcadiaWagerTest is Test {
    MockERC20 internal arb;
    ArcadiaWager internal w;

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal server = makeAddr("server");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal s1 = makeAddr("s1");
    address internal s2 = makeAddr("s2");
    address internal s3 = makeAddr("s3");
    address internal eve = makeAddr("eve");
    uint256 internal signerPk = 0x5157;
    address internal signer;

    uint16 internal constant FEE = 250; // 2.5%
    uint128 internal constant STAKE = 10 ether;
    uint64 internal constant WINDOW = 10 minutes;

    ArcadiaWager.Side internal constant A = ArcadiaWager.Side.A;
    ArcadiaWager.Side internal constant B = ArcadiaWager.Side.B;

    function setUp() public {
        vm.warp(1_750_000_000);
        signer = vm.addr(signerPk);
        arb = new MockERC20("Arbitrum", "ARB", 18);
        w = new ArcadiaWager(admin, arb, treasury, signer, server, FEE, 1 ether, 1000 ether, 0.1 ether, 500 ether);
        address[7] memory users = [alice, bob, s1, s2, s3, eve, server];
        for (uint256 i; i < users.length; ++i) {
            arb.mint(users[i], 10_000 ether);
            vm.prank(users[i]);
            arb.approve(address(w), type(uint256).max);
        }
    }

    // ------------------------------------------------------------- helpers

    function _create() internal returns (uint256 id) {
        vm.prank(alice);
        id = w.createMatch(alice, bob, STAKE, WINDOW);
    }

    function _funded() internal returns (uint256 id) {
        id = _create();
        vm.prank(alice);
        w.deposit(id);
        vm.prank(bob);
        w.deposit(id);
    }

    function _bet(address who, uint256 id, ArcadiaWager.Side side, uint128 amt) internal {
        vm.prank(who);
        w.placeBet(id, side, amt);
    }

    function _sign(uint256 pk, uint256 id, ArcadiaWager.Outcome o, uint256 dl) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(abi.encode(w.RESULT_TYPEHASH(), id, uint8(o), dl));
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", w.domainSeparator(), structHash));
        assertEq(digest, w.hashResult(id, o, dl));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _claim(address who, uint256 id) internal returns (uint256 total) {
        uint256 before = arb.balanceOf(who);
        vm.prank(who);
        w.claim(id);
        total = arb.balanceOf(who) - before;
    }

    // ------------------------------------------------------------- config

    function test_Constructor() public view {
        assertEq(address(w.token()), address(arb));
        assertEq(w.treasury(), treasury);
        assertEq(w.feeBps(), FEE);
        assertTrue(w.hasRole(w.RESOLVER_ROLE(), server));
        assertTrue(w.hasRole(w.GAME_SIGNER_ROLE(), signer));
        assertTrue(w.hasRole(w.PAUSER_ROLE(), admin));
        bytes32 expected = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("ArcadiaWager"),
                keccak256("1"),
                block.chainid,
                address(w)
            )
        );
        assertEq(w.domainSeparator(), expected);
        assertEq(w.RESULT_TYPEHASH(), keccak256("Result(uint256 matchId,uint8 outcome,uint256 deadline)"));
    }

    function test_FeeCap() public {
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.FeeTooHigh.selector, uint16(501)));
        new ArcadiaWager(admin, arb, treasury, signer, server, 501, 1, 2, 1, 2);
        vm.prank(admin);
        w.setFee(500);
        assertEq(w.feeBps(), 500);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.FeeTooHigh.selector, uint16(600)));
        w.setFee(600);
        vm.prank(eve);
        vm.expectRevert();
        w.setFee(0);
    }

    function test_InvalidLimits() public {
        vm.startPrank(admin);
        vm.expectRevert(ArcadiaWager.InvalidLimits.selector);
        w.setLimits(0, 1, 1, 1);
        vm.expectRevert(ArcadiaWager.InvalidLimits.selector);
        w.setLimits(5, 4, 1, 1);
        vm.expectRevert(ArcadiaWager.InvalidLimits.selector);
        w.setLimits(1, 1, 3, 2);
        vm.stopPrank();
    }

    // ------------------------------------------------------------- create / deposit / bet

    function test_CreateByPlayerOrServer() public {
        vm.prank(bob);
        uint256 id1 = w.createMatch(alice, bob, STAKE, WINDOW);
        vm.prank(server);
        uint256 id2 = w.createMatch(alice, bob, STAKE, WINDOW);
        assertEq(id1, 1);
        assertEq(id2, 2);
        ArcadiaWager.Match memory m = w.getMatch(2);
        assertEq(m.playerA, alice);
        assertEq(m.stake, STAKE);
        assertEq(m.bettingCloses, block.timestamp + WINDOW);
        assertEq(m.deadline, block.timestamp + WINDOW + 1 days);
        assertEq(m.feeBps, FEE);
        assertEq(uint8(w.phaseOf(2)), uint8(ArcadiaWager.Phase.Open));
    }

    function test_CreateReverts() public {
        vm.prank(eve);
        vm.expectRevert(ArcadiaWager.NotAuthorized.selector);
        w.createMatch(alice, bob, STAKE, WINDOW);
        vm.startPrank(alice);
        vm.expectRevert(ArcadiaWager.SamePlayers.selector);
        w.createMatch(alice, alice, STAKE, WINDOW);
        vm.expectRevert(ArcadiaWager.ZeroAddress.selector);
        w.createMatch(alice, address(0), STAKE, WINDOW);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.StakeOutOfRange.selector, uint256(0.5 ether)));
        w.createMatch(alice, bob, 0.5 ether, WINDOW);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.StakeOutOfRange.selector, uint256(1001 ether)));
        w.createMatch(alice, bob, 1001 ether, WINDOW);
        vm.expectRevert(ArcadiaWager.InvalidWindow.selector);
        w.createMatch(alice, bob, STAKE, 30);
        vm.expectRevert(ArcadiaWager.InvalidWindow.selector);
        w.createMatch(alice, bob, STAKE, 8 days);
        vm.stopPrank();
    }

    function test_DepositRules() public {
        uint256 id = _create();
        vm.prank(eve);
        vm.expectRevert(ArcadiaWager.NotPlayer.selector);
        w.deposit(id);
        vm.prank(alice);
        w.deposit(id);
        assertEq(arb.balanceOf(address(w)), STAKE);
        vm.prank(alice);
        vm.expectRevert(ArcadiaWager.AlreadyDeposited.selector);
        w.deposit(id);
        vm.warp(block.timestamp + WINDOW);
        vm.prank(bob);
        vm.expectRevert(ArcadiaWager.BettingClosed.selector);
        w.deposit(id);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.UnknownMatch.selector, uint256(99)));
        w.deposit(99);
    }

    function test_BetRules() public {
        uint256 id = _funded();
        vm.prank(alice);
        vm.expectRevert(ArcadiaWager.CannotBetOnOpponent.selector);
        w.placeBet(id, B, 1 ether);
        vm.prank(bob);
        vm.expectRevert(ArcadiaWager.CannotBetOnOpponent.selector);
        w.placeBet(id, A, 1 ether);
        _bet(alice, id, A, 1 ether); // backing yourself is fine

        vm.prank(s1);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.BetOutOfRange.selector, uint256(0.01 ether)));
        w.placeBet(id, A, 0.01 ether);
        _bet(s1, id, A, 300 ether);
        vm.prank(s1);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.BetOutOfRange.selector, uint256(501 ether)));
        w.placeBet(id, B, 201 ether); // per-bettor cap across both sides
        _bet(s1, id, B, 200 ether);
        (uint256 onA, uint256 onB) = w.betOf(id, s1);
        assertEq(onA, 300 ether);
        assertEq(onB, 200 ether);
        ArcadiaWager.Match memory m = w.getMatch(id);
        assertEq(m.poolA, 301 ether);
        assertEq(m.poolB, 200 ether);
    }

    function test_LockClosesBetting() public {
        uint256 id = _create();
        vm.prank(server);
        vm.expectRevert(ArcadiaWager.NotFunded.selector);
        w.lock(id);
        vm.prank(alice);
        w.deposit(id);
        vm.prank(bob);
        w.deposit(id);
        vm.prank(eve);
        vm.expectRevert();
        w.lock(id);
        vm.expectEmit(true, false, false, false);
        emit ArcadiaWager.MatchLocked(id);
        vm.prank(server);
        w.lock(id);
        assertFalse(w.bettingOpen(id));
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Locked));
        vm.prank(s1);
        vm.expectRevert(ArcadiaWager.BettingClosed.selector);
        w.placeBet(id, A, 1 ether);
    }

    function test_BettingClosesAfterWindow() public {
        uint256 id = _funded();
        vm.warp(block.timestamp + WINDOW);
        vm.prank(s1);
        vm.expectRevert(ArcadiaWager.BettingClosed.selector);
        w.placeBet(id, A, 1 ether);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Locked));
    }

    // ------------------------------------------------------------- happy path

    function test_HappyPath_AWins() public {
        uint256 id = _funded();
        _bet(s1, id, A, 30 ether);
        _bet(s2, id, A, 10 ether);
        _bet(s3, id, B, 60 ether);
        vm.prank(server);
        w.lock(id);

        vm.expectEmit(true, true, false, true);
        // fee = 20 * 2.5% + 100 * 2.5% = 0.5 + 2.5
        emit ArcadiaWager.MatchSettled(id, ArcadiaWager.Outcome.AWins, server, 3 ether);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Settled));

        (uint256 pa, uint256 ba) = w.claimable(id, alice);
        assertEq(pa, 19.5 ether);
        assertEq(ba, 0);
        assertEq(_claim(alice, id), 19.5 ether);
        // net bet pool 97.5; s1 = 30/40, s2 = 10/40
        assertEq(_claim(s1, id), 73.125 ether);
        assertEq(_claim(s2, id), 24.375 ether);

        vm.prank(bob);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);
        vm.prank(s3);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);

        assertEq(w.accruedFees(), 3 ether);
        w.withdrawFees();
        assertEq(arb.balanceOf(treasury), 3 ether);
        assertEq(arb.balanceOf(address(w)), 0);
    }

    function test_SettleWithSignature_BWins() public {
        uint256 id = _funded();
        _bet(s1, id, B, 5 ether);
        _bet(s2, id, A, 5 ether);
        uint256 dl = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, id, ArcadiaWager.Outcome.BWins, dl);
        vm.prank(eve); // anyone can relay
        w.settleWithSignature(id, ArcadiaWager.Outcome.BWins, dl, sig);
        assertEq(_claim(bob, id), 19.5 ether);
        assertEq(_claim(s1, id), 9.75 ether);
        w.withdrawFees();
        assertEq(arb.balanceOf(treasury), 0.75 ether);
        assertEq(arb.balanceOf(address(w)), 0);
    }

    function test_PlayerAlsoBettor() public {
        uint256 id = _funded();
        _bet(alice, id, A, 10 ether);
        _bet(s1, id, B, 10 ether);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        (uint256 pa, uint256 ba) = w.claimable(id, alice);
        assertEq(pa, 19.5 ether);
        assertEq(ba, 19.5 ether);
        assertEq(_claim(alice, id), 39 ether);
    }

    // ------------------------------------------------------------- refunds

    function test_Draw_FullRefunds() public {
        uint256 id = _funded();
        _bet(s1, id, A, 7 ether);
        _bet(s2, id, B, 3 ether);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.Draw);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Refunding));
        assertEq(_claim(alice, id), STAKE);
        assertEq(_claim(bob, id), STAKE);
        assertEq(_claim(s1, id), 7 ether);
        assertEq(_claim(s2, id), 3 ether);
        assertEq(w.accruedFees(), 0);
        assertEq(arb.balanceOf(address(w)), 0);
    }

    function test_Timeout_FullRefunds() public {
        uint256 id = _funded();
        _bet(s1, id, A, 4 ether);
        _bet(s2, id, B, 6 ether);
        ArcadiaWager.Match memory m = w.getMatch(id);
        vm.warp(m.deadline);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Locked));
        vm.prank(s1);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);

        vm.warp(uint256(m.deadline) + 1);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Refunding));
        vm.prank(server);
        vm.expectRevert(ArcadiaWager.PastDeadline.selector);
        w.settle(id, ArcadiaWager.Outcome.AWins);

        assertEq(_claim(alice, id), STAKE);
        assertEq(_claim(bob, id), STAKE);
        assertEq(_claim(s1, id), 4 ether);
        assertEq(_claim(s2, id), 6 ether);
        assertEq(arb.balanceOf(address(w)), 0);
    }

    function test_UnfundedAfterWindow_Refunds() public {
        uint256 id = _create();
        vm.prank(alice);
        w.deposit(id);
        _bet(s1, id, A, 2 ether);
        vm.warp(block.timestamp + WINDOW);
        assertEq(uint8(w.phaseOf(id)), uint8(ArcadiaWager.Phase.Refunding));
        vm.prank(server);
        vm.expectRevert(ArcadiaWager.NotFunded.selector);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        assertEq(_claim(alice, id), STAKE);
        assertEq(_claim(s1, id), 2 ether);
        vm.prank(bob);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);
    }

    function test_Cancel() public {
        uint256 id = _create();
        vm.prank(alice);
        w.deposit(id);
        _bet(s1, id, B, 2 ether);
        vm.prank(eve);
        vm.expectRevert(ArcadiaWager.NotAuthorized.selector);
        w.cancel(id);
        vm.prank(alice); // player may cancel while not fully funded
        w.cancel(id);
        assertEq(_claim(alice, id), STAKE);
        assertEq(_claim(s1, id), 2 ether);
        vm.prank(server);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.BadStatus.selector, ArcadiaWager.Status.Cancelled));
        w.settle(id, ArcadiaWager.Outcome.AWins);
    }

    function test_CancelFundedOnlyResolver() public {
        uint256 id = _funded();
        vm.prank(bob);
        vm.expectRevert(ArcadiaWager.NotAuthorized.selector);
        w.cancel(id);
        vm.prank(server);
        w.cancel(id);
        assertEq(_claim(bob, id), STAKE);
    }

    function test_NoWinningBettors_RefundAllBets() public {
        uint256 id = _funded();
        _bet(s1, id, B, 8 ether);
        _bet(s2, id, B, 2 ether);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        assertEq(_claim(alice, id), 19.5 ether);
        assertEq(_claim(s1, id), 8 ether);
        assertEq(_claim(s2, id), 2 ether);
        assertEq(w.accruedFees(), 0.5 ether); // player-pot fee only
        w.withdrawFees();
        assertEq(arb.balanceOf(address(w)), 0);
    }

    // ------------------------------------------------------------- fee math & dust

    function test_FeeRoundingDustGoesToTreasury() public {
        vm.prank(admin);
        w.setFee(333);
        vm.prank(alice);
        uint256 id = w.createMatch(alice, bob, 1 ether + 7, WINDOW);
        vm.prank(alice);
        w.deposit(id);
        vm.prank(bob);
        w.deposit(id);
        _bet(s1, id, A, 1 ether + 1);
        _bet(s2, id, A, 1 ether + 1);
        _bet(s3, id, A, 1 ether + 1);
        _bet(eve, id, B, 1 ether + 3);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);

        uint256 pot = 2 * (1 ether + 7);
        uint256 potFee = (pot * 333) / 10_000;
        uint256 total = 4 ether + 6;
        uint256 betFee = (total * 333) / 10_000;
        uint256 net = total - betFee;
        uint256 each = ((1 ether + 1) * net) / (3 ether + 3);
        uint256 dust = net - 3 * each;
        assertGt(dust, 0, "test should produce dust");

        assertEq(_claim(alice, id), pot - potFee);
        assertEq(_claim(s1, id), each);
        assertEq(_claim(s2, id), each);
        assertEq(w.accruedFees(), potFee + betFee);
        assertEq(_claim(s3, id), each);
        assertEq(w.accruedFees(), potFee + betFee + dust);
        w.withdrawFees();
        assertEq(arb.balanceOf(address(w)), 0, "nothing stranded");
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.withdrawFees();
    }

    function test_FeeSnapshotAtCreation() public {
        uint256 id = _funded();
        vm.prank(admin);
        w.setFee(0);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        assertEq(_claim(alice, id), 19.5 ether);
    }

    function test_Quote() public {
        uint256 id = _funded();
        _bet(s1, id, B, 30 ether);
        // betting 10 on A: pool 40, net 39, share 10/10
        assertEq(w.quote(id, A, 10 ether), 39 ether);
    }

    function testFuzz_Solvency(uint96[6] memory amts, bool[6] memory sides, uint8 rawOutcome) public {
        uint256 id = _funded();
        address[6] memory bettors = [s1, s2, s3, eve, makeAddr("x1"), makeAddr("x2")];
        for (uint256 i; i < 6; ++i) {
            uint128 a = uint128(bound(amts[i], 0.1 ether, 500 ether));
            arb.mint(bettors[i], a);
            vm.prank(bettors[i]);
            arb.approve(address(w), a);
            _bet(bettors[i], id, sides[i] ? A : B, a);
        }
        ArcadiaWager.Outcome o = ArcadiaWager.Outcome(bound(rawOutcome, 1, 3));
        vm.prank(server);
        w.settle(id, o);
        _claimIfAny(alice, id);
        _claimIfAny(bob, id);
        for (uint256 i; i < 6; ++i) {
            _claimIfAny(bettors[i], id);
        }
        if (w.accruedFees() > 0) w.withdrawFees();
        assertEq(arb.balanceOf(address(w)), 0);
    }

    function _claimIfAny(address who, uint256 id) internal {
        (uint256 p, uint256 b) = w.claimable(id, who);
        if (p + b > 0) {
            assertEq(_claim(who, id), p + b);
        }
    }

    // ------------------------------------------------------------- security

    function test_DoubleClaim() public {
        uint256 id = _funded();
        _bet(s1, id, A, 1 ether);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        _claim(alice, id);
        _claim(s1, id);
        vm.prank(alice);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);
        vm.prank(s1);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);
        (uint256 p, uint256 b) = w.claimable(id, alice);
        assertEq(p + b, 0);
    }

    function test_DoubleClaimRefund() public {
        uint256 id = _funded();
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.Draw);
        _claim(alice, id);
        vm.prank(alice);
        vm.expectRevert(ArcadiaWager.NothingToClaim.selector);
        w.claim(id);
    }

    function test_SignatureReplay() public {
        uint256 id = _funded();
        uint256 id2 = _funded();
        uint256 dl = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, id, ArcadiaWager.Outcome.AWins, dl);
        w.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl, sig);
        // same match again
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.BadStatus.selector, ArcadiaWager.Status.Settled));
        w.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl, sig);
        // different match: digest differs, recovered address is not the signer
        vm.expectRevert();
        w.settleWithSignature(id2, ArcadiaWager.Outcome.AWins, dl, sig);
        // tampered outcome
        vm.expectRevert();
        w.settleWithSignature(id2, ArcadiaWager.Outcome.BWins, dl, sig);
        // a different wager deployment (domain separation)
        ArcadiaWager w2 = new ArcadiaWager(admin, arb, treasury, signer, server, FEE, 1 ether, 1000 ether, 1, 1 ether);
        vm.expectRevert();
        w2.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl, sig);
    }

    function test_SignatureExpiredOrWrongSigner() public {
        uint256 id = _funded();
        uint256 dl = block.timestamp + 1 hours;
        bytes memory bad = _sign(0xBAD, id, ArcadiaWager.Outcome.AWins, dl);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.InvalidSigner.selector, vm.addr(0xBAD)));
        w.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl, bad);
        bytes memory sig = _sign(signerPk, id, ArcadiaWager.Outcome.AWins, dl);
        vm.warp(dl + 1);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.Expired.selector, dl));
        w.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl, sig);
        // revoked signer
        uint256 dl2 = block.timestamp + 1 hours;
        bytes memory sig2 = _sign(signerPk, id, ArcadiaWager.Outcome.AWins, dl2);
        bytes32 role = w.GAME_SIGNER_ROLE();
        vm.prank(admin);
        w.revokeRole(role, signer);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.InvalidSigner.selector, signer));
        w.settleWithSignature(id, ArcadiaWager.Outcome.AWins, dl2, sig2);
    }

    function test_UnauthorizedSettle() public {
        uint256 id = _funded();
        bytes32 role = w.RESOLVER_ROLE();
        address[3] memory who = [alice, bob, eve];
        for (uint256 i; i < 3; ++i) {
            vm.prank(who[i]);
            vm.expectRevert(
                abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, who[i], role)
            );
            w.settle(id, ArcadiaWager.Outcome.AWins);
        }
        vm.prank(server);
        vm.expectRevert(ArcadiaWager.InvalidOutcome.selector);
        w.settle(id, ArcadiaWager.Outcome.None);
        vm.prank(server);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        vm.prank(server);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaWager.BadStatus.selector, ArcadiaWager.Status.Settled));
        w.settle(id, ArcadiaWager.Outcome.BWins);
    }

    function test_Pause() public {
        uint256 id = _funded();
        _bet(s1, id, A, 1 ether);
        vm.prank(eve);
        vm.expectRevert();
        w.pause();
        vm.prank(admin);
        w.pause();
        vm.prank(s2);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        w.placeBet(id, A, 1 ether);
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        w.createMatch(alice, bob, STAKE, WINDOW);
        vm.prank(server);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        w.settle(id, ArcadiaWager.Outcome.AWins);
        // refunds still claimable while paused (timeout)
        vm.warp(uint256(w.getMatch(id).deadline) + 1);
        assertEq(_claim(s1, id), 1 ether);
        vm.prank(admin);
        w.unpause();
    }

    function test_ClaimReentrancyBlocked() public {
        ReentrantToken rt = new ReentrantToken();
        ArcadiaWager w3 = new ArcadiaWager(admin, rt, treasury, signer, server, FEE, 1 ether, 100 ether, 1, 100 ether);
        rt.mint(alice, 100 ether);
        rt.mint(bob, 100 ether);
        vm.prank(alice);
        rt.approve(address(w3), type(uint256).max);
        vm.prank(bob);
        rt.approve(address(w3), type(uint256).max);
        vm.prank(alice);
        uint256 id = w3.createMatch(alice, bob, 1 ether, WINDOW);
        vm.prank(alice);
        w3.deposit(id);
        vm.prank(bob);
        w3.deposit(id);
        vm.prank(server);
        w3.settle(id, ArcadiaWager.Outcome.Draw);
        rt.arm(w3, id);
        vm.prank(alice);
        vm.expectRevert(ReentrancyGuardReentrantCallSelector());
        w3.claim(id);
    }

    function ReentrancyGuardReentrantCallSelector() internal pure returns (bytes4) {
        return bytes4(keccak256("ReentrancyGuardReentrantCall()"));
    }

    function test_EventsOnCreateAndBet() public {
        vm.expectEmit(true, true, true, true);
        emit ArcadiaWager.MatchCreated(
            1,
            alice,
            bob,
            STAKE,
            uint64(block.timestamp + WINDOW),
            uint64(block.timestamp + WINDOW + 1 days),
            FEE,
            alice
        );
        uint256 id = _create();
        vm.expectEmit(true, true, false, true);
        emit ArcadiaWager.BetPlaced(id, s1, A, 2 ether, 2 ether, 0);
        _bet(s1, id, A, 2 ether);
    }
}
