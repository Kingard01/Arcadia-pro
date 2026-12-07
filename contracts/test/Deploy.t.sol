// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {ArcadiaCharacters} from "../src/ArcadiaCharacters.sol";

contract DeployTest is Test {
    uint256 internal constant PK = 0xD3910;

    function test_DeployScriptSeedsAndWires() public {
        vm.setEnv("PRIVATE_KEY", vm.toString(bytes32(PK)));
        address deployer = vm.addr(PK);
        vm.deal(deployer, 1 ether);

        Deploy.Deployment memory d = new Deploy().run();

        assertEq(d.characters.typeCount(), 8);
        ArcadiaCharacters.CharacterType memory nova = d.characters.getType(1);
        assertEq(nova.name, "Nova");
        assertEq(nova.emoji, unicode"🦊");
        assertEq(nova.priceWei, 0.0005 ether);
        assertEq(uint8(d.characters.getType(7).rarity), uint8(ArcadiaCharacters.Rarity.Legendary));

        assertEq(d.shop.price(1), 0.0002 ether);
        assertEq(d.shop.itemIds().length, 7);

        assertTrue(d.token.hasRole(d.token.MINTER_ROLE(), address(d.rewards)));
        assertTrue(d.rewards.hasRole(d.rewards.GAME_SIGNER_ROLE(), deployer));
        assertTrue(d.shop.hasRole(d.shop.GAME_ROLE(), deployer));
        assertTrue(d.characters.hasRole(d.characters.DEFAULT_ADMIN_ROLE(), deployer));
        assertEq(d.rewards.dailyCap(), 1000);
        assertEq(d.wager.feeBps(), 250);
        assertTrue(d.wager.hasRole(d.wager.RESOLVER_ROLE(), deployer));

        // every seeded type renders
        for (uint16 i = 1; i <= 8; ++i) {
            ArcadiaCharacters.CharacterType memory t = d.characters.getType(i);
            address buyer = address(uint160(1000 + i));
            vm.deal(buyer, 1 ether);
            vm.prank(buyer);
            d.characters.buy{value: t.priceWei}(i, 1);
        }
        for (uint256 id = 1; id <= 8; ++id) {
            assertGt(bytes(d.characters.tokenURI(id)).length, 100);
        }
    }

    function test_DeployScriptHandover() public {
        address safe = makeAddr("safe");
        address deployer = vm.addr(PK);
        Deploy.Config memory cfg = Deploy.Config({
            admin: safe,
            treasury: safe,
            signer: makeAddr("signer"),
            gameServer: makeAddr("server"),
            shopUri: "ipfs://shop/{id}.json",
            dailyCap: 250,
            arbToken: address(0),
            wagerFeeBps: 100
        });

        Deploy.Deployment memory d = new Deploy().deployWith(PK, cfg);

        assertTrue(d.characters.hasRole(bytes32(0), safe));
        assertFalse(d.characters.hasRole(bytes32(0), deployer));
        assertTrue(d.characters.hasRole(d.characters.TREASURER_ROLE(), safe));
        assertFalse(d.characters.hasRole(d.characters.TYPE_ADMIN_ROLE(), deployer));
        assertTrue(d.shop.hasRole(d.shop.SHOP_ADMIN_ROLE(), safe));
        assertFalse(d.shop.hasRole(bytes32(0), deployer));
        assertTrue(d.token.hasRole(bytes32(0), safe));
        assertFalse(d.token.hasRole(bytes32(0), deployer));
        assertTrue(d.rewards.hasRole(d.rewards.PAUSER_ROLE(), safe));
        (address recv,) = d.characters.royaltyInfo(1, 1 ether);
        assertEq(recv, safe);
        assertTrue(d.rewards.hasRole(d.rewards.GAME_SIGNER_ROLE(), makeAddr("signer")));
        assertTrue(d.shop.hasRole(d.shop.GAME_ROLE(), makeAddr("server")));
        assertEq(d.rewards.dailyCap(), 250);
        assertTrue(d.wager.hasRole(bytes32(0), safe));
        assertFalse(d.wager.hasRole(bytes32(0), deployer));
        assertTrue(d.wager.hasRole(d.wager.PAUSER_ROLE(), safe));
        assertTrue(d.wager.hasRole(d.wager.RESOLVER_ROLE(), makeAddr("server")));
        assertTrue(d.wager.hasRole(d.wager.GAME_SIGNER_ROLE(), makeAddr("signer")));
        assertEq(d.wager.treasury(), safe);
        assertEq(d.wager.feeBps(), 100);
    }

    function test_DeployWagerTokenSelection() public {
        Deploy.Config memory cfg;
        cfg.admin = vm.addr(PK);
        cfg.treasury = cfg.admin;
        cfg.signer = cfg.admin;
        cfg.gameServer = cfg.admin;
        cfg.dailyCap = 1;
        cfg.wagerFeeBps = 250;
        Deploy dep = new Deploy();
        // anvil/Sepolia without ARB_TOKEN: mock deployed
        Deploy.Deployment memory d = dep.deployWith(PK, cfg);
        assertEq(address(d.wager.token()), address(d.arbToken));
        assertGt(address(d.arbToken).code.length, 0);
        // Arbitrum One default
        vm.chainId(42161);
        d = dep.deployWith(PK, cfg);
        assertEq(address(d.wager.token()), dep.ARB_ARBITRUM_ONE());
        // explicit override
        cfg.arbToken = address(0xA12B);
        d = dep.deployWith(PK, cfg);
        assertEq(address(d.wager.token()), address(0xA12B));
    }
}
