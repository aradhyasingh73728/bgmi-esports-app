import { render, screen } from "@testing-library/react";
import ErrorBoundary from "./components/ErrorBoundary";
import { buildUpiUri } from "./utils/upi";
import {
  sanitizeUrl,
  validateBgmiId,
  validateEmail,
  validateUtr,
  validateIfsc,
  validateBankAccount,
  setStoredSession,
  getStoredSession,
  clearStoredSession,
} from "./utils/security";
import {
  isSoloClassicTournament,
  getTournamentKeyId,
  getTournamentKeyIds,
  isPaidValidJoin,
  calculateSoloPrizes,
  summarizeSoloJoins,
  resolveSoloDisplayState,
  SOLO_CANCELLED_BADGE,
} from "./utils/soloPrize";
import {
  isUpcomingOpenTournament,
  isMatchCompletedOrSettled,
  buildCompletedLookupSets,
  buildNormalizedMatchKey,
  filterOutDeletedTournaments,
} from "./utils/matchLifecycle";

describe("CRIMSON ARENA security & utility safeguards", () => {
  afterEach(() => {
    clearStoredSession();
  });

  test("sanitizeUrl blocks javascript: and data: schemes while preserving safe URLs", () => {
    const jsScheme = ["javascript", "alert(1)"].join(":");
    expect(sanitizeUrl(jsScheme)).toBe("");
    expect(sanitizeUrl("data:text/html,<script>alert(1)</script>")).toBe("");
    expect(sanitizeUrl("https://example.com/screen.png")).toBe("https://example.com/screen.png");
    expect(sanitizeUrl("/avatars/avatar1.svg")).toBe("/avatars/avatar1.svg");
  });

  test("validators enforce BGMI ID, email, UTR, IFSC, and bank account rules", () => {
    expect(validateBgmiId("5123456789")).toBe(true);
    expect(validateBgmiId("123")).toBe(false);
    expect(validateEmail("player@crimsonarena.in")).toBe(true);
    expect(validateEmail("bad-email")).toBe(false);
    expect(validateUtr("412345678901")).toBe(true);
    expect(validateUtr("123")).toBe(false);
    expect(validateIfsc("SBIN0001234")).toBe(true);
    expect(validateIfsc("INVALID")).toBe(false);
    expect(validateBankAccount("123456789012")).toBe(true);
    expect(validateBankAccount("12345")).toBe(false);
  });

  test("session storage persists and clears authenticated player records", () => {
    const sample = { email: "p@example.com", profile_id: "BGMI-1001" };
    setStoredSession(sample);
    expect(getStoredSession()).toEqual(sample);
    clearStoredSession();
    expect(getStoredSession()).toBeNull();
  });

  test("buildUpiUri formats valid INR UPI deep links and rejects invalid amounts", () => {
    expect(buildUpiUri(100)).toContain("am=100.00&cu=INR");
    expect(buildUpiUri(-50)).toBe("");
    expect(buildUpiUri(0)).toBe("");
  });

  test("ErrorBoundary renders children when healthy", () => {
    render(
      <ErrorBoundary>
        <div>Arena Ready</div>
      </ErrorBoundary>
    );
    expect(screen.getByText("Arena Ready")).toBeInTheDocument();
  });
});

describe("Solo Classic dynamic prize pool formula & session logic", () => {
  test("exact payouts calibrated to ₹20 × 30 = ₹600 (#1 ₹200, #2 ₹100, #3 ₹50, #4–10 ₹7, commission ₹201)", () => {
    const p30 = calculateSoloPrizes({ paidPlayers: 30, collection: 600 });
    expect(p30.ranks.map((r) => r.amount)).toEqual([
      200, 100, 50, 7, 7, 7, 7, 7, 7, 7,
    ]);
    expect(p30.pool).toBe(399);
    expect(p30.commission).toBe(201);
    expect(p30.getPrizeForRank(11)).toBe(0);

    // ₹30 × 20 players = ₹600 collection (same exact payout)
    const p20x30 = calculateSoloPrizes({ paidPlayers: 20, collection: 600 });
    expect(p20x30.ranks.map((r) => r.amount)).toEqual([
      200, 100, 50, 7, 7, 7, 7, 7, 7, 7,
    ]);
    expect(p20x30.commission).toBe(201);

    // ₹30 × 50 players = ₹1500 collection
    const p50 = calculateSoloPrizes({ paidPlayers: 50, collection: 1500 });
    expect(p50.ranks.map((r) => r.amount)).toEqual([
      500, 250, 125, 17, 17, 17, 17, 17, 17, 17,
    ]);
    expect(p50.pool).toBe(994);
    expect(p50.commission).toBe(506);

    // ₹20 × 10 players = ₹200 collection
    const p10 = calculateSoloPrizes({ paidPlayers: 10, collection: 200 });
    expect(p10.ranks.map((r) => r.amount)).toEqual([
      66, 33, 16, 2, 2, 2, 2, 2, 2, 2,
    ]);
    expect(p10.pool).toBe(129);
    expect(p10.commission).toBe(71);

    // ₹20 × 5 players = ₹100 collection
    const p5 = calculateSoloPrizes({ paidPlayers: 5, collection: 100 });
    expect(p5.ranks.map((r) => r.amount)).toEqual([33, 16, 8, 1, 1]);
    expect(p5.pool).toBe(59);
    expect(p5.commission).toBe(41);
    expect(p5.getPrizeForRank(6)).toBe(0);
  });

  test("isPaidValidJoin excludes refunded, rejected, cancelled, unpaid, failed, pending rows", () => {
    expect(isPaidValidJoin({ status: "joined", payment_status: "paid" })).toBe(true);
    expect(isPaidValidJoin({ status: "approved", payment_status: "paid", refunded_at: null })).toBe(true);
    expect(isPaidValidJoin({ status: "joined", payment_status: "paid", refunded_at: "2026-01-01T00:00:00Z" })).toBe(false);
    expect(isPaidValidJoin({ status: "rejected", payment_status: "paid" })).toBe(false);
    expect(isPaidValidJoin({ status: "refunded", payment_status: "paid" })).toBe(false);
    expect(isPaidValidJoin({ status: "cancelled", payment_status: "paid" })).toBe(false);
    expect(isPaidValidJoin({ status: "joined", payment_status: "refunded" })).toBe(false);
    expect(isPaidValidJoin({ status: "joined", payment_status: "unpaid" })).toBe(false);
    expect(isPaidValidJoin({ status: "joined", payment_status: "failed" })).toBe(false);
    expect(isPaidValidJoin({ status: "joined", payment_status: "pending" })).toBe(false);
  });

  test("summarizeSoloJoins uses entry_fee_paid when present else tournament.entry_fee", () => {
    const summary = summarizeSoloJoins(
      [
        { status: "joined", payment_status: "paid", entry_fee_paid: 25, date: "2026-12-27", time: "18:00" },
        { status: "joined", payment_status: "paid", date: "2026-12-27", time: "18:00" },
        { status: "refunded", payment_status: "paid", entry_fee_paid: 20, date: "2026-12-27", time: "18:00" },
        { status: "joined", payment_status: "paid", entry_fee_paid: 20, date: "2026-12-20", time: "18:00" },
      ],
      { entry_fee: 20, date: "2026-12-27", time: "18:00" }
    );
    expect(summary).toEqual({ paidPlayers: 2, collection: 45 });
  });

  test("resolveSoloDisplayState honors frozen_at snapshot and cancelled_refunded status", () => {
    const frozenState = resolveSoloDisplayState({
      tournament: { entry_fee: 20 },
      joins: [{ status: "joined", payment_status: "paid", entry_fee_paid: 20 }],
      matchSession: {
        status: "partial_paid",
        frozen_at: "2026-12-27T12:00:00Z",
        frozen_player_count: 10,
        frozen_collection: 200,
      },
    });
    expect(frozenState.isFrozen).toBe(true);
    expect(frozenState.paidPlayers).toBe(10);
    expect(frozenState.pool).toBe(129);
    expect(frozenState.commission).toBe(71);
    expect(frozenState.ranks[0].amount).toBe(66);

    const cancelledState = resolveSoloDisplayState({
      tournament: { entry_fee: 20 },
      joins: [{ status: "joined", payment_status: "paid", entry_fee_paid: 20 }],
      matchSession: { status: "cancelled_refunded" },
    });
    expect(cancelledState.isCancelledRefunded).toBe(true);
    expect(cancelledState.pool).toBe(0);
    expect(cancelledState.ranks).toEqual([]);
    expect(SOLO_CANCELLED_BADGE).toBe("Session Cancelled & Refunded");
  });

  test("isSoloClassicTournament strictly targets Solo Classic and excludes Duo/Squad/TDM", () => {
    expect(isSoloClassicTournament({ mode: "Solo", type: "Classic" })).toBe(true);
    expect(isSoloClassicTournament({ mode: "Solo", type: "" })).toBe(true);
    expect(isSoloClassicTournament({ mode: "Classic", team_type: "Solo" })).toBe(true);
    expect(isSoloClassicTournament({ mode: "Duo", type: "Classic" })).toBe(false);
    expect(isSoloClassicTournament({ mode: "Squad", type: "Classic" })).toBe(false);
    expect(isSoloClassicTournament({ mode: "Solo", type: "TDM" })).toBe(false);
    expect(isSoloClassicTournament({ mode: "TDM", type: "1v1" })).toBe(false);
    expect(isSoloClassicTournament({ mode: "TDM", type: "4v4" })).toBe(false);
  });

  test("tournament key helpers support both tournament_id and id", () => {
    expect(getTournamentKeyId({ tournament_id: "BG529W4", id: "123" })).toBe("BG529W4");
    expect(getTournamentKeyId({ id: "123" })).toBe("123");
    expect(getTournamentKeyIds({ tournament_id: "BG529W4", id: "123" })).toEqual([
      "BG529W4",
      "123",
    ]);
  });
});

describe("Match lifecycle visibility rules", () => {
  test("isUpcomingOpenTournament keeps upcoming/open lobbies and excludes live/completed/cancelled", () => {
    expect(isUpcomingOpenTournament({ status: "Upcoming" })).toBe(true);
    expect(isUpcomingOpenTournament({ status: "Published" })).toBe(true);
    expect(isUpcomingOpenTournament({ status: "Open" })).toBe(true);
    expect(isUpcomingOpenTournament({ status: "Scheduled" })).toBe(true);
    expect(isUpcomingOpenTournament({ status: "" })).toBe(true);
    expect(isUpcomingOpenTournament({ status: "Live" })).toBe(false);
    expect(isUpcomingOpenTournament({ tournament_status: "Completed" })).toBe(false);
    expect(isUpcomingOpenTournament({ status: "Cancelled" })).toBe(false);
  });

  test("buildNormalizedMatchKey normalizes HH:MM:SS and HH:MM consistently", () => {
    expect(
      buildNormalizedMatchKey({
        tournament_id: "BGJYYC6",
        date: "2026-12-27",
        time: "10:00:00",
      })
    ).toBe("bgjyyc6|2026-12-27|10:00");
    expect(
      buildNormalizedMatchKey({
        match_key: "BGJYYC6|2026-12-27T00:00:00Z|10:00",
      })
    ).toBe("bgjyyc6|2026-12-27|10:00");
  });

  test("isMatchCompletedOrSettled removes paid/completed/cancelled matches and keeps live/upcoming/unpaid partial_paid", () => {
    const lookups = buildCompletedLookupSets({
      historyMatches: [
        { tournament_id: "BGJYYC6", date: "2026-12-27", time: "10:00:00", status: "completed" },
      ],
      sessions: [
        { tournament_id: "BG99999", date: "2026-12-27", time: "18:00:00", status: "paid" },
        { tournament_id: "BGPART1", date: "2026-12-27", time: "20:00:00", status: "partial_paid" },
      ],
      tournaments: [{ tournament_id: "BGCANC1", status: "cancelled" }],
    });

    // Completed / settled cases (must hide)
    expect(isMatchCompletedOrSettled({ status: "paid" })).toBe(true);
    expect(isMatchCompletedOrSettled({ tournament_status: "completed" })).toBe(true);
    expect(isMatchCompletedOrSettled({ session_status: "paid" })).toBe(true);
    expect(isMatchCompletedOrSettled({ session_status: "cancelled_refunded" })).toBe(true);
    expect(isMatchCompletedOrSettled({ refunded_at: "2026-12-27T11:00:00Z" })).toBe(true);
    expect(
      isMatchCompletedOrSettled(
        { tournament_id: "BGJYYC6", date: "2026-12-27", time: "10:00:00", status: "joined" },
        lookups
      )
    ).toBe(true);
    expect(
      isMatchCompletedOrSettled(
        { tournament_id: "BG99999", date: "2026-12-27", time: "18:00:00", status: "live" },
        { ...lookups, isLiveView: true }
      )
    ).toBe(true);
    expect(
      isMatchCompletedOrSettled(
        { tournament_id: "BGCANC1", status: "joined" },
        lookups
      )
    ).toBe(true);

    // Active / unpaid cases (must remain visible)
    expect(
      isMatchCompletedOrSettled(
        { tournament_id: "BGLIVE1", date: "2026-12-28", time: "12:00:00", status: "live" },
        lookups
      )
    ).toBe(false);
    expect(
      isMatchCompletedOrSettled(
        { tournament_id: "BGUP01", date: "2026-12-28", time: "15:00:00", status: "registered" },
        lookups
      )
    ).toBe(false);
    expect(
      isMatchCompletedOrSettled(
        {
          tournament_id: "BGPART1",
          date: "2026-12-27",
          time: "20:00:00",
          session_status: "partial_paid",
          status: "joined",
        },
        lookups
      )
    ).toBe(false);
  });

  test("filterOutDeletedTournaments removes missing IDs only when query succeeded", () => {
    const rows = [
      { tournament_id: "BGKEEP1", name: "Keep" },
      { tournament_id: "BGDEL01", name: "Deleted" },
    ];
    expect(
      filterOutDeletedTournaments(rows, {
        existingTournamentIds: new Set(["bgkeep1"]),
        tournamentsQueryOk: true,
      }).map((r) => r.tournament_id)
    ).toEqual(["BGKEEP1"]);
    expect(
      filterOutDeletedTournaments(rows, {
        existingTournamentIds: new Set(),
        tournamentsQueryOk: false,
      }).map((r) => r.tournament_id)
    ).toEqual(["BGKEEP1", "BGDEL01"]);
  });
});
