// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721Enumerable} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721Enumerable.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {Base64} from "@openzeppelin/contracts/utils/Base64.sol";
import {Strings} from "@openzeppelin/contracts/utils/Strings.sol";

/// @title ArcadiaCharacters
/// @notice Playable character NFTs for the ARCADIA game suite (Arbitrum One).
/// @dev Each token belongs to an admin-defined character type that carries an on-chain perk. Metadata and
///      artwork (SVG card) are generated fully on-chain. Kids-zone gating is enforced by the app, not here.
///
///      Perk value semantics (consumed by the game shell):
///        - CoinBoost / XpBoost: basis points (1000 = +10%). Shell value = perkValue / 10000.
///        - ExtraLife: number of extra lives.
///        - Shield: number of shield charges at run start.
///        - Magnet: magnet level.
///        - None: ignored.
contract ArcadiaCharacters is ERC721Enumerable, ERC2981, AccessControl, Pausable, ReentrancyGuard {
    using Strings for uint256;

    // ------------------------------------------------------------------ roles
    bytes32 public constant TYPE_ADMIN_ROLE = keccak256("TYPE_ADMIN_ROLE");
    bytes32 public constant AIRDROPPER_ROLE = keccak256("AIRDROPPER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");
    bytes32 public constant TREASURER_ROLE = keccak256("TREASURER_ROLE");

    // ------------------------------------------------------------------ types
    enum Rarity {
        Common,
        Rare,
        Epic,
        Legendary
    }

    enum PerkType {
        None,
        CoinBoost,
        XpBoost,
        ExtraLife,
        Shield,
        Magnet
    }

    struct CharacterType {
        string name;
        string emoji;
        Rarity rarity;
        PerkType perkType;
        uint32 perkValue;
        uint128 priceWei;
        uint32 maxSupply;
        uint32 minted;
        bool active;
    }

    // ------------------------------------------------------------------ constants
    uint96 public constant ROYALTY_BPS = 500; // 5%
    uint256 public constant MAX_PER_TX = 20;
    uint256 public constant MAX_AIRDROP_BATCH = 200;
    uint256 public constant MAX_TEXT_BYTES = 64;

    // ------------------------------------------------------------------ storage
    uint16 private _typeCount;
    uint256 private _nextTokenId = 1;

    mapping(uint16 typeId => CharacterType) private _types;
    mapping(uint256 tokenId => uint16 typeId) private _tokenType;

    /// @notice Merkle root of the current airdrop for a given type (drop id == type id).
    mapping(uint16 typeId => bytes32 root) public airdropRoot;
    /// @notice Incremented every time the root for a type is set, so a new drop resets claims.
    mapping(uint16 typeId => uint256 round) public airdropRound;
    mapping(uint16 typeId => mapping(uint256 round => mapping(address account => bool))) private _claimed;

    // ------------------------------------------------------------------ events
    event TypeAdded(uint16 indexed typeId, string name, Rarity rarity, uint128 priceWei, uint32 maxSupply);
    event TypeUpdated(uint16 indexed typeId);
    event TypeActiveSet(uint16 indexed typeId, bool active);
    event CharacterMinted(address indexed to, uint256 indexed tokenId, uint16 indexed typeId);
    event CharactersBought(address indexed buyer, uint16 indexed typeId, uint256 qty, uint256 paid);
    event Airdropped(uint16 indexed typeId, uint256 count);
    event AirdropRootSet(uint16 indexed typeId, uint256 indexed round, bytes32 root);
    event AirdropClaimed(address indexed account, uint16 indexed typeId, uint256 indexed round, uint256 tokenId);
    event Gifted(address indexed from, address indexed to, uint256 indexed tokenId);
    event Withdrawn(address indexed to, uint256 amount);
    event DefaultRoyaltySet(address indexed receiver, uint96 bps);

    // ------------------------------------------------------------------ errors
    error ZeroAddress();
    error InvalidType(uint16 typeId);
    error TypeInactive(uint16 typeId);
    error InvalidQuantity();
    error WrongPayment(uint256 expected, uint256 sent);
    error ExceedsMaxSupply(uint16 typeId, uint256 requested, uint256 remaining);
    error MaxSupplyBelowMinted();
    error InvalidText();
    error NoActiveDrop(uint16 typeId);
    error AlreadyClaimed(address account, uint16 typeId);
    error InvalidProof();
    error NothingToWithdraw();
    error TransferFailed();
    error TooManyTypes();

    constructor(address admin, address treasury) ERC721("ARCADIA Characters", "ARCHAR") {
        if (admin == address(0) || treasury == address(0)) revert ZeroAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(TYPE_ADMIN_ROLE, admin);
        _grantRole(AIRDROPPER_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
        _grantRole(TREASURER_ROLE, admin);
        _setDefaultRoyalty(treasury, ROYALTY_BPS);
        emit DefaultRoyaltySet(treasury, ROYALTY_BPS);
    }

    // ================================================================== admin: types

    /// @notice Register a new character type. Type ids start at 1.
    function addType(
        string calldata name_,
        string calldata emoji_,
        Rarity rarity,
        PerkType perkType,
        uint32 perkValue,
        uint128 priceWei,
        uint32 maxSupply,
        bool active
    ) external onlyRole(TYPE_ADMIN_ROLE) returns (uint16 typeId) {
        _validateText(name_);
        _validateText(emoji_);
        if (_typeCount == type(uint16).max) revert TooManyTypes();
        typeId = ++_typeCount;
        _types[typeId] = CharacterType({
            name: name_,
            emoji: emoji_,
            rarity: rarity,
            perkType: perkType,
            perkValue: perkValue,
            priceWei: priceWei,
            maxSupply: maxSupply,
            minted: 0,
            active: active
        });
        emit TypeAdded(typeId, name_, rarity, priceWei, maxSupply);
    }

    /// @notice Update an existing type. `minted` is preserved; maxSupply cannot drop below minted.
    function updateType(
        uint16 typeId,
        string calldata name_,
        string calldata emoji_,
        Rarity rarity,
        PerkType perkType,
        uint32 perkValue,
        uint128 priceWei,
        uint32 maxSupply,
        bool active
    ) external onlyRole(TYPE_ADMIN_ROLE) {
        CharacterType storage t = _existingType(typeId);
        _validateText(name_);
        _validateText(emoji_);
        if (maxSupply < t.minted) revert MaxSupplyBelowMinted();
        t.name = name_;
        t.emoji = emoji_;
        t.rarity = rarity;
        t.perkType = perkType;
        t.perkValue = perkValue;
        t.priceWei = priceWei;
        t.maxSupply = maxSupply;
        t.active = active;
        emit TypeUpdated(typeId);
    }

    function setTypeActive(uint16 typeId, bool active) external onlyRole(TYPE_ADMIN_ROLE) {
        _existingType(typeId).active = active;
        emit TypeActiveSet(typeId, active);
    }

    // ================================================================== admin: misc

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }

    function setDefaultRoyalty(address receiver, uint96 bps) external onlyRole(DEFAULT_ADMIN_ROLE) {
        _setDefaultRoyalty(receiver, bps);
        emit DefaultRoyaltySet(receiver, bps);
    }

    /// @notice Send the full ETH balance to `to` (treasury).
    function withdraw(address payable to) external onlyRole(TREASURER_ROLE) nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = address(this).balance;
        if (amount == 0) revert NothingToWithdraw();
        emit Withdrawn(to, amount);
        (bool ok,) = to.call{value: amount}("");
        if (!ok) revert TransferFailed();
    }

    // ================================================================== minting

    /// @notice Buy `qty` characters of `typeId`. `msg.value` must equal `priceWei * qty` exactly.
    function buy(uint16 typeId, uint256 qty) external payable whenNotPaused nonReentrant {
        CharacterType storage t = _existingType(typeId);
        if (!t.active) revert TypeInactive(typeId);
        if (qty == 0 || qty > MAX_PER_TX) revert InvalidQuantity();
        uint256 expected = uint256(t.priceWei) * qty;
        if (msg.value != expected) revert WrongPayment(expected, msg.value);
        _reserve(t, typeId, qty);
        emit CharactersBought(msg.sender, typeId, qty, msg.value);
        for (uint256 i; i < qty; ++i) {
            _mintCharacter(msg.sender, typeId);
        }
    }

    /// @notice Push-airdrop one character of `typeId` to each address. Works for inactive types too.
    function airdrop(address[] calldata to, uint16 typeId) external onlyRole(AIRDROPPER_ROLE) nonReentrant {
        CharacterType storage t = _existingType(typeId);
        uint256 n = to.length;
        if (n == 0 || n > MAX_AIRDROP_BATCH) revert InvalidQuantity();
        _reserve(t, typeId, n);
        emit Airdropped(typeId, n);
        for (uint256 i; i < n; ++i) {
            if (to[i] == address(0)) revert ZeroAddress();
            _mintCharacter(to[i], typeId);
        }
    }

    /// @notice Set (or replace) the Merkle root for the airdrop of `typeId`. Starts a new round, so every
    ///         address in the new tree may claim once. Set root to 0 to close the drop.
    /// @dev Leaves follow OpenZeppelin StandardMerkleTree: keccak256(bytes.concat(keccak256(abi.encode(account, typeId)))).
    function setAirdropRoot(uint16 typeId, bytes32 root) external onlyRole(AIRDROPPER_ROLE) {
        _existingType(typeId);
        uint256 round = ++airdropRound[typeId];
        airdropRoot[typeId] = root;
        emit AirdropRootSet(typeId, round, root);
    }

    /// @notice Claim one character from the current Merkle drop of `typeId`.
    function claimAirdrop(uint16 typeId, bytes32[] calldata proof) external whenNotPaused nonReentrant {
        CharacterType storage t = _existingType(typeId);
        bytes32 root = airdropRoot[typeId];
        if (root == bytes32(0)) revert NoActiveDrop(typeId);
        uint256 round = airdropRound[typeId];
        if (_claimed[typeId][round][msg.sender]) revert AlreadyClaimed(msg.sender, typeId);
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(msg.sender, typeId))));
        if (!MerkleProof.verifyCalldata(proof, root, leaf)) revert InvalidProof();

        _claimed[typeId][round][msg.sender] = true;
        _reserve(t, typeId, 1);
        uint256 tokenId = _mintCharacter(msg.sender, typeId);
        emit AirdropClaimed(msg.sender, typeId, round, tokenId);
    }

    /// @notice Convenience wrapper: safe-transfer one of your characters to `to`.
    function gift(address to, uint256 tokenId) external whenNotPaused {
        if (to == address(0)) revert ZeroAddress();
        safeTransferFrom(msg.sender, to, tokenId);
        emit Gifted(msg.sender, to, tokenId);
    }

    // ================================================================== views

    function typeCount() external view returns (uint16) {
        return _typeCount;
    }

    function getType(uint16 typeId) external view returns (CharacterType memory) {
        if (typeId == 0 || typeId > _typeCount) revert InvalidType(typeId);
        return _types[typeId];
    }

    function typeOf(uint256 tokenId) external view returns (uint16) {
        _requireOwned(tokenId);
        return _tokenType[tokenId];
    }

    function tokensOfOwner(address owner) external view returns (uint256[] memory ids) {
        uint256 n = balanceOf(owner);
        ids = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            ids[i] = tokenOfOwnerByIndex(owner, i);
        }
    }

    function hasClaimed(uint16 typeId, address account) external view returns (bool) {
        return _claimed[typeId][airdropRound[typeId]][account];
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        uint16 typeId = _tokenType[tokenId];
        CharacterType storage t = _types[typeId];
        string memory perk = _perkText(t.perkType, t.perkValue);
        string memory image = Base64.encode(bytes(_svg(t, perk, tokenId)));

        bytes memory json = abi.encodePacked(
            '{"name":"',
            t.name,
            " #",
            tokenId.toString(),
            '","description":"ARCADIA playable character. Perk: ',
            perk,
            '","image":"data:image/svg+xml;base64,',
            image,
            '",',
            _attributes(t, typeId, perk),
            "}"
        );
        return string.concat("data:application/json;base64,", Base64.encode(json));
    }

    function supportsInterface(bytes4 interfaceId)
        public
        view
        override(ERC721Enumerable, ERC2981, AccessControl)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }

    // ================================================================== internals

    function _existingType(uint16 typeId) private view returns (CharacterType storage) {
        if (typeId == 0 || typeId > _typeCount) revert InvalidType(typeId);
        return _types[typeId];
    }

    function _reserve(CharacterType storage t, uint16 typeId, uint256 qty) private {
        uint256 remaining = uint256(t.maxSupply) - t.minted;
        if (qty > remaining) revert ExceedsMaxSupply(typeId, qty, remaining);
        // casting to 'uint32' is safe because qty <= remaining <= maxSupply (uint32)
        // forge-lint: disable-next-line(unsafe-typecast)
        t.minted += uint32(qty);
    }

    function _mintCharacter(address to, uint16 typeId) private returns (uint256 tokenId) {
        tokenId = _nextTokenId++;
        _tokenType[tokenId] = typeId;
        emit CharacterMinted(to, tokenId, typeId);
        _safeMint(to, tokenId);
    }

    /// @dev Rejects characters that would break the JSON/SVG output (no escaping is done on-chain).
    function _validateText(string calldata s) private pure {
        bytes calldata b = bytes(s);
        if (b.length == 0 || b.length > MAX_TEXT_BYTES) revert InvalidText();
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            if (c == '"' || c == "\\" || c == "<" || c == ">" || c == "&" || uint8(c) < 0x20) revert InvalidText();
        }
    }

    function _rarityName(Rarity r) private pure returns (string memory) {
        if (r == Rarity.Common) return "Common";
        if (r == Rarity.Rare) return "Rare";
        if (r == Rarity.Epic) return "Epic";
        return "Legendary";
    }

    function _rarityColor(Rarity r) private pure returns (string memory) {
        if (r == Rarity.Common) return "#9ca3af";
        if (r == Rarity.Rare) return "#3b82f6";
        if (r == Rarity.Epic) return "#a855f7";
        return "#f59e0b";
    }

    function _perkName(PerkType p) private pure returns (string memory) {
        if (p == PerkType.CoinBoost) return "CoinBoost";
        if (p == PerkType.XpBoost) return "XpBoost";
        if (p == PerkType.ExtraLife) return "ExtraLife";
        if (p == PerkType.Shield) return "Shield";
        if (p == PerkType.Magnet) return "Magnet";
        return "None";
    }

    function _perkText(PerkType p, uint32 v) private pure returns (string memory) {
        string memory s = uint256(v).toString();
        if (p == PerkType.CoinBoost) return string.concat("+", _bpsToPercent(v), "% Coins");
        if (p == PerkType.XpBoost) return string.concat("+", _bpsToPercent(v), "% XP");
        if (p == PerkType.ExtraLife) return string.concat("+", s, " Extra Life");
        if (p == PerkType.Shield) return string.concat("Start Shield x", s);
        if (p == PerkType.Magnet) return string.concat("Coin Magnet Lv", s);
        return "No perk";
    }

    /// @dev 1250 bps -> "12.5", 1000 -> "10", 125 -> "1.25".
    function _bpsToPercent(uint32 bps) private pure returns (string memory) {
        uint256 whole = bps / 100;
        uint256 frac = bps % 100;
        if (frac == 0) return whole.toString();
        if (frac % 10 == 0) return string.concat(whole.toString(), ".", (frac / 10).toString());
        return string.concat(whole.toString(), ".", frac < 10 ? "0" : "", frac.toString());
    }

    function _svg(CharacterType storage t, string memory perk, uint256 tokenId) private view returns (string memory) {
        string memory color = _rarityColor(t.rarity);
        string memory head = string.concat(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 560" width="400" height="560">',
            '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/>',
            '<stop offset="1" stop-color="#0f172a"/></linearGradient></defs>',
            '<rect width="400" height="560" rx="28" fill="url(#g)"/>',
            '<rect x="10" y="10" width="380" height="540" rx="22" fill="none" stroke="',
            color,
            '" stroke-width="6"/>'
        );
        string memory body = string.concat(
            '<circle cx="200" cy="210" r="120" fill="',
            color,
            '" fill-opacity="0.18"/>',
            '<text x="200" y="260" font-size="140" text-anchor="middle" dominant-baseline="middle">',
            t.emoji,
            "</text>",
            '<text x="200" y="400" font-family="Arial,sans-serif" font-size="40" font-weight="bold" fill="#fff" text-anchor="middle">',
            t.name,
            "</text>"
        );
        string memory foot = string.concat(
            '<text x="200" y="444" font-family="Arial,sans-serif" font-size="24" fill="',
            color,
            '" text-anchor="middle">',
            _rarityName(t.rarity),
            "</text>",
            '<text x="200" y="490" font-family="Arial,sans-serif" font-size="22" fill="#e5e7eb" text-anchor="middle">',
            perk,
            "</text>",
            '<text x="200" y="530" font-family="Arial,sans-serif" font-size="16" fill="#94a3b8" text-anchor="middle">ARCADIA #',
            tokenId.toString(),
            "</text></svg>"
        );
        return string.concat(head, body, foot);
    }

    function _attributes(CharacterType storage t, uint16 typeId, string memory perk)
        private
        view
        returns (string memory)
    {
        return string.concat(
            '"attributes":[{"trait_type":"Rarity","value":"',
            _rarityName(t.rarity),
            '"},{"trait_type":"Type ID","display_type":"number","value":',
            uint256(typeId).toString(),
            '},{"trait_type":"Emoji","value":"',
            t.emoji,
            '"},{"trait_type":"Perk","value":"',
            _perkName(t.perkType),
            '"},{"trait_type":"Perk Value","display_type":"number","value":',
            uint256(t.perkValue).toString(),
            '},{"trait_type":"Perk Text","value":"',
            perk,
            '"}]'
        );
    }
}
