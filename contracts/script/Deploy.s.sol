// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {ShowupFeeVault} from "../src/ShowupFeeVault.sol";
import {Showup} from "../src/Showup.sol";

/**
 * Deploys Showup on Elysium mainnet: the fee vault and the Showup contract. The fee on no-shows' deposits is
 * FEE_BPS (1%).
 *
 *   forge script script/Deploy.s.sol --rpc-url <elysium rpc> --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (ShowupFeeVault vault, Showup showup) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) {
            revert("Not Elysium mainnet (chain 99901)");
        }
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new ShowupFeeVault(owner, treasury);
        showup = new Showup(owner, payable(address(vault)), uint16(vm.envOr("FEE_BPS", uint256(100))));
        vm.stopBroadcast();
        console2.log("ShowupFeeVault:", address(vault));
        console2.log("Showup:        ", address(showup));
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
