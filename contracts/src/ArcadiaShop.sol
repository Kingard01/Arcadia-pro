// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC1155} from "@openzeppelin/contracts/token/ERC1155/ERC1155.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title ArcadiaShop
/// @notice Consumable in-game boosts and coin packs for ARCADIA, as ERC-1155 items.
///         Ids 1..4 are boosts (1 = Shield, 2 = Revive, 3 = Double Coins, 4 = Slow-mo); ids >= 100 are coin packs.
/// @dev REGULATORY DESIGN CHOICE: this shop sells only fixed-price, fully disclosed items. The buyer chooses the
///      exact item id and quantity and always receives exactly that. There are deliberately NO randomized
///      purchases, loot boxes, gacha mechanics or paid chance-based rewards anywhere in this contract, so that
///      purchases cannot be characterised as gambling under loot-box regulation (e.g. BE/NL rulings, UK and
///      PEGI/ESRB guidance) and to keep the product appropriate for a mixed-age audience. Any future item must
///      preserve this property. Kids-zone purchase blocking is enforced by the app.
///
///      Items are consumed (burned) either by the holder via {consume} or by the trusted game server via
///      {consumeFor} (GAME_ROLE). Coin packs are consumed by the server when it credits off-chain coins.
contract ArcadiaShop is ERC1155, AccessControl, Pausable, ReentrancyGuard {
    bytes32 public constant SHOP_ADMIN_ROLE = keccak256("SHOP_ADMIN_ROLE");
    bytes32 public constant GAME_ROLE = keccak256("GAME_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant TREASURER_ROLE = keccak256("TREASURER_ROLE");

    uint256 public constant SHIELD = 1;
    uint256 public constant REVIVE = 2;
    uint256 public constant DOUBLE_COINS = 3;
    uint256 public constant SLOWMO = 4;
    uint256 public constant COIN_PACK_START = 100;
    uint256 public constant MAX_PER_TX = 1000;

    struct Item {
        uint128 price; // wei per unit
        uint64 coinAmount; // in-game coins credited per unit (coin packs only; 0 for boosts)
        bool listed; // purchasable
        bool exists; // ever configured (kept in itemIds)
    }

    mapping(uint256 id => Item) private _items;
    uint256[] private _itemIds;

    event ItemSet(uint256 indexed id, uint128 price, uint64 coinAmount, bool listed);
    event Purchased(address indexed buyer, uint256 indexed id, uint256 qty, uint256 paid);
    event Consumed(address indexed user, uint256 indexed id, uint256 qty, address indexed operator);
    event Withdrawn(address indexed to, uint256 amount);
    event BaseURISet(string uri);

    error ZeroAddress();
    error InvalidItemId(uint256 id);
    error NotListed(uint256 id);
    error InvalidQuantity();
    error WrongPayment(uint256 expected, uint256 sent);
    error NothingToWithdraw();
    error TransferFailed();

    constructor(address admin, string memory uri_) ERC1155(uri_) {
        if (admin == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(SHOP_ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(TREASURER_ROLE, admin);
    }

    // ================================================================== admin

    /// @notice Configure (or update) an item's fixed price. Valid ids: 1..4 (boosts) and >= 100 (coin packs).
    function setItem(uint256 id, uint128 price_, uint64 coinAmount, bool listed) external onlyRole(SHOP_ADMIN_ROLE) {
        if (id == 0 || (id > SLOWMO && id < COIN_PACK_START)) revert InvalidItemId(id);
        Item storage it = _items[id];
        if (!it.exists) {
            it.exists = true;
            _itemIds.push(id);
        }
        it.price = price_;
        it.coinAmount = id >= COIN_PACK_START ? coinAmount : 0;
        it.listed = listed;
        emit ItemSet(id, price_, it.coinAmount, listed);
    }

    function setURI(string calldata newUri) external onlyRole(SHOP_ADMIN_ROLE) {
        _setURI(newUri);
        emit BaseURISet(newUri);
    }

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function withdraw(address payable to) external onlyRole(TREASURER_ROLE) nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = address(this).balance;
        if (amount == 0) revert NothingToWithdraw();
        emit Withdrawn(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ================================================================== user

    /// @notice Buy `qty` units of item `id` at its fixed price. `msg.value` must equal price * qty exactly.
    function buy(uint256 id, uint256 qty) external payable whenNotPaused nonReentrant {
        Item storage it = _items[id];
        if (!it.listed) revert NotListed(id);
        if (qty == 0 || qty > MAX_PER_TX) revert InvalidQuantity();
        uint256 expected = uint256(it.price) * qty;
        if (msg.value != expected) revert WrongPayment(expected, msg.value);
        emit Purchased(msg.sender, id, qty, msg.value);
        _mint(msg.sender, id, qty, "");
    }

    /// @notice Burn your own items (game client path).
    function consume(uint256 id, uint256 qty) external whenNotPaused {
        if (qty == 0) revert InvalidQuantity();
        _burn(msg.sender, id, qty);
        emit Consumed(msg.sender, id, qty, msg.sender);
    }

    /// @notice Burn items on behalf of `user` (trusted game server path).
    function consumeFor(address user, uint256 id, uint256 qty) external onlyRole(GAME_ROLE) whenNotPaused {
        if (qty == 0) revert InvalidQuantity();
        _burn(user, id, qty);
        emit Consumed(user, id, qty, msg.sender);
    }

    // ================================================================== views

    function price(uint256 id) external view returns (uint256) {
        return _items[id].price;
    }

    function getItem(uint256 id) external view returns (Item memory) {
        return _items[id];
    }

    function itemIds() external view returns (uint256[] memory) {
        return _itemIds;
    }

    /// @notice Balances of every configured item for `user`, aligned with the returned `ids`.
    function balancesOf(address user) external view returns (uint256[] memory ids, uint256[] memory balances) {
        ids = _itemIds;
        balances = new uint256[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            balances[i] = balanceOf(user, ids[i]);
        }
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC1155, AccessControl) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
