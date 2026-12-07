// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {IAccessControl} from "@openzeppelin/contracts/access/IAccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {ArcadiaCharacters} from "../src/ArcadiaCharacters.sol";
import {TestUtils} from "./utils/TestUtils.sol";

contract RejectingReceiver {
    receive() external payable {
        revert("no");
    }
}

contract ReentrantBuyer {
    ArcadiaCharacters internal immutable c;
    uint16 internal immutable typeId;

    constructor(ArcadiaCharacters c_, uint16 typeId_) payable {
        c = c_;
        typeId = typeId_;
    }

    function attack() external {
        c.buy{value: 0.0005 ether}(typeId, 1);
    }

    function onERC721Received(address, address, uint256, bytes calldata) external returns (bytes4) {
        c.buy{value: 0.0005 ether}(typeId, 1); // re-enter
        return this.onERC721Received.selector;
    }
}

contract ArcadiaCharactersTest is Test {
    ArcadiaCharacters internal c;

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal dave = makeAddr("dave");

    uint16 internal NOVA;
    uint16 internal REX;

    function setUp() public {
        c = new ArcadiaCharacters(admin, treasury);
        vm.startPrank(admin);
        NOVA = c.addType(
            "Nova",
            unicode"🦊",
            ArcadiaCharacters.Rarity.Common,
            ArcadiaCharacters.PerkType.CoinBoost,
            1250,
            0.0005 ether,
            100,
            true
        );
        REX = c.addType(
            "Rex",
            unicode"🦖",
            ArcadiaCharacters.Rarity.Legendary,
            ArcadiaCharacters.PerkType.ExtraLife,
            1,
            0.02 ether,
            2,
            true
        );
        vm.stopPrank();
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
    }

    // ------------------------------------------------------------ types

    function test_TypeRegistry() public view {
        assertEq(c.typeCount(), 2);
        ArcadiaCharacters.CharacterType memory t = c.getType(NOVA);
        assertEq(t.name, "Nova");
        assertEq(t.emoji, unicode"🦊");
        assertEq(uint8(t.rarity), uint8(ArcadiaCharacters.Rarity.Common));
        assertEq(uint8(t.perkType), uint8(ArcadiaCharacters.PerkType.CoinBoost));
        assertEq(t.perkValue, 1250);
        assertEq(t.priceWei, 0.0005 ether);
        assertEq(t.maxSupply, 100);
        assertEq(t.minted, 0);
        assertTrue(t.active);
    }

    function test_GetTypeInvalidReverts() public {
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.InvalidType.selector, uint16(0)));
        c.getType(0);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.InvalidType.selector, uint16(3)));
        c.getType(3);
    }

    function test_AddTypeRejectsUnsafeText() public {
        vm.startPrank(admin);
        vm.expectRevert(ArcadiaCharacters.InvalidText.selector);
        c.addType("Bad\"Name", "x", ArcadiaCharacters.Rarity.Common, ArcadiaCharacters.PerkType.None, 0, 0, 1, true);
        vm.expectRevert(ArcadiaCharacters.InvalidText.selector);
        c.addType("<script>", "x", ArcadiaCharacters.Rarity.Common, ArcadiaCharacters.PerkType.None, 0, 0, 1, true);
        vm.expectRevert(ArcadiaCharacters.InvalidText.selector);
        c.addType("", "x", ArcadiaCharacters.Rarity.Common, ArcadiaCharacters.PerkType.None, 0, 0, 1, true);
        vm.stopPrank();
    }

    function test_UpdateTypeAndMaxSupplyFloor() public {
        vm.prank(alice);
        c.buy{value: 0.04 ether}(REX, 2);
        vm.startPrank(admin);
        vm.expectRevert(ArcadiaCharacters.MaxSupplyBelowMinted.selector);
        c.updateType(
            REX,
            "Rex",
            unicode"🦖",
            ArcadiaCharacters.Rarity.Legendary,
            ArcadiaCharacters.PerkType.ExtraLife,
            2,
            1,
            1,
            true
        );
        c.updateType(
            REX,
            "Rex II",
            unicode"🦖",
            ArcadiaCharacters.Rarity.Legendary,
            ArcadiaCharacters.PerkType.ExtraLife,
            2,
            1,
            5,
            true
        );
        vm.stopPrank();
        ArcadiaCharacters.CharacterType memory t = c.getType(REX);
        assertEq(t.name, "Rex II");
        assertEq(t.minted, 2);
        assertEq(t.maxSupply, 5);
        assertEq(t.priceWei, 1);
    }

    // ------------------------------------------------------------ buy

    function test_Buy() public {
        vm.expectEmit(true, true, false, true, address(c));
        emit ArcadiaCharacters.CharactersBought(alice, NOVA, 3, 0.0015 ether);
        vm.prank(alice);
        c.buy{value: 0.0015 ether}(NOVA, 3);

        assertEq(c.balanceOf(alice), 3);
        assertEq(c.ownerOf(1), alice);
        assertEq(c.typeOf(1), NOVA);
        assertEq(c.getType(NOVA).minted, 3);
        assertEq(address(c).balance, 0.0015 ether);

        uint256[] memory ids = c.tokensOfOwner(alice);
        assertEq(ids.length, 3);
        assertEq(ids[0], 1);
        assertEq(ids[2], 3);
    }

    function test_BuyWrongPriceReverts() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.WrongPayment.selector, 0.001 ether, 0.0011 ether));
        c.buy{value: 0.0011 ether}(NOVA, 2); // overpay -> revert, no refunds
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.WrongPayment.selector, 0.001 ether, 0.0009 ether));
        c.buy{value: 0.0009 ether}(NOVA, 2);
        vm.stopPrank();
    }

    function test_BuyInvalidQtyOrType() public {
        vm.startPrank(alice);
        vm.expectRevert(ArcadiaCharacters.InvalidQuantity.selector);
        c.buy{value: 0}(NOVA, 0);
        vm.expectRevert(ArcadiaCharacters.InvalidQuantity.selector);
        c.buy{value: 0.0105 ether}(NOVA, 21);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.InvalidType.selector, uint16(9)));
        c.buy{value: 0}(9, 1);
        vm.stopPrank();
    }

    function test_BuyInactiveReverts() public {
        vm.prank(admin);
        c.setTypeActive(NOVA, false);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.TypeInactive.selector, NOVA));
        c.buy{value: 0.0005 ether}(NOVA, 1);
    }

    function test_MaxSupply() public {
        vm.prank(alice);
        c.buy{value: 0.02 ether}(REX, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.ExceedsMaxSupply.selector, REX, 2, 1));
        c.buy{value: 0.04 ether}(REX, 2);
        vm.prank(bob);
        c.buy{value: 0.02 ether}(REX, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.ExceedsMaxSupply.selector, REX, 1, 0));
        c.buy{value: 0.02 ether}(REX, 1);
    }

    function testFuzz_BuyExactPrice(uint8 qty) public {
        qty = uint8(bound(qty, 1, 20));
        vm.prank(alice);
        c.buy{value: uint256(qty) * 0.0005 ether}(NOVA, qty);
        assertEq(c.balanceOf(alice), qty);
    }

    function test_BuyReentrancyBlocked() public {
        ReentrantBuyer rb = new ReentrantBuyer{value: 1 ether}(c, NOVA);
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        rb.attack();
    }

    // ------------------------------------------------------------ airdrop

    function test_Airdrop() public {
        address[] memory to = new address[](3);
        to[0] = alice;
        to[1] = bob;
        to[2] = carol;
        vm.prank(admin);
        c.airdrop(to, NOVA);
        assertEq(c.balanceOf(alice), 1);
        assertEq(c.balanceOf(bob), 1);
        assertEq(c.balanceOf(carol), 1);
        assertEq(c.getType(NOVA).minted, 3);
    }

    function test_AirdropRespectsMaxSupply() public {
        address[] memory to = new address[](3);
        to[0] = alice;
        to[1] = bob;
        to[2] = carol;
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.ExceedsMaxSupply.selector, REX, 3, 2));
        c.airdrop(to, REX);
    }

    function test_AirdropOnlyRole() public {
        address[] memory to = new address[](1);
        to[0] = alice;
        bytes32 role = c.AIRDROPPER_ROLE();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        c.airdrop(to, NOVA);
    }

    // ------------------------------------------------------------ merkle claim

    function _leaf(address a, uint16 typeId) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(a, typeId))));
    }

    function _setupDrop() internal returns (bytes32[] memory aliceProof, bytes32[] memory carolProof) {
        bytes32[4] memory leaves = [_leaf(alice, NOVA), _leaf(bob, NOVA), _leaf(carol, NOVA), _leaf(dave, NOVA)];
        bytes32 root;
        (root, aliceProof) = TestUtils.tree4(leaves, 0);
        (, carolProof) = TestUtils.tree4(leaves, 2);
        vm.prank(admin);
        c.setAirdropRoot(NOVA, root);
    }

    function test_MerkleClaim() public {
        (bytes32[] memory aliceProof, bytes32[] memory carolProof) = _setupDrop();
        assertFalse(c.hasClaimed(NOVA, alice));
        vm.prank(alice);
        c.claimAirdrop(NOVA, aliceProof);
        vm.prank(carol);
        c.claimAirdrop(NOVA, carolProof);
        assertEq(c.balanceOf(alice), 1);
        assertEq(c.balanceOf(carol), 1);
        assertTrue(c.hasClaimed(NOVA, alice));
        assertEq(c.getType(NOVA).minted, 2);
    }

    function test_MerkleDoubleClaimReverts() public {
        (bytes32[] memory aliceProof,) = _setupDrop();
        vm.startPrank(alice);
        c.claimAirdrop(NOVA, aliceProof);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.AlreadyClaimed.selector, alice, NOVA));
        c.claimAirdrop(NOVA, aliceProof);
        vm.stopPrank();
    }

    function test_MerkleInvalidProofReverts() public {
        (bytes32[] memory aliceProof,) = _setupDrop();
        address eve = makeAddr("eve");
        vm.prank(eve);
        vm.expectRevert(ArcadiaCharacters.InvalidProof.selector);
        c.claimAirdrop(NOVA, aliceProof);
        // right person, proof for a different type's drop
        vm.prank(admin);
        c.setAirdropRoot(REX, keccak256("other"));
        vm.prank(alice);
        vm.expectRevert(ArcadiaCharacters.InvalidProof.selector);
        c.claimAirdrop(REX, aliceProof);
    }

    function test_MerkleNoDropReverts() public {
        bytes32[] memory proof = new bytes32[](0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(ArcadiaCharacters.NoActiveDrop.selector, REX));
        c.claimAirdrop(REX, proof);
    }

    function test_MerkleNewRoundAllowsReclaim() public {
        (bytes32[] memory aliceProof,) = _setupDrop();
        vm.prank(alice);
        c.claimAirdrop(NOVA, aliceProof);
        _setupDrop(); // new round, same tree
        assertEq(c.airdropRound(NOVA), 2);
        assertFalse(c.hasClaimed(NOVA, alice));
        vm.prank(alice);
        c.claimAirdrop(NOVA, aliceProof);
        assertEq(c.balanceOf(alice), 2);
    }

    // ------------------------------------------------------------ gift

    function test_Gift() public {
        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);
        vm.prank(alice);
        c.gift(bob, 1);
        assertEq(c.ownerOf(1), bob);
        assertEq(c.tokensOfOwner(alice).length, 0);
        assertEq(c.tokensOfOwner(bob)[0], 1);
    }

    function test_GiftNotOwnerReverts() public {
        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721InsufficientApproval.selector, bob, 1));
        c.gift(carol, 1);
    }

    // ------------------------------------------------------------ tokenURI

    function test_TokenURIDecodesToJson() public {
        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);
        string memory uri = c.tokenURI(1);
        string memory b64 = TestUtils.stripPrefix(uri, "data:application/json;base64,");
        string memory json = string(TestUtils.base64Decode(b64));

        assertEq(vm.parseJsonString(json, ".name"), "Nova #1");
        assertEq(vm.parseJsonString(json, ".attributes[0].value"), "Common");
        assertEq(vm.parseJsonString(json, ".attributes[3].value"), "CoinBoost");
        assertEq(vm.parseJsonUint(json, ".attributes[4].value"), 1250);
        assertEq(vm.parseJsonString(json, ".attributes[5].value"), "+12.5% Coins");

        string memory image = vm.parseJsonString(json, ".image");
        bytes memory svg = TestUtils.base64Decode(TestUtils.stripPrefix(image, "data:image/svg+xml;base64,"));
        assertTrue(TestUtils.startsWith(svg, bytes("<svg")));
        assertTrue(TestUtils.contains(svg, bytes(unicode"🦊")));
        assertTrue(TestUtils.contains(svg, bytes("#9ca3af"))); // common colour
        assertTrue(TestUtils.contains(svg, bytes("+12.5% Coins")));
    }

    function test_TokenURILegendary() public {
        vm.prank(alice);
        c.buy{value: 0.02 ether}(REX, 1);
        string memory json =
            string(TestUtils.base64Decode(TestUtils.stripPrefix(c.tokenURI(1), "data:application/json;base64,")));
        assertEq(vm.parseJsonString(json, ".attributes[0].value"), "Legendary");
        assertEq(vm.parseJsonString(json, ".attributes[5].value"), "+1 Extra Life");
    }

    function test_TokenURINonexistentReverts() public {
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 42));
        c.tokenURI(42);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, 42));
        c.typeOf(42);
    }

    // ------------------------------------------------------------ royalties / interfaces

    function test_Royalty() public view {
        (address recv, uint256 amt) = c.royaltyInfo(1, 1 ether);
        assertEq(recv, treasury);
        assertEq(amt, 0.05 ether);
        assertTrue(c.supportsInterface(type(IERC2981).interfaceId));
        assertTrue(c.supportsInterface(type(IERC721).interfaceId));
        assertTrue(c.supportsInterface(type(IAccessControl).interfaceId));
    }

    // ------------------------------------------------------------ pause

    function test_PauseBlocksBuyClaimGift() public {
        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);
        (bytes32[] memory aliceProof,) = _setupDrop();

        vm.prank(admin);
        c.pause();

        vm.startPrank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        c.buy{value: 0.0005 ether}(NOVA, 1);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        c.claimAirdrop(NOVA, aliceProof);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        c.gift(bob, 1);
        vm.stopPrank();

        vm.prank(admin);
        c.unpause();
        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);
    }

    function test_PauseOnlyPauser() public {
        bytes32 role = c.PAUSER_ROLE();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        c.pause();
    }

    // ------------------------------------------------------------ withdraw

    function test_Withdraw() public {
        vm.prank(alice);
        c.buy{value: 0.04 ether}(REX, 2);
        address payable to = payable(makeAddr("vault"));
        vm.expectEmit(true, false, false, true, address(c));
        emit ArcadiaCharacters.Withdrawn(to, 0.04 ether);
        vm.prank(admin);
        c.withdraw(to);
        assertEq(to.balance, 0.04 ether);
        assertEq(address(c).balance, 0);
    }

    function test_WithdrawReverts() public {
        vm.prank(admin);
        vm.expectRevert(ArcadiaCharacters.NothingToWithdraw.selector);
        c.withdraw(payable(admin));

        vm.prank(alice);
        c.buy{value: 0.0005 ether}(NOVA, 1);

        bytes32 role = c.TREASURER_ROLE();
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        c.withdraw(payable(alice));

        RejectingReceiver r = new RejectingReceiver();
        vm.prank(admin);
        vm.expectRevert(ArcadiaCharacters.TransferFailed.selector);
        c.withdraw(payable(address(r)));

        vm.prank(admin);
        vm.expectRevert(ArcadiaCharacters.ZeroAddress.selector);
        c.withdraw(payable(address(0)));
    }

    // ------------------------------------------------------------ access control

    function test_TypeAdminOnly() public {
        bytes32 role = c.TYPE_ADMIN_ROLE();
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        c.addType("X", "x", ArcadiaCharacters.Rarity.Common, ArcadiaCharacters.PerkType.None, 0, 0, 1, true);
        vm.expectRevert(abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, role));
        c.setTypeActive(NOVA, false);
        vm.expectRevert(
            abi.encodeWithSelector(IAccessControl.AccessControlUnauthorizedAccount.selector, alice, c.AIRDROPPER_ROLE())
        );
        c.setAirdropRoot(NOVA, bytes32(uint256(1)));
        vm.expectRevert(
            abi.encodeWithSelector(
                IAccessControl.AccessControlUnauthorizedAccount.selector, alice, c.DEFAULT_ADMIN_ROLE()
            )
        );
        c.setDefaultRoyalty(alice, 1000);
        vm.stopPrank();
    }

    function test_ConstructorZeroAddress() public {
        vm.expectRevert(ArcadiaCharacters.ZeroAddress.selector);
        new ArcadiaCharacters(address(0), treasury);
        vm.expectRevert(ArcadiaCharacters.ZeroAddress.selector);
        new ArcadiaCharacters(admin, address(0));
    }
}
