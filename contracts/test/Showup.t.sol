// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ShowupFeeVault} from "../src/ShowupFeeVault.sol";
import {Showup} from "../src/Showup.sol";

/// A wallet that is a contract: it can refuse HYPE, or burn all the gas it's given.
contract Wallet {
    uint256 public mode; // 0 accept, 1 refuse, 2 burn gas

    function setMode(uint256 m) external {
        mode = m;
    }

    function exec(address to, uint256 value, bytes calldata data) external payable returns (bytes memory) {
        (bool ok, bytes memory ret) = to.call{value: value}(data);
        require(ok, "call failed");
        return ret;
    }

    receive() external payable {
        if (mode == 1) revert("no");
        if (mode == 2) {
            while (true) {}
        }
    }
}

contract ShowupTest is Test {
    ShowupFeeVault vault;
    Showup s;
    address owner = makeAddr("owner");
    address treasury = makeAddr("treasury");
    address host = makeAddr("host");
    address[] people;
    uint40 start;

    function setUp() public {
        vault = new ShowupFeeVault(owner, treasury);
        s = new Showup(owner, payable(address(vault)), 100);
        for (uint256 i; i < 8; ++i) {
            people.push(makeAddr(string.concat("guest", vm.toString(i))));
            vm.deal(people[i], 100 ether);
        }
        start = uint40(block.timestamp + 7 days);
    }

    function _input(uint128 deposit, uint32 cap) internal view returns (Showup.NewGathering memory) {
        return Showup.NewGathering(
            "Elysium builders meetup", "Lisbon, rooftop at Rua X. Bring a laptop.", deposit, cap, start, 24, 4
        );
    }

    function _make(uint128 deposit, uint32 cap) internal returns (uint256 id) {
        vm.prank(host);
        id = s.create(_input(deposit, cap));
    }

    function _join(uint256 id, uint256 n, uint256 deposit) internal {
        for (uint256 i; i < n; ++i) {
            vm.prank(people[i]);
            s.join{value: deposit}(id);
        }
    }

    function _check(uint256 id, uint256 from, uint256 to, bool on) internal {
        address[] memory w = new address[](to - from);
        for (uint256 i = from; i < to; ++i) {
            w[i - from] = people[i];
        }
        vm.prank(host);
        s.checkIn(id, w, on);
    }

    function _g(uint256 id) internal view returns (Showup.Gathering memory) {
        return s.getEvent(id).gathering;
    }

    function test_createRules() public {
        vm.startPrank(host);
        Showup.NewGathering memory a = _input(1 ether, 10);
        a.deposit = 0;
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 0);
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 1001);
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 10);
        a.startsAt = uint40(block.timestamp);
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a.startsAt = uint40(block.timestamp + 366 days);
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 10);
        a.leaveHours = 169;
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 10);
        a.checkInHours = 0;
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a.checkInHours = 169;
        vm.expectRevert(Showup.BadTerms.selector);
        s.create(a);
        a = _input(1 ether, 10);
        a.name = "";
        vm.expectRevert(Showup.BadText.selector);
        s.create(a);
        a.name = string(new bytes(61));
        vm.expectRevert(Showup.BadText.selector);
        s.create(a);
        a = _input(1 ether, 10);
        a.details = string(new bytes(501));
        vm.expectRevert(Showup.BadText.selector);
        s.create(a);

        uint256 id = s.create(_input(1 ether, 1000));
        // Starting in 2 hours with 24 hours to back out: backing out has already closed.
        a = _input(1 ether, 10);
        a.startsAt = uint40(block.timestamp + 2 hours);
        uint256 id2 = s.create(a);
        vm.stopPrank();

        Showup.Gathering memory g = _g(id);
        assertEq(g.host, host);
        assertEq(g.deposit, 1 ether);
        assertEq(g.capacity, 1000);
        assertEq(g.startsAt, start);
        assertEq(g.leaveBy, start - 24 hours);
        assertEq(g.checkInEnds, start + 4 hours);
        assertEq(g.feeBps, 100);
        assertEq(_g(id2).leaveBy, block.timestamp);
        assertEq(uint8(s.getEvent(id).phase), uint8(Showup.Phase.Open));
        assertEq(s.eventCount(), 2);
        assertEq(s.eventsOf(host).length, 2);
    }

    function test_joinAndLeave() public {
        uint256 id = _make(1 ether, 2);
        vm.deal(host, 1 ether);
        vm.prank(host);
        vm.expectRevert(Showup.NotAllowed.selector);
        s.join{value: 1 ether}(id);
        vm.startPrank(people[0]);
        vm.expectRevert(Showup.BadAmount.selector);
        s.join{value: 0.5 ether}(id);
        s.join{value: 1 ether}(id);
        vm.expectRevert(Showup.NotAllowed.selector);
        s.join{value: 1 ether}(id);
        vm.stopPrank();
        vm.prank(people[1]);
        s.join{value: 1 ether}(id);
        vm.prank(people[2]);
        vm.expectRevert(Showup.Full.selector);
        s.join{value: 1 ether}(id);

        // Backing out frees the seat and returns the deposit; the wallet can come back.
        vm.prank(people[0]);
        s.leave(id);
        assertEq(people[0].balance, 100 ether);
        vm.prank(people[0]);
        vm.expectRevert(Showup.NotAllowed.selector);
        s.leave(id);
        vm.prank(people[2]);
        s.join{value: 1 ether}(id);
        assertEq(_g(id).going, 2);

        vm.warp(start - 24 hours);
        vm.prank(people[1]);
        vm.expectRevert(Showup.WrongTime.selector);
        s.leave(id);
        vm.warp(start);
        vm.prank(people[3]);
        vm.expectRevert(Showup.WrongTime.selector);
        s.join{value: 1 ether}(id);

        Showup.Guest[] memory gs = s.guests(id, 0, 10);
        assertEq(gs.length, 3, "listed once each");
        assertEq(gs[0].wallet, people[0]);
        assertEq(uint8(gs[0].seat), uint8(Showup.Seat.None));
        assertEq(uint8(gs[2].seat), uint8(Showup.Seat.Going));
        assertEq(s.guests(id, 2, 10).length, 1);
        assertEq(s.guests(id, 3, 10).length, 0);
        assertEq(s.getEvent(id).guests, 3);
        assertEq(s.eventsOf(people[0]).length, 1);
        assertEq(address(s).balance, 2 ether);
    }

    function test_checkInWindowAndRules() public {
        uint256 id = _make(1 ether, 10);
        _join(id, 3, 1 ether);
        address[] memory w = new address[](1);
        w[0] = people[0];
        vm.warp(start - 3 hours - 1);
        vm.prank(host);
        vm.expectRevert(Showup.WrongTime.selector);
        s.checkIn(id, w, true);
        vm.warp(start - 3 hours);
        vm.prank(people[0]);
        vm.expectRevert(Showup.NotAllowed.selector);
        s.checkIn(id, w, true);

        // Wallets without a seat, and repeats, are skipped.
        address[] memory mixed = new address[](4);
        mixed[0] = people[0];
        mixed[1] = people[0];
        mixed[2] = people[5];
        mixed[3] = people[1];
        vm.prank(host);
        s.checkIn(id, mixed, true);
        assertEq(_g(id).checkedIn, 2);
        assertEq(uint8(s.seatOf(id, people[0])), uint8(Showup.Seat.CheckedIn));
        assertEq(uint8(s.seatOf(id, people[5])), uint8(Showup.Seat.None));
        _check(id, 1, 2, false); // undo a mistake
        assertEq(_g(id).checkedIn, 1);
        vm.prank(people[0]);
        vm.expectRevert(Showup.NotAllowed.selector); // a checked-in guest can't back out
        s.leave(id);

        vm.warp(start);
        assertEq(uint8(s.getEvent(id).phase), uint8(Showup.Phase.Started));
        vm.warp(start + 4 hours);
        _check(id, 2, 3, true);
        vm.warp(start + 4 hours + 1);
        assertEq(uint8(s.getEvent(id).phase), uint8(Showup.Phase.Ended));
        vm.prank(host);
        vm.expectRevert(Showup.WrongTime.selector);
        s.checkIn(id, w, false);
    }

    function test_showUpsSplitNoShowsDeposits() public {
        uint256 id = _make(1 ether, 10);
        _join(id, 5, 1 ether);
        vm.warp(start);
        _check(id, 0, 3, true);
        // Nothing to claim until check-in closes.
        vm.expectRevert(Showup.NothingToClaim.selector);
        s.claim(id, people[0]);
        assertEq(s.due(id, people[0]), 0);

        vm.warp(start + 4 hours + 1);
        // 2 no-shows: 2 HYPE, less 1%, over 3: 0.66 each.
        assertEq(s.due(id, people[0]), 1.66 ether);
        assertEq(s.due(id, people[3]), 0);
        assertEq(_g(id).share, 0.66 ether, "the view shows the share before it's settled");
        vm.prank(people[7]); // anyone can pay a guest out
        s.claim(id, people[0]);
        assertEq(people[0].balance, 100.66 ether);
        assertEq(address(vault).balance, 0.02 ether);
        vm.expectRevert(Showup.NothingToClaim.selector);
        s.claim(id, people[0]);
        vm.expectRevert(Showup.NothingToClaim.selector);
        s.claim(id, people[3]); // a no-show
        vm.expectRevert(Showup.WrongTime.selector);
        s.settle(id);
        s.claim(id, people[1]);
        vm.prank(people[2]);
        s.claim(id, people[2]);
        assertEq(people[2].balance, 100.66 ether);
        assertEq(people[3].balance, 99 ether);
        assertEq(address(s).balance, 0);
        assertEq(_g(id).paid, 3);
        assertEq(uint8(s.seatOf(id, people[1])), uint8(Showup.Seat.Paid));
        assertEq(host.balance, 0, "the host never gets deposits");
        vault.withdraw();
        assertEq(treasury.balance, 0.02 ether);
    }

    function test_nobodyCheckedInMeansEveryoneIsRefunded() public {
        uint256 id = _make(0.5 ether, 10);
        _join(id, 4, 0.5 ether);
        vm.warp(start + 4 hours + 1);
        s.settle(id);
        for (uint256 i; i < 4; ++i) {
            s.claim(id, people[i]);
            assertEq(people[i].balance, 100 ether);
        }
        assertEq(address(vault).balance, 0);
        assertEq(address(s).balance, 0);
    }

    function test_everyoneShowedUp() public {
        uint256 id = _make(1 ether, 10);
        _join(id, 3, 1 ether);
        vm.warp(start);
        _check(id, 0, 3, true);
        vm.warp(start + 5 hours);
        for (uint256 i; i < 3; ++i) {
            s.claim(id, people[i]);
            assertEq(people[i].balance, 100 ether);
        }
        assertEq(address(vault).balance, 0);
    }

    function test_cancel() public {
        uint256 id = _make(1 ether, 10);
        uint256 id2 = _make(1 ether, 10);
        _join(id, 3, 1 ether);
        vm.prank(people[0]);
        vm.expectRevert(Showup.NotAllowed.selector);
        s.cancel(id);
        vm.warp(start - 1 hours); // backing out has closed, but cancelling hasn't
        vm.prank(host);
        s.cancel(id);
        assertEq(uint8(s.getEvent(id).phase), uint8(Showup.Phase.Cancelled));
        vm.prank(host);
        vm.expectRevert(Showup.IsCancelled.selector);
        s.cancel(id);
        vm.prank(people[5]);
        vm.expectRevert(Showup.IsCancelled.selector);
        s.join{value: 1 ether}(id);
        vm.expectRevert(Showup.IsCancelled.selector);
        s.settle(id);
        address[] memory w = new address[](1);
        w[0] = people[0];
        vm.prank(host);
        vm.expectRevert(Showup.IsCancelled.selector);
        s.checkIn(id, w, true);

        assertEq(s.due(id, people[0]), 1 ether);
        s.claim(id, people[0]); // claimable at once
        vm.prank(people[1]);
        s.leave(id); // or backed out of
        vm.warp(start + 30 days);
        s.claim(id, people[2]);
        for (uint256 i; i < 3; ++i) {
            assertEq(people[i].balance, 100 ether);
        }
        assertEq(address(s).balance, 0);

        vm.prank(host);
        vm.expectRevert(Showup.WrongTime.selector);
        s.cancel(id2); // too late once it has started
    }

    function test_leftoverFromUnevenSplitGoesToTheVault() public {
        vm.prank(owner);
        s.setFee(0);
        uint256 id = _make(1 ether, 10);
        _join(id, 5, 1 ether);
        vm.warp(start);
        _check(id, 0, 3, true);
        vm.warp(start + 5 hours);
        s.settle(id);
        uint256 share = uint256(2 ether) / 3;
        assertEq(_g(id).share, share);
        assertEq(address(vault).balance, 2 ether - share * 3);
        for (uint256 i; i < 3; ++i) {
            s.claim(id, people[i]);
        }
        assertEq(address(s).balance, 0);
    }

    function test_feeIsFixedPerEvent() public {
        vm.prank(other());
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, other()));
        s.setFee(0);
        vm.prank(owner);
        vm.expectRevert(Showup.InvalidConfig.selector);
        s.setFee(201);
        uint256 a = _make(1 ether, 10);
        vm.prank(owner);
        s.setFee(200);
        uint256 b = _make(1 ether, 10);
        assertEq(_g(a).feeBps, 100);
        assertEq(_g(b).feeBps, 200);
        vm.expectRevert(Showup.InvalidConfig.selector);
        new Showup(owner, payable(address(0)), 0);
        vm.expectRevert(Showup.InvalidConfig.selector);
        new Showup(owner, payable(address(vault)), 201);
        vm.expectRevert(Showup.BadEvent.selector);
        s.getEvent(2);
        vm.expectRevert(Showup.BadEvent.selector);
        s.join(2);
    }

    function other() internal pure returns (address) {
        return address(0xBEEF);
    }

    function test_walletsThatRefuseOrBurnGasCantBlockAnything() public {
        uint256 id = _make(1 ether, 10);
        Wallet refuser = new Wallet();
        Wallet burner = new Wallet();
        vm.deal(address(refuser), 10 ether);
        vm.deal(address(burner), 10 ether);
        refuser.exec(address(s), 1 ether, abi.encodeCall(Showup.join, (id)));
        burner.exec(address(s), 1 ether, abi.encodeCall(Showup.join, (id)));
        _join(id, 1, 1 ether);
        refuser.setMode(1);
        burner.setMode(2);
        address[] memory w = new address[](2);
        w[0] = address(refuser);
        w[1] = address(burner);
        vm.warp(start);
        vm.prank(host);
        s.checkIn(id, w, true);
        vm.warp(start + 5 hours);
        s.claim(id, address(refuser));
        s.claim(id, address(burner));
        assertEq(s.owed(address(refuser)), 1.495 ether);
        assertEq(s.owed(address(burner)), 1.495 ether);
        vm.expectRevert(Showup.TransferFailed.selector);
        s.withdraw(address(refuser));
        refuser.setMode(0);
        s.withdraw(address(refuser));
        assertEq(address(refuser).balance, 10.495 ether);
        vm.expectRevert(Showup.NothingOwed.selector);
        s.withdraw(address(refuser));
    }

    // ------------------------------------------------------------------- fuzz

    /// Random joins, leaves, check-ins and undos, and time, then everyone claims: the contract always holds exactly
    /// the deposits of seats taken (plus what's owed), and at the end every deposit went back to its guest, to a guest
    /// who showed up, or to the vault, with nothing left over.
    function testFuzz_everythingAddsUp(uint8[40] calldata ops, uint64 deposit, bool cancelIt) public {
        deposit = uint64(bound(deposit, 1, 5 ether));
        uint256 id = _make(deposit, 6);
        uint256 before;
        for (uint256 i; i < people.length; ++i) {
            before += people[i].balance;
        }
        for (uint256 i; i < ops.length; ++i) {
            _step(id, ops[i], deposit);
            assertEq(address(s).balance, uint256(_g(id).going) * deposit, "held = seats x deposit");
        }
        if (cancelIt && block.timestamp < start) {
            vm.prank(host);
            s.cancel(id);
        } else {
            vm.warp(start + 4 hours + 1);
        }
        for (uint256 i; i < people.length; ++i) {
            if (s.due(id, people[i]) > 0) s.claim(id, people[i]);
        }
        uint256 afterAll;
        for (uint256 i; i < people.length; ++i) {
            afterAll += people[i].balance;
        }
        assertEq(address(s).balance, 0, "nothing left behind");
        assertEq(afterAll + address(vault).balance, before, "every deposit is accounted for");
        Showup.Gathering memory g = _g(id);
        if (!g.cancelled && g.checkedIn > 0) {
            uint256 pool = uint256(g.going - g.checkedIn) * deposit;
            assertLe(
                address(vault).balance, pool * g.feeBps / 10_000 + g.checkedIn, "vault gets the fee and rounding only"
            );
        } else {
            assertEq(address(vault).balance, 0);
        }
    }

    function _step(uint256 id, uint8 op, uint256 deposit) internal {
        address w = people[op % people.length];
        uint8 kind = (op / 8) % 5;
        Showup.Seat seat = s.seatOf(id, w);
        if (kind <= 1 && seat == Showup.Seat.None && block.timestamp < start && _g(id).going < 6) {
            vm.prank(w);
            s.join{value: deposit}(id);
        } else if (kind == 2 && seat == Showup.Seat.Going && block.timestamp < _g(id).leaveBy) {
            vm.prank(w);
            s.leave(id);
        } else if (kind == 3 && block.timestamp + 3 hours >= start && block.timestamp <= start + 4 hours) {
            address[] memory a = new address[](1);
            a[0] = w;
            vm.prank(host);
            s.checkIn(id, a, op % 2 == 0);
        } else {
            vm.warp(block.timestamp + uint256(op) * 30 minutes);
        }
    }
}
