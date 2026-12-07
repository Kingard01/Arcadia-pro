// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ArcadiaCharacters} from "../src/ArcadiaCharacters.sol";
import {ArcadiaShop} from "../src/ArcadiaShop.sol";
import {ArcadiaToken} from "../src/ArcadiaToken.sol";
import {ArcadiaRewards} from "../src/ArcadiaRewards.sol";
import {ArcadiaWager} from "../src/ArcadiaWager.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice Deploys and wires the full ARCADIA onchain layer.
/// Env:
///   PRIVATE_KEY   (required) deployer key
///   ADMIN         (optional) final admin, e.g. a Safe. Defaults to deployer. If different, all roles are handed
///                 over and the deployer renounces them.
///   TREASURY      (optional) royalty receiver. Defaults to ADMIN.
///   GAME_SIGNER   (optional) EIP-712 reward signer. Defaults to deployer.
///   GAME_SERVER   (optional) address allowed to consumeFor on the shop. Defaults to deployer.
///   SHOP_URI      (optional) ERC-1155 metadata URI with {id}.
///   DAILY_CAP     (optional) whole ARC per player per day. Defaults to 1000.
///   ARB_TOKEN     (optional) wager token. Defaults to Arbitrum One ARB on 42161; on Sepolia/anvil a MockERC20
///                 "ARB" is deployed when unset.
///   WAGER_FEE_BPS (optional) wager protocol fee in bps (max 500). Defaults to 250.
contract Deploy is Script {
    struct Deployment {
        ArcadiaCharacters characters;
        ArcadiaShop shop;
        ArcadiaToken token;
        ArcadiaRewards rewards;
        ArcadiaWager wager;
        IERC20 arbToken;
    }

    struct Config {
        address admin;
        address treasury;
        address signer;
        address gameServer;
        string shopUri;
        uint256 dailyCap;
        address arbToken; // 0 = chain default (ARB on Arbitrum One, fresh MockERC20 elsewhere)
        uint16 wagerFeeBps;
    }

    address public constant ARB_ARBITRUM_ONE = 0x912CE59144191C1204E64559FE8253a0e49E6548;

    function run() external returns (Deployment memory) {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        Config memory cfg;
        cfg.admin = vm.envOr("ADMIN", deployer);
        cfg.treasury = vm.envOr("TREASURY", cfg.admin);
        cfg.signer = vm.envOr("GAME_SIGNER", deployer);
        cfg.gameServer = vm.envOr("GAME_SERVER", deployer);
        cfg.shopUri = vm.envOr("SHOP_URI", string("https://arcadia.example/api/shop/{id}.json"));
        cfg.dailyCap = vm.envOr("DAILY_CAP", uint256(1000));
        cfg.arbToken = vm.envOr("ARB_TOKEN", address(0));
        cfg.wagerFeeBps = uint16(vm.envOr("WAGER_FEE_BPS", uint256(250)));
        return deployWith(pk, cfg);
    }

    function deployWith(uint256 pk, Config memory cfg) public returns (Deployment memory d) {
        address deployer = vm.addr(pk);
        address admin = cfg.admin;
        address treasury = cfg.treasury;
        address signer = cfg.signer;
        address gameServer = cfg.gameServer;
        string memory shopUri = cfg.shopUri;
        uint256 dailyCap = cfg.dailyCap;

        require(block.chainid == 421614 || block.chainid == 42161 || block.chainid == 31337, "unsupported chain");

        vm.startBroadcast(pk);

        d.characters = new ArcadiaCharacters(deployer, treasury);
        d.shop = new ArcadiaShop(deployer, shopUri);
        d.token = new ArcadiaToken(deployer);
        d.rewards = new ArcadiaRewards(deployer, d.token, signer, dailyCap);

        if (cfg.arbToken != address(0)) {
            d.arbToken = IERC20(cfg.arbToken);
        } else if (block.chainid == 42161) {
            d.arbToken = IERC20(ARB_ARBITRUM_ONE);
        } else {
            d.arbToken = IERC20(address(new MockERC20("Mock Arbitrum", "ARB", 18)));
        }
        // limits: stake 1..1,000 ARB, bet 0.1..500 ARB per bettor per match
        d.wager = new ArcadiaWager(
            deployer, d.arbToken, treasury, signer, gameServer, cfg.wagerFeeBps, 1e18, 1000e18, 1e17, 500e18
        );

        // wiring
        d.token.grantRole(d.token.MINTER_ROLE(), address(d.rewards));
        d.shop.grantRole(d.shop.GAME_ROLE(), gameServer);

        _seedCharacters(d.characters);
        _seedShop(d.shop);

        if (admin != deployer) _handover(d, deployer, admin);

        vm.stopBroadcast();

        console2.log("chainId           ", block.chainid);
        console2.log("ArcadiaCharacters ", address(d.characters));
        console2.log("ArcadiaShop       ", address(d.shop));
        console2.log("ArcadiaToken      ", address(d.token));
        console2.log("ArcadiaRewards    ", address(d.rewards));
        console2.log("ArcadiaWager      ", address(d.wager));
        console2.log("wagerToken (ARB)  ", address(d.arbToken));
        console2.log("admin             ", admin);
        console2.log("treasury          ", treasury);
        console2.log("gameSigner        ", signer);
        console2.log("gameServer        ", gameServer);
    }

    function _seedCharacters(ArcadiaCharacters c) internal {
        ArcadiaCharacters.Rarity C = ArcadiaCharacters.Rarity.Common;
        ArcadiaCharacters.Rarity R = ArcadiaCharacters.Rarity.Rare;
        ArcadiaCharacters.Rarity E = ArcadiaCharacters.Rarity.Epic;
        ArcadiaCharacters.Rarity L = ArcadiaCharacters.Rarity.Legendary;

        // name, emoji, rarity, perk, perkValue, price, maxSupply, active
        c.addType("Nova", unicode"🦊", C, ArcadiaCharacters.PerkType.CoinBoost, 500, 0.0005 ether, 10_000, true);
        c.addType("Pixel", unicode"👾", C, ArcadiaCharacters.PerkType.XpBoost, 500, 0.0005 ether, 10_000, true);
        c.addType("Bolt", unicode"⚡", R, ArcadiaCharacters.PerkType.Magnet, 1, 0.002 ether, 5_000, true);
        c.addType("Kai", unicode"🐙", R, ArcadiaCharacters.PerkType.Shield, 1, 0.002 ether, 5_000, true);
        c.addType("Luna", unicode"🌙", E, ArcadiaCharacters.PerkType.XpBoost, 2000, 0.006 ether, 2_000, true);
        c.addType("Zara", unicode"🐯", E, ArcadiaCharacters.PerkType.CoinBoost, 1500, 0.006 ether, 2_000, true);
        c.addType("Rex", unicode"🦖", L, ArcadiaCharacters.PerkType.ExtraLife, 1, 0.015 ether, 500, true);
        c.addType("Aurora", unicode"🦄", L, ArcadiaCharacters.PerkType.CoinBoost, 2500, 0.015 ether, 500, true);
    }

    function _seedShop(ArcadiaShop s) internal {
        s.setItem(1, 0.0002 ether, 0, true); // Shield
        s.setItem(2, 0.0004 ether, 0, true); // Revive
        s.setItem(3, 0.0003 ether, 0, true); // Double Coins
        s.setItem(4, 0.0002 ether, 0, true); // Slow-mo
        s.setItem(100, 0.0005 ether, 1_000, true); // 1,000 coins
        s.setItem(101, 0.0025 ether, 6_000, true); // 6,000 coins
        s.setItem(102, 0.005 ether, 15_000, true); // 15,000 coins
    }

    function _handover(Deployment memory d, address deployer, address admin) internal {
        bytes32[4] memory charRoles = [
            d.characters.TYPE_ADMIN_ROLE(),
            d.characters.AIRDROPPER_ROLE(),
            d.characters.PAUSER_ROLE(),
            d.characters.TREASURER_ROLE()
        ];
        for (uint256 i; i < 4; ++i) {
            d.characters.grantRole(charRoles[i], admin);
            d.characters.renounceRole(charRoles[i], deployer);
        }
        bytes32[3] memory shopRoles = [d.shop.SHOP_ADMIN_ROLE(), d.shop.PAUSER_ROLE(), d.shop.TREASURER_ROLE()];
        for (uint256 i; i < 3; ++i) {
            d.shop.grantRole(shopRoles[i], admin);
            d.shop.renounceRole(shopRoles[i], deployer);
        }
        d.rewards.grantRole(d.rewards.PAUSER_ROLE(), admin);
        d.rewards.renounceRole(d.rewards.PAUSER_ROLE(), deployer);
        d.wager.grantRole(d.wager.PAUSER_ROLE(), admin);
        d.wager.renounceRole(d.wager.PAUSER_ROLE(), deployer);

        bytes32 da = bytes32(0);
        d.characters.grantRole(da, admin);
        d.shop.grantRole(da, admin);
        d.token.grantRole(da, admin);
        d.rewards.grantRole(da, admin);
        d.wager.grantRole(da, admin);
        d.characters.renounceRole(da, deployer);
        d.shop.renounceRole(da, deployer);
        d.token.renounceRole(da, deployer);
        d.rewards.renounceRole(da, deployer);
        d.wager.renounceRole(da, deployer);
    }
}
