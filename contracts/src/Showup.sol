// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Showup
 * @notice RSVPs with a deposit. A host makes an event: a deposit in HYPE, how many seats, when it starts, until when
 *         guests can back out, and how long check-in stays open. To save a seat, a guest puts the deposit down. It's
 *         held by this contract, not by the host.
 *
 *         Before the leave-by time a guest can back out and get the deposit back. At the event the host checks guests
 *         in. When check-in closes, everyone who was checked in gets their deposit back plus an equal share of the
 *         deposits of those who didn't show, less the fee. If the host cancels before the start, or checks in nobody,
 *         every guest gets their deposit back in full. The host never receives deposits, and nobody (the owner
 *         included) can take them any other way.
 *
 *         The fee (`feeBps` when the event was made, 1% at launch, at most 2%) is taken only from no-shows' deposits
 *         and goes to the fee vault. Payments a wallet won't accept wait in the contract for that wallet. The owner can
 *         change only the fee for events made afterwards.
 */
contract Showup is Ownable2Step, ReentrancyGuard {
    enum Seat {
        None,
        Going,
        CheckedIn,
        Paid // deposit (and share) paid out

    }

    enum Phase {
        Open, // taking RSVPs
        Started, // check-in open
        Ended, // check-in closed: payouts
        Cancelled
    }

    struct Gathering {
        address host;
        uint128 deposit;
        uint128 share; // each checked-in guest's share of no-shows' deposits, set when it's settled
        uint40 startsAt;
        uint40 leaveBy; // guests can back out until then
        uint40 checkInEnds;
        uint32 capacity;
        uint32 going; // seats taken, checked in or not
        uint32 checkedIn;
        uint32 paid; // guests paid out
        uint16 feeBps;
        bool cancelled;
        bool settled;
        string name;
        string details;
    }

    struct GatheringView {
        Gathering gathering;
        uint256 id;
        Phase phase;
        uint256 guests; // everyone who ever saved a seat, including those who backed out
    }

    struct Guest {
        address wallet;
        Seat seat;
    }

    struct NewGathering {
        string name;
        string details;
        uint128 deposit;
        uint32 capacity;
        uint40 startsAt;
        uint32 leaveHours; // hours before the start that backing out closes (0 = until the start)
        uint32 checkInHours; // hours after the start that check-in stays open
    }

    uint16 public constant BPS = 10_000;
    uint16 public constant MAX_FEE_BPS = 200;
    uint32 public constant MAX_CAPACITY = 1000;
    uint32 public constant MAX_LEAVE_HOURS = 168;
    uint32 public constant MAX_CHECKIN_HOURS = 168;
    uint40 public constant MAX_AHEAD = 365 days;
    uint40 public constant CHECKIN_EARLY = 3 hours; // check-in opens this long before the start
    uint256 public constant MAX_NAME = 60;
    uint256 public constant MAX_DETAILS = 500;
    uint256 public constant PUSH_GAS = 50_000;

    address payable public immutable feeVault;
    uint16 public feeBps;

    Gathering[] private _events;
    mapping(uint256 id => address[]) private _guests;
    mapping(uint256 id => mapping(address wallet => Seat)) private _seat;
    mapping(uint256 id => mapping(address wallet => bool)) private _listed;
    /// Events a wallet hosts or saved a seat at.
    mapping(address wallet => uint256[]) private _eventsOf;
    mapping(address wallet => mapping(uint256 id => bool)) private _inEventsOf;
    /// HYPE a wallet didn't accept, waiting to be withdrawn.
    mapping(address wallet => uint256) public owed;

    event Created(uint256 indexed id, address indexed host, uint256 deposit, uint32 capacity, uint40 startsAt);
    event Joined(uint256 indexed id, address indexed guest);
    event Left(uint256 indexed id, address indexed guest);
    event CheckedIn(uint256 indexed id, address indexed guest, bool checkedIn);
    event Cancelled(uint256 indexed id);
    event Settled(uint256 indexed id, uint256 noShows, uint256 share, uint256 fee);
    event Claimed(uint256 indexed id, address indexed guest, uint256 amount);
    event Paid(address indexed wallet, uint256 amount, bool delivered);
    event Withdrawn(address indexed wallet, uint256 amount);
    event FeeSet(uint16 feeBps);

    error InvalidConfig();
    error BadEvent();
    error BadTerms();
    error BadText();
    error BadAmount();
    error NotAllowed();
    error Full();
    error WrongTime();
    error IsCancelled();
    error NothingToClaim();
    error NothingOwed();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint16 feeBps_) Ownable(owner_) {
        if (feeVault_ == address(0)) revert InvalidConfig();
        feeVault = feeVault_;
        _setFee(feeBps_);
    }

    // --------------------------------------------------------------------- host

    function create(NewGathering calldata a) external returns (uint256 id) {
        if (a.deposit == 0 || a.capacity == 0 || a.capacity > MAX_CAPACITY) revert BadTerms();
        if (a.startsAt <= block.timestamp || a.startsAt > block.timestamp + MAX_AHEAD) revert BadTerms();
        if (a.leaveHours > MAX_LEAVE_HOURS || a.checkInHours == 0 || a.checkInHours > MAX_CHECKIN_HOURS) {
            revert BadTerms();
        }
        uint256 nameLen = bytes(a.name).length;
        if (nameLen == 0 || nameLen > MAX_NAME || bytes(a.details).length > MAX_DETAILS) revert BadText();
        uint256 notice = uint256(a.leaveHours) * 1 hours;
        uint256 leaveBy = a.startsAt > notice ? a.startsAt - notice : 0;
        if (leaveBy < block.timestamp) leaveBy = block.timestamp; // backing out has already closed

        id = _events.length;
        Gathering storage g = _events.push();
        g.host = msg.sender;
        g.deposit = a.deposit;
        g.capacity = a.capacity;
        g.startsAt = a.startsAt;
        g.leaveBy = uint40(leaveBy);
        g.checkInEnds = uint40(uint256(a.startsAt) + uint256(a.checkInHours) * 1 hours);
        g.feeBps = feeBps;
        g.name = a.name;
        g.details = a.details;
        _track(msg.sender, id);
        emit Created(id, msg.sender, a.deposit, a.capacity, a.startsAt);
    }

    /// @notice Checks guests in (or, with `checkedIn` false, undoes it), from 3 hours before the start until check-in
    ///         closes. Wallets without a seat are skipped.
    function checkIn(uint256 id, address[] calldata wallets, bool checkedIn) external {
        Gathering storage g = _hosted(id);
        if (block.timestamp + CHECKIN_EARLY < g.startsAt || block.timestamp > g.checkInEnds) revert WrongTime();
        Seat from = checkedIn ? Seat.Going : Seat.CheckedIn;
        Seat to = checkedIn ? Seat.CheckedIn : Seat.Going;
        for (uint256 i; i < wallets.length; ++i) {
            if (_seat[id][wallets[i]] != from) continue;
            _seat[id][wallets[i]] = to;
            if (checkedIn) g.checkedIn += 1;
            else g.checkedIn -= 1;
            emit CheckedIn(id, wallets[i], checkedIn);
        }
    }

    /// @notice Cancels an event before it starts. Every guest can then take their deposit back in full.
    function cancel(uint256 id) external {
        Gathering storage g = _hosted(id);
        if (block.timestamp >= g.startsAt) revert WrongTime();
        g.cancelled = true;
        emit Cancelled(id);
    }

    // -------------------------------------------------------------------- guest

    /// @notice Saves a seat by putting the deposit down.
    function join(uint256 id) external payable nonReentrant {
        Gathering storage g = _get(id);
        if (g.cancelled) revert IsCancelled();
        if (block.timestamp >= g.startsAt) revert WrongTime();
        if (msg.sender == g.host) revert NotAllowed();
        if (_seat[id][msg.sender] != Seat.None) revert NotAllowed();
        if (msg.value != g.deposit) revert BadAmount();
        if (g.going >= g.capacity) revert Full();
        g.going += 1;
        _seat[id][msg.sender] = Seat.Going;
        if (!_listed[id][msg.sender]) {
            _listed[id][msg.sender] = true;
            _guests[id].push(msg.sender);
        }
        _track(msg.sender, id);
        emit Joined(id, msg.sender);
    }

    /// @notice Gives up a seat before the leave-by time and takes the deposit back.
    function leave(uint256 id) external nonReentrant {
        Gathering storage g = _get(id);
        if (_seat[id][msg.sender] != Seat.Going) revert NotAllowed();
        if (!g.cancelled && block.timestamp >= g.leaveBy) revert WrongTime();
        g.going -= 1;
        _seat[id][msg.sender] = Seat.None;
        emit Left(id, msg.sender);
        _pay(msg.sender, g.deposit);
    }

    /// @notice Pays a guest what they're due once check-in has closed (or the event was cancelled): their deposit
    ///         back, plus their share of no-shows' deposits if they were checked in. Anyone can call it for any guest.
    function claim(uint256 id, address guest) external nonReentrant {
        Gathering storage g = _get(id);
        uint256 amount = _due(id, g, guest);
        if (amount == 0) revert NothingToClaim();
        if (!g.cancelled && !g.settled) _settle(id, g);
        amount = _due(id, g, guest);
        _seat[id][guest] = Seat.Paid;
        g.paid += 1;
        emit Claimed(id, guest, amount);
        _pay(guest, amount);
    }

    /// @notice Works out the no-shows' share and pays the fee, once check-in has closed. `claim` does this too.
    function settle(uint256 id) external nonReentrant {
        Gathering storage g = _get(id);
        if (g.cancelled) revert IsCancelled();
        if (block.timestamp <= g.checkInEnds || g.settled) revert WrongTime();
        _settle(id, g);
    }

    /// @notice Withdraws HYPE waiting for `wallet` (a payment its wallet didn't accept), to that wallet.
    function withdraw(address wallet) external nonReentrant {
        uint256 amount = owed[wallet];
        if (amount == 0) revert NothingOwed();
        owed[wallet] = 0;
        (bool ok,) = wallet.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(wallet, amount);
    }

    // -------------------------------------------------------------------- reads

    function eventCount() external view returns (uint256) {
        return _events.length;
    }

    function getEvent(uint256 id) public view returns (GatheringView memory v) {
        Gathering storage g = _get(id);
        v.gathering = g;
        v.id = id;
        v.phase = _phase(g);
        v.guests = _guests[id].length;
        if (!g.settled && v.phase == Phase.Ended) v.gathering.share = uint128(_shareOf(g));
    }

    function getEvents(uint256[] calldata ids) external view returns (GatheringView[] memory out) {
        out = new GatheringView[](ids.length);
        for (uint256 i; i < ids.length; ++i) {
            out[i] = getEvent(ids[i]);
        }
    }

    /// @notice Everyone who ever saved a seat, in order, from `start`, with where they stand now.
    function guests(uint256 id, uint256 start, uint256 count) external view returns (Guest[] memory out) {
        _get(id);
        address[] storage all = _guests[id];
        if (start >= all.length) return out;
        uint256 end = count > all.length - start ? all.length : start + count;
        out = new Guest[](end - start);
        for (uint256 i = start; i < end; ++i) {
            out[i - start] = Guest(all[i], _seat[id][all[i]]);
        }
    }

    function seatOf(uint256 id, address wallet) external view returns (Seat) {
        return _seat[id][wallet];
    }

    /// @notice What `guest` can claim now (0 until check-in closes, unless the event was cancelled).
    function due(uint256 id, address guest) external view returns (uint256) {
        Gathering storage g = _get(id);
        if (!g.settled && !g.cancelled && block.timestamp > g.checkInEnds) {
            Gathering memory m = g;
            m.share = uint128(_shareOf(g));
            return _dueAt(_seat[id][guest], m);
        }
        return _due(id, g, guest);
    }

    function eventsOf(address wallet) external view returns (uint256[] memory) {
        return _eventsOf[wallet];
    }

    // -------------------------------------------------------------------- owner

    /// @notice Changes the fee for events made from now on. Existing ones keep theirs.
    function setFee(uint16 feeBps_) external onlyOwner {
        _setFee(feeBps_);
    }

    // ----------------------------------------------------------------- internal

    function _get(uint256 id) private view returns (Gathering storage) {
        if (id >= _events.length) revert BadEvent();
        return _events[id];
    }

    function _hosted(uint256 id) private view returns (Gathering storage g) {
        g = _get(id);
        if (msg.sender != g.host) revert NotAllowed();
        if (g.cancelled) revert IsCancelled();
    }

    function _phase(Gathering storage g) private view returns (Phase) {
        if (g.cancelled) return Phase.Cancelled;
        if (block.timestamp > g.checkInEnds) return Phase.Ended;
        if (block.timestamp >= g.startsAt) return Phase.Started;
        return Phase.Open;
    }

    function _due(uint256 id, Gathering storage g, address guest) private view returns (uint256) {
        if (!g.cancelled && block.timestamp <= g.checkInEnds) return 0;
        Gathering memory m = g;
        if (!g.settled && !g.cancelled) m.share = uint128(_shareOf(g));
        return _dueAt(_seat[id][guest], m);
    }

    function _dueAt(Seat s, Gathering memory g) private pure returns (uint256) {
        if (g.cancelled) return s == Seat.Going || s == Seat.CheckedIn ? g.deposit : 0;
        if (g.checkedIn == 0) return s == Seat.Going ? g.deposit : 0; // nobody checked in: everyone gets it back
        return s == Seat.CheckedIn ? uint256(g.deposit) + g.share : 0;
    }

    /// No-shows' deposits, less the fee, split equally among those checked in.
    function _shareOf(Gathering storage g) private view returns (uint256) {
        if (g.checkedIn == 0) return 0;
        uint256 pool = uint256(g.going - g.checkedIn) * g.deposit;
        return (pool - pool * g.feeBps / BPS) / g.checkedIn;
    }

    function _settle(uint256 id, Gathering storage g) private {
        g.settled = true;
        if (g.checkedIn == 0) {
            emit Settled(id, 0, 0, 0);
            return;
        }
        uint256 noShows = g.going - g.checkedIn;
        uint256 pool = noShows * g.deposit;
        uint256 share = _shareOf(g);
        uint256 fee = pool - share * g.checkedIn; // the fee, plus what doesn't split evenly
        g.share = uint128(share);
        emit Settled(id, noShows, share, fee);
        if (fee != 0) {
            (bool ok,) = feeVault.call{value: fee}("");
            if (!ok) revert TransferFailed();
        }
    }

    function _track(address wallet, uint256 id) private {
        if (_inEventsOf[wallet][id]) return;
        _inEventsOf[wallet][id] = true;
        _eventsOf[wallet].push(id);
    }

    /// Tries to deliver; if the wallet won't take it, it waits in `owed` for them. HYPE is sent with limited gas and
    /// without copying what the wallet returns, so no wallet can block anyone else's payout.
    function _pay(address to, uint256 amount) private {
        if (amount == 0) return;
        bool ok;
        assembly ("memory-safe") {
            ok := call(PUSH_GAS, to, amount, 0, 0, 0, 0)
        }
        if (!ok) owed[to] += amount;
        emit Paid(to, amount, ok);
    }

    function _setFee(uint16 feeBps_) private {
        if (feeBps_ > MAX_FEE_BPS) revert InvalidConfig();
        feeBps = feeBps_;
        emit FeeSet(feeBps_);
    }
}
