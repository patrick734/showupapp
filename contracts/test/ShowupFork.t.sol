// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test, console2} from "forge-std/Test.sol";
import {ShowupFeeVault} from "../src/ShowupFeeVault.sol";
import {Showup} from "../src/Showup.sol";

interface IAsk {
    function setProfile(uint128 price, uint16 answerDays, bool open, string calldata name, string calldata bio)
        external;
    function ask(address to, string calldata text) external payable returns (uint256 id);
}

/// On a fork of Elysium: a host sets up a meetup, five guests put down a deposit, one backs out in time, three show
/// up and one doesn't. The three split the no-show's deposit, one of them spends part of it asking the host a question
/// on the live Ask contract, and the fee vault pays the treasury. Skipped unless ELYSIUM_RPC_URL is set.
///   ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract ShowupFork -vv
contract ShowupForkTest is Test {
    address constant ASK = 0x5FFd007766f77f293785c074Fe479036D7E59f17;

    function setUp() public {
        string memory url = vm.envOr("ELYSIUM_RPC_URL", string(""));
        if (bytes(url).length == 0) vm.skip(true);
        vm.createSelectFork(url);
    }

    function test_showup() public {
        assertEq(block.chainid, 99901);
        address treasury = makeAddr("treasury");
        ShowupFeeVault vault = new ShowupFeeVault(address(this), treasury);
        Showup s = new Showup(address(this), payable(address(vault)), 100);
        address host = makeAddr("host");
        address[] memory g = new address[](5);
        for (uint256 i; i < 5; ++i) {
            g[i] = makeAddr(string.concat("guest", vm.toString(i)));
            vm.deal(g[i], 1 ether);
        }
        uint40 start = uint40(block.timestamp + 3 days);

        vm.prank(host);
        uint256 id = s.create(Showup.NewGathering("Elysium meetup", "Bring a laptop.", 0.5 ether, 50, start, 24, 3));
        for (uint256 i; i < 5; ++i) {
            vm.prank(g[i]);
            s.join{value: 0.5 ether}(id);
        }
        vm.prank(g[4]);
        s.leave(id);

        vm.warp(start - 1 hours);
        address[] memory here = new address[](3);
        (here[0], here[1], here[2]) = (g[0], g[1], g[2]);
        vm.prank(host);
        s.checkIn(id, here, true);

        vm.warp(start + 3 hours + 1);
        for (uint256 i; i < 4; ++i) {
            if (s.due(id, g[i]) > 0) s.claim(id, g[i]);
        }
        uint256 share = (0.5 ether - 0.005 ether) / 3;
        assertEq(g[0].balance, 1 ether + share);
        assertEq(g[3].balance, 0.5 ether, "the no-show lost the deposit");
        assertEq(g[4].balance, 1 ether, "backing out in time costs nothing");
        assertEq(address(s).balance, 0);
        assertEq(address(vault).balance, 0.5 ether - share * 3);
        vault.withdraw();
        assertEq(treasury.balance, 0.5 ether - share * 3);

        // A guest spends their share asking the host a question on the live Ask contract.
        vm.prank(host);
        IAsk(ASK).setProfile(uint128(share), 3, true, "Meetup host", "Ask me about the talk");
        vm.prank(g[0]);
        uint256 q = IAsk(ASK).ask{value: share}(host, "Slides from today?");
        console2.log("Ask question paid for with a Showup share:", q);
    }
}
