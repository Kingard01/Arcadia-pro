// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ArcadiaToken} from "../src/ArcadiaToken.sol";
import {ArcadiaRewards} from "../src/ArcadiaRewards.sol";

contract ArcadiaRewardsTest is Test {
    ArcadiaToken internal token;
    ArcadiaRewards internal rewards;

    address internal admin = makeAddr("admin");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    uint256 internal signerPk = 0xA11CE;
    address internal signer;
    uint256 internal constant CAP = 1000;

    function setUp() public {
        vm.warp(1_750_000_000);
        signer = vm.addr(signerPk);
        token = new ArcadiaToken(admin);
        rewards = new ArcadiaRewards(admin, token, signer, CAP);
        vm.startPrank(admin);
        token.grantRole(token.MINTER_ROLE(), address(rewards));
        vm.stopPrank();
    }

    function _sign(uint256 pk, address player, uint256 coins, uint256 nonce, uint256 deadline)
        internal
        view
        returns (bytes memory)
    {
        bytes32 structHash = keccak256(abi.encode(rewards.CLAIM_TYPEHASH(), player, coins, nonce, deadline));
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", rewards.domainSeparator(), structHash));
        assertEq(digest, rewards.hashClaim(player, coins, nonce, deadline));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function test_DomainSeparatorMatchesSpec() public view {
        bytes32 expected = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("ArcadiaRewards"),
                keccak256("1"),
                block.chainid,
                address(rewards)
            )
        );
        assertEq(rewards.domainSeparator(), expected);
        assertEq(
            rewards.CLAIM_TYPEHASH(), keccak256("Claim(address player,uint256 coins,uint256 nonce,uint256 deadline)")
        );
    }

    function test_Claim() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 150, 1, deadline);
        vm.expectEmit(true, true, true, true, address(rewards));
        emit ArcadiaRewards.Claimed(alice, 150, 1, signer);
        vm.prank(alice);
        rewards.claim(150, 1, deadline, sig);
        assertEq(token.balanceOf(alice), 150 ether);
        assertTrue(rewards.nonceUsed(alice, 1));
        assertEq(rewards.remainingToday(alice), CAP - 150);
    }

    function test_ReplayReverts() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 7, deadline);
        vm.startPrank(alice);
        rewards.claim(10, 7, deadline, sig);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.NonceAlreadyUsed.selector, 7));
        rewards.claim(10, 7, deadline, sig);
        vm.stopPrank();
    }

    function test_OtherPlayerCannotUseSignature() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.prank(bob);
        vm.expectRevert(); // recovers some unrelated address -> InvalidSigner
        rewards.claim(10, 1, deadline, sig);
        assertEq(token.balanceOf(bob), 0);
    }

    function test_TamperedAmountReverts() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.prank(alice);
        vm.expectRevert();
        rewards.claim(999, 1, deadline, sig);
    }

    function test_ExpiredReverts() public {
        uint256 deadline = block.timestamp + 10;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.warp(deadline + 1);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.Expired.selector, deadline));
        rewards.claim(10, 1, deadline, sig);
    }

    function test_DeadlineInclusive() public {
        uint256 deadline = block.timestamp + 10;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.warp(deadline);
        vm.prank(alice);
        rewards.claim(10, 1, deadline, sig);
        assertEq(token.balanceOf(alice), 10 ether);
    }

    function test_WrongSignerReverts() public {
        uint256 deadline = block.timestamp + 1 hours;
        uint256 evilPk = 0xBAD;
        bytes memory sig = _sign(evilPk, alice, 10, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.InvalidSigner.selector, vm.addr(evilPk)));
        rewards.claim(10, 1, deadline, sig);
    }

    function test_ZeroCoinsReverts() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 0, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(ArcadiaRewards.ZeroAmount.selector);
        rewards.claim(0, 1, deadline, sig);
    }

    function test_DailyCap() public {
        uint256 deadline = block.timestamp + 3 days;
        vm.startPrank(alice);
        rewards.claim(600, 1, deadline, _sign(signerPk, alice, 600, 1, deadline));
        bytes memory sig2 = _sign(signerPk, alice, 500, 2, deadline);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.DailyCapExceeded.selector, 500, 400));
        rewards.claim(500, 2, deadline, sig2);
        // exactly the remainder is fine
        rewards.claim(400, 3, deadline, _sign(signerPk, alice, 400, 3, deadline));
        assertEq(rewards.remainingToday(alice), 0);

        // next UTC day resets the bucket; failed nonce 2 is still usable
        vm.warp((block.timestamp / 1 days + 1) * 1 days);
        assertEq(rewards.remainingToday(alice), CAP);
        rewards.claim(500, 2, deadline, sig2);
        vm.stopPrank();
        assertEq(token.balanceOf(alice), 1500 ether);
    }

    function test_DailyCapIsPerPlayer() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sa = _sign(signerPk, alice, CAP, 1, deadline);
        bytes memory sb = _sign(signerPk, bob, CAP, 1, deadline);
        vm.prank(alice);
        rewards.claim(CAP, 1, deadline, sa);
        vm.prank(bob);
        rewards.claim(CAP, 1, deadline, sb);
        assertEq(token.balanceOf(bob), CAP * 1 ether);
    }

    function test_LoweringCapBelowUsage() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory s1 = _sign(signerPk, alice, 800, 1, deadline);
        vm.prank(alice);
        rewards.claim(800, 1, deadline, s1);
        vm.prank(admin);
        rewards.setDailyCap(500);
        assertEq(rewards.remainingToday(alice), 0);
        bytes memory sig = _sign(signerPk, alice, 1, 2, deadline);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.DailyCapExceeded.selector, 1, 0));
        rewards.claim(1, 2, deadline, sig);
    }

    function test_Pause() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.prank(admin);
        rewards.pause();
        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        rewards.claim(10, 1, deadline, sig);
        vm.prank(admin);
        rewards.unpause();
        vm.prank(alice);
        rewards.claim(10, 1, deadline, sig);
    }

    function test_RevokedSignerReverts() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline);
        vm.startPrank(admin);
        rewards.revokeRole(rewards.GAME_SIGNER_ROLE(), signer);
        vm.stopPrank();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaRewards.InvalidSigner.selector, signer));
        rewards.claim(10, 1, deadline, sig);
    }

    function test_AccessControl() public {
        vm.startPrank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, alice, rewards.DEFAULT_ADMIN_ROLE()
            )
        );
        rewards.setDailyCap(1);
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, alice, rewards.PAUSER_ROLE()
            )
        );
        rewards.pause();
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, token.MINTER_ROLE())
        );
        token.mint(alice, 1);
        vm.stopPrank();
    }

    function test_RewardsWithoutMinterRoleFails() public {
        ArcadiaRewards r2 = new ArcadiaRewards(admin, token, signer, CAP);
        uint256 deadline = block.timestamp + 1 hours;
        bytes32 digest = r2.hashClaim(alice, 10, 1, deadline);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerPk, digest);
        bytes32 role = token.MINTER_ROLE();
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, address(r2), role)
        );
        r2.claim(10, 1, deadline, abi.encodePacked(r, s, v));
    }

    function test_SignatureFromOtherDeploymentRejected() public {
        ArcadiaRewards r2 = new ArcadiaRewards(admin, token, signer, CAP);
        vm.startPrank(admin);
        token.grantRole(token.MINTER_ROLE(), address(r2));
        vm.stopPrank();
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, 10, 1, deadline); // signed for `rewards`
        vm.prank(alice);
        vm.expectRevert();
        r2.claim(10, 1, deadline, sig);
    }

    function testFuzz_ClaimWithinCap(uint256 coins, uint256 nonce) public {
        coins = bound(coins, 1, CAP);
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _sign(signerPk, alice, coins, nonce, deadline);
        vm.prank(alice);
        rewards.claim(coins, nonce, deadline, sig);
        assertEq(token.balanceOf(alice), coins * 1 ether);
    }
}
