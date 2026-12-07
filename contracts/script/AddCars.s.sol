// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ArcadiaCharacters} from "../src/ArcadiaCharacters.sol";

/// @notice Registers the ARB Escape cars as mintable NFT types on the already-deployed ArcadiaCharacters.
///         Cars are paid for in ARB inside the game (ERC-20 transfer to the garage treasury), so the NFT mint
///         itself is free (gas only). Run once with an account holding TYPE_ADMIN_ROLE:
///   CHARACTERS=0x... forge script script/AddCars.s.sol --rpc-url arbitrum_sepolia --broadcast
///         Then copy the printed "carTypes" JSON into config.json and rebuild.
contract AddCars is Script {
    function run() external {
        ArcadiaCharacters c = ArcadiaCharacters(vm.envAddress("CHARACTERS"));
        vm.startBroadcast(vm.envUint("PRIVATE_KEY"));
        ArcadiaCharacters.PerkType none = ArcadiaCharacters.PerkType.None;
        uint16 pulse = c.addType("Pulse GT", unicode"🏎️", ArcadiaCharacters.Rarity.Common, none, 0, 0, 100_000, true);
        uint16 bolt = c.addType("Bolt R", unicode"🏎️", ArcadiaCharacters.Rarity.Common, none, 0, 0, 50_000, true);
        uint16 rollup = c.addType("Rollup X", unicode"🏎️", ArcadiaCharacters.Rarity.Rare, none, 0, 0, 20_000, true);
        uint16 seq = c.addType("Sequencer", unicode"🚙", ArcadiaCharacters.Rarity.Rare, none, 0, 0, 20_000, true);
        uint16 nova = c.addType("Nova Arb", unicode"🏎️", ArcadiaCharacters.Rarity.Epic, none, 0, 0, 5_000, true);
        uint16 orbit = c.addType("Orbit Hyper", unicode"🏎️", ArcadiaCharacters.Rarity.Legendary, none, 0, 0, 1_000, true);
        vm.stopBroadcast();
        console2.log("carTypes JSON for config.json:");
        console2.log(
            string.concat(
                '{"pulse":', vm.toString(pulse), ',"bolt":', vm.toString(bolt), ',"rollup":', vm.toString(rollup),
                ',"tank":', vm.toString(seq), ',"nova":', vm.toString(nova), ',"orbit":', vm.toString(orbit), "}"
            )
        );
    }
}
