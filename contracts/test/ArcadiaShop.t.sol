// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {IERC1155Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {ArcadiaShop} from "../src/ArcadiaShop.sol";

contract NoReceive {}

contract ArcadiaShopTest is Test {
    ArcadiaShop internal s;
    address internal admin = makeAddr("admin");
    address internal game = makeAddr("game");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    function setUp() public {
        s = new ArcadiaShop(admin, "https://arcadia.example/api/shop/{id}.json");
        vm.startPrank(admin);
        s.grantRole(s.GAME_ROLE(), game);
        s.setItem(1, 0.0001 ether, 0, true);
        s.setItem(2, 0.0002 ether, 0, true);
        s.setItem(3, 0.00015 ether, 0, true);
        s.setItem(4, 0.0001 ether, 0, true);
        s.setItem(100, 0.0005 ether, 500, true);
        vm.stopPrank();
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    function test_PriceAndItems() public view {
        assertEq(s.price(1), 0.0001 ether);
        assertEq(s.price(100), 0.0005 ether);
        assertEq(s.price(999), 0);
        uint256[] memory ids = s.itemIds();
        assertEq(ids.length, 5);
        assertEq(ids[4], 100);
        ArcadiaShop.Item memory it = s.getItem(100);
        assertEq(it.coinAmount, 500);
        assertTrue(it.listed);
        assertEq(s.getItem(1).coinAmount, 0);
    }

    function test_SetItemInvalidId() public {
        vm.startPrank(admin);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.InvalidItemId.selector, 0));
        s.setItem(0, 1, 0, true);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.InvalidItemId.selector, 5));
        s.setItem(5, 1, 0, true);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.InvalidItemId.selector, 99));
        s.setItem(99, 1, 0, true);
        vm.stopPrank();
    }

    function test_UpdateItemDoesNotDuplicateId() public {
        vm.prank(admin);
        s.setItem(1, 0.0003 ether, 0, false);
        assertEq(s.itemIds().length, 5);
        assertEq(s.price(1), 0.0003 ether);
    }

    function test_Buy() public {
        vm.expectEmit(true, true, false, true, address(s));
        emit ArcadiaShop.Purchased(alice, 2, 3, 0.0006 ether);
        vm.prank(alice);
        s.buy{value: 0.0006 ether}(2, 3);
        assertEq(s.balanceOf(alice, 2), 3);
        assertEq(address(s).balance, 0.0006 ether);
    }

    function test_BuyWrongPrice() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.WrongPayment.selector, 0.0002 ether, 0.0003 ether));
        s.buy{value: 0.0003 ether}(1, 2);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.WrongPayment.selector, 0.0002 ether, 0));
        s.buy(1, 2);
        vm.stopPrank();
    }

    function test_BuyUnlistedOrBadQty() public {
        vm.prank(admin);
        s.setItem(3, 0.00015 ether, 0, false);
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.NotListed.selector, 3));
        s.buy{value: 0.00015 ether}(3, 1);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaShop.NotListed.selector, 77));
        s.buy{value: 0}(77, 1);
        vm.expectRevert(ArcadiaShop.InvalidQuantity.selector);
        s.buy{value: 0}(1, 0);
        vm.stopPrank();
    }

    function test_BuyToContractWithoutReceiverReverts() public {
        NoReceive nr = new NoReceive();
        vm.deal(address(nr), 1 ether);
        vm.prank(address(nr));
        vm.expectRevert(abi.encodeWithSelector(IERC1155Errors.ERC1155InvalidReceiver.selector, address(nr)));
        s.buy{value: 0.0001 ether}(1, 1);
    }

    function test_Consume() public {
        vm.startPrank(alice);
        s.buy{value: 0.0005 ether}(1, 5);
        vm.expectEmit(true, true, true, true, address(s));
        emit ArcadiaShop.Consumed(alice, 1, 2, alice);
        s.consume(1, 2);
        assertEq(s.balanceOf(alice, 1), 3);
        vm.expectRevert(abi.encodeWithSelector(IERC1155Errors.ERC1155InsufficientBalance.selector, alice, 3, 4, 1));
        s.consume(1, 4);
        vm.expectRevert(ArcadiaShop.InvalidQuantity.selector);
        s.consume(1, 0);
        vm.stopPrank();
    }

    function test_ConsumeFor() public {
        vm.prank(alice);
        s.buy{value: 0.001 ether}(100, 2);
        vm.prank(game);
        s.consumeFor(alice, 100, 1);
        assertEq(s.balanceOf(alice, 100), 1);

        bytes32 role = s.GAME_ROLE();
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, bob, role));
        s.consumeFor(alice, 100, 1);
    }

    function test_BalancesOf() public {
        vm.startPrank(alice);
        s.buy{value: 0.0002 ether}(1, 2);
        s.buy{value: 0.0005 ether}(100, 1);
        vm.stopPrank();
        (uint256[] memory ids, uint256[] memory bals) = s.balancesOf(alice);
        assertEq(ids.length, 5);
        assertEq(bals.length, 5);
        assertEq(ids[0], 1);
        assertEq(bals[0], 2);
        assertEq(bals[1], 0);
        assertEq(ids[4], 100);
        assertEq(bals[4], 1);
    }

    function test_Pause() public {
        vm.prank(alice);
        s.buy{value: 0.0001 ether}(1, 1);
        vm.prank(admin);
        s.pause();
        vm.startPrank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        s.buy{value: 0.0001 ether}(1, 1);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        s.consume(1, 1);
        vm.stopPrank();
        vm.prank(game);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        s.consumeFor(alice, 1, 1);
        vm.prank(admin);
        s.unpause();
        vm.prank(alice);
        s.consume(1, 1);
    }

    function test_Withdraw() public {
        vm.prank(alice);
        s.buy{value: 0.0005 ether}(100, 1);
        address payable to = payable(makeAddr("vault"));
        vm.prank(admin);
        s.withdraw(to);
        assertEq(to.balance, 0.0005 ether);

        vm.prank(admin);
        vm.expectRevert(ArcadiaShop.NothingToWithdraw.selector);
        s.withdraw(to);
    }

    function test_AccessControl() public {
        vm.startPrank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, s.SHOP_ADMIN_ROLE())
        );
        s.setItem(1, 1, 0, true);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, s.SHOP_ADMIN_ROLE())
        );
        s.setURI("x");
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, s.PAUSER_ROLE())
        );
        s.pause();
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, s.TREASURER_ROLE())
        );
        s.withdraw(payable(alice));
        vm.stopPrank();
    }

    function test_Uri() public {
        assertEq(s.uri(1), "https://arcadia.example/api/shop/{id}.json");
        vm.prank(admin);
        s.setURI("ipfs://x/{id}.json");
        assertEq(s.uri(1), "ipfs://x/{id}.json");
    }
}
