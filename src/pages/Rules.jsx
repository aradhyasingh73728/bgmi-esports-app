import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Scale,
  Search,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
  UserCheck,
  Gamepad2,
  Ticket,
  Wallet,
  KeyRound,
  Clock,
  ShieldCheck,
  WifiOff,
  Crosshair,
  Trophy,
  Landmark,
  RotateCcw,
  Ban,
  Headphones,
} from "lucide-react";
import "./Rules.css";

const RULE_SECTIONS = [
  {
    id: "general",
    title: "1. General Platform Rules",
    icon: Scale,
    items: [
      "All tournaments hosted on Crimson Arena follow official Battlegrounds Mobile India (BGMI) fair-play standards.",
      "Players must read and accept tournament-specific rules shown on the match details page before joining any slot.",
      "Crimson Arena reserves the right to pause, reschedule, or cancel any lobby due to server maintenance or technical emergencies.",
    ],
  },
  {
    id: "eligibility",
    title: "2. Eligibility & Account Verification",
    icon: UserCheck,
    items: [
      "Players must maintain a verified account with an authentic email address and accurate profile details.",
      "Only one platform account is permitted per individual player. Multi-accounting to bypass restrictions or farm lobbies is prohibited.",
      "Players below minimum BGMI age or regional eligibility rules must participate only with guardian consent.",
    ],
  },
  {
    id: "ign-id",
    title: "3. In-Game Name & BGMI ID Rules",
    icon: Gamepad2,
    items: [
      "Your registered BGMI Character ID and In-Game Name (IGN) submitted during slot booking must exactly match the account entering the custom room.",
      "Minimum BGMI account level requirements (if specified in match notes) are strictly enforced; under-level accounts may be removed before match start.",
      "Special-character exploits, offensive IGNs, or impersonation of tournament staff will lead to immediate slot removal.",
    ],
  },
  {
    id: "registration",
    title: "4. Registration & Slot Rules",
    icon: Ticket,
    items: [
      "Slots are allocated on a first-come, first-served basis upon successful entry fee confirmation.",
      "Once a tournament reaches full capacity, no additional manual or late registrations are permitted.",
      "In Duo/Squad lobbies, teammates must coordinate slot numbers and avoid occupying another team's designated seat.",
    ],
  },
  {
    id: "entry-wallet",
    title: "5. Entry Fee & Wallet Rules",
    icon: Wallet,
    items: [
      "Tournament entry fees are deducted directly from your verified Crimson Arena wallet balance upon slot confirmation.",
      "All deposits submitted via UPI QR must include an authentic UTR reference and screenshot; duplicate or forged UTRs will be rejected.",
      "Entry fees are locked once registration closes or room credentials are published.",
    ],
  },
  {
    id: "room-credentials",
    title: "6. Room ID & Password Rules",
    icon: KeyRound,
    items: [
      "Custom Room ID and Password are published in My Matches, Live Match Center, and real-time notifications 10 to 15 minutes before start time.",
      "Never share Room ID or Password outside your registered squad or on public streams before lock.",
      "Unregistered spectators or leaked-credential entrants will be kicked immediately from the custom lobby.",
    ],
  },
  {
    id: "timing",
    title: "7. Match Timing & Late Entry Policy",
    icon: Clock,
    items: [
      "Rooms open 10–15 minutes prior to scheduled launch. Players should join the lobby at least 5 minutes before kickoff.",
      "Matches start strictly on schedule; latecomers who miss lobby lock forfeit their entry fee.",
      "Any official start-time delay is announced via Match Center and platform notifications.",
    ],
  },
  {
    id: "anti-cheat",
    title: "8. Fair Play & Anti-Cheat Policy",
    icon: ShieldCheck,
    items: [
      "Third-party hacks, aimbots, wallhacks, ESP, config file tampering, GFX tool exploits, or modified APKs are strictly banned.",
      "Emulators, controllers, keyboard-mouse adapters, and external triggers are prohibited in mobile-only brackets.",
      "Teaming with rival squads in Solo/Duo/Squad rooms results in instant disqualification of all involved players.",
    ],
  },
  {
    id: "disconnection",
    title: "9. Disconnection, Network & Server Policy",
    icon: WifiOff,
    items: [
      "Players are responsible for stable internet connectivity, device battery, and game updates prior to match start.",
      "Individual player disconnections, high ping, or game crashes do not qualify for a match restart or entry fee refund.",
      "If official BGMI servers fail globally for more than 40% of the lobby prior to first zone, organizers may void and reschedule.",
    ],
  },
  {
    id: "scoring",
    title: "10. Kill Points & Rank Calculation Policy",
    icon: Crosshair,
    items: [
      "Placements and eliminations are recorded from the official post-match custom room scoreboard.",
      "Solo Classic matches use a dynamic rank-based prize pool shared across top min(10, paid players) ranks with no per-kill payout (ranks 11 and below receive ₹0). Duo, Squad, and TDM matches follow the exact payout structure displayed on each tournament card before registration.",
      "In the event of an identical tie, higher survival placement breaks the tie unless match rules specify kill priority.",
    ],
  },
  {
    id: "prizes",
    title: "11. Prize Distribution & Winning History Policy",
    icon: Trophy,
    items: [
      "Verified match prizes are credited to the winning players' Crimson Arena wallets after anti-cheat review.",
      "Every prize payout is logged transparently in Winning History with tournament ID, kills, and placement.",
      "Suspicious scorecards undergo manual clip/replay audit before payout release.",
    ],
  },
  {
    id: "withdrawal",
    title: "12. Withdrawal & Bank Verification Policy",
    icon: Landmark,
    items: [
      "Players must submit accurate bank account holder name, account number, and IFSC code in Bank Details prior to withdrawing.",
      "Minimum withdrawal thresholds and processing windows shown on the Withdraw page apply to every payout request.",
      "Incorrect bank details or mismatched beneficiary records may delay settlement until verified.",
    ],
  },
  {
    id: "refunds",
    title: "13. Refund & Cancellation Policy",
    icon: RotateCcw,
    items: [
      "Solo Classic matches have no minimum-player auto-cancellation rule; Room ID is shared for any number of joined players. If a tournament session is manually cancelled by organizers, 100% of entry fees are refunded to player wallets.",
      "Voluntary player no-shows, wrong BGMI ID entry, or rule violations are ineligible for refunds.",
      "Duplicate payment deductions confirmed by ledger audit are reversed after ticket verification.",
    ],
  },
  {
    id: "bans",
    title: "14. Disqualification & Ban Policy",
    icon: Ban,
    items: [
      "Verified cheating, teaming, abusive behavior toward staff, or payment fraud results in permanent account suspension.",
      "Winnings accumulated through rule-violating matches are forfeited immediately.",
      "Severe offenses permanently blacklist both the platform profile and associated BGMI ID.",
    ],
  },
  {
    id: "disputes",
    title: "15. Support, Disputes & Final Decision Policy",
    icon: Headphones,
    items: [
      "Match result or kill-count disputes must be raised within 30 minutes of scoreboard publication via Help & Support with screenshot/video evidence.",
      "Deposit or withdrawal inquiries require transaction ID, UTR, and timestamp screenshots.",
      "Tournament organizer decisions after evidence verification are final and binding across all Crimson Arena lobbies.",
    ],
  },
];

const Rules = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [openIds, setOpenIds] = useState(() =>
    RULE_SECTIONS.reduce((acc, s, idx) => {
      acc[s.id] = idx < 4;
      return acc;
    }, {})
  );

  const filteredSections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return RULE_SECTIONS;
    return RULE_SECTIONS.filter(
      (sec) =>
        sec.title.toLowerCase().includes(q) ||
        sec.items.some((item) => item.toLowerCase().includes(q))
    );
  }, [searchTerm]);

  const toggleSection = (id) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => {
    const next = {};
    RULE_SECTIONS.forEach((s) => {
      next[s.id] = true;
    });
    setOpenIds(next);
  };

  const collapseAll = () => {
    setOpenIds({});
  };

  return (
    <div className="ca-page-shell rules-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Scale size={14} /> TOURNAMENT CODE OF CONDUCT
          </span>
          <h1 className="ca-page-title">Rules & Regulations</h1>
          <p className="ca-page-subtitle">
            Complete player charter covering registration, custom rooms, fair play, prizes, and withdrawals.
          </p>
        </div>

        <div className="rules-header-actions">
          <button type="button" className="ca-btn-secondary" onClick={expandAll}>
            Expand All
          </button>
          <button type="button" className="ca-btn-secondary" onClick={collapseAll}>
            Collapse All
          </button>
        </div>
      </header>

      {/* Template Disclaimer */}
      <div className="rules-disclaimer">
        <Info size={18} />
        <div>
          <strong>Structured Platform Rule Templates:</strong> These policies serve as Crimson
          Arena's standard esports ruleset and remain subject to final tournament organizer/admin
          approval and individual lobby descriptions.
        </div>
      </div>

      {/* Search Bar */}
      <div className="rules-search-row">
        <div className="rules-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search rules (e.g. Room ID, emulator, UTR, refund, kills)..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search rules"
          />
        </div>
      </div>

      <div className="rules-layout">
        {/* Quick Jump Index */}
        <aside className="rules-index" aria-label="Quick section jump">
          <h3>Quick Jump Index</h3>
          <ul>
            {RULE_SECTIONS.map((sec) => (
              <li key={sec.id}>
                <a
                  href={`#rule-${sec.id}`}
                  onClick={() =>
                    setOpenIds((prev) => ({ ...prev, [sec.id]: true }))
                  }
                >
                  {sec.title}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        {/* Accordion Sections */}
        <div className="rules-sections">
          {filteredSections.length > 0 ? (
            filteredSections.map((sec) => {
              const Icon = sec.icon;
              const isOpen = searchTerm.trim() ? true : Boolean(openIds[sec.id]);
              return (
                <section
                  key={sec.id}
                  id={`rule-${sec.id}`}
                  className={`rule-card ${isOpen ? "is-open" : ""}`}
                >
                  <button
                    type="button"
                    className="rule-card-trigger"
                    onClick={() => toggleSection(sec.id)}
                    aria-expanded={isOpen}
                  >
                    <span className="rule-card-title-group">
                      <span className="rule-icon-box">
                        <Icon size={17} />
                      </span>
                      <span className="rule-card-title">{sec.title}</span>
                    </span>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>

                  {isOpen && (
                    <ul className="rule-card-list">
                      {sec.items.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          ) : (
            <div className="ca-empty-state">
              <div className="ca-empty-icon">
                <ShieldAlert size={24} />
              </div>
              <h3>No Matching Rule Clauses</h3>
              <p>Try a broader keyword or reset your rule search.</p>
              <button
                type="button"
                className="ca-btn-secondary"
                onClick={() => setSearchTerm("")}
              >
                Clear Search
              </button>
            </div>
          )}

          <div className="rules-support-footer">
            <div>
              <h3>Need Clarification or Dispute Review?</h3>
              <p>Submit match screenshots or UTR references directly through Support.</p>
            </div>
            <Link to="/help" className="ca-btn-primary">
              Contact Support
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Rules;
