import { NavLink, Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  Home,
  Trophy,
  Crosshair,
  Radio,
  Wallet,
  User,
  HelpCircle,
  Menu,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  History,
  Award,
  Bell,
  ShieldCheck,
  LogOut,
  BarChart3,
} from "lucide-react";

import NotificationBell from "./NotificationBell";
import { clearStoredSession } from "../utils/security";
import "./Navbar.css";

const Navbar = ({ variant = "bottom-tabs" }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  const goTo = (path) => {
    setOpen(false);
    navigate(path);
  };

  const handleLogout = () => {
    setOpen(false);
    clearStoredSession();
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  if (variant === "top-menu") {
    const desktopLinks = [
      { to: "/", label: "Arena", end: true },
      { to: "/tournaments", label: "Tournaments" },
      { to: "/my-matches", label: "My Matches" },
      { to: "/live-matches", label: "Live" },
      { to: "/leaderboard", label: "Rankings" },
      { to: "/rules", label: "Rules" },
    ];

    return (
      <div className="nav-top-shell">
        <nav className="nav-desktop-links" aria-label="Primary navigation">
          {desktopLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end || false}
              className={({ isActive }) =>
                `nav-desktop-link ${isActive ? "active" : ""}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="top-menu-actions">
          <Link to="/wallet" className="top-wallet-link" title="Wallet">
            <Wallet size={16} />
            <span>Wallet</span>
          </Link>

          <Link to="/profile" className="top-profile-link" title="Profile" aria-label="Profile">
            <User size={17} />
          </Link>

          <div className="top-menu-notification">
            <NotificationBell />
          </div>

          <div className="menu-wrapper" ref={menuRef}>
            <button
              type="button"
              className={`menu-btn ${open ? "menu-btn-open" : ""}`}
              aria-label="Toggle menu"
              aria-expanded={open}
              aria-haspopup="true"
              onClick={() => setOpen((previous) => !previous)}
            >
              {open ? <X size={18} /> : <Menu size={18} />}
            </button>

            {open && (
              <div className="menu-dropdown">
                <div className="menu-dropdown-heading">ARENA & COMPETE</div>

                <button type="button" onClick={() => goTo("/tournaments")}>
                  <Trophy size={16} className="menu-item-icon" />
                  <span>All Tournaments</span>
                </button>

                <button type="button" onClick={() => goTo("/live-matches")}>
                  <Radio size={16} className="menu-item-icon" />
                  <span>Live Matches & Results</span>
                </button>

                <button type="button" onClick={() => goTo("/leaderboard")}>
                  <BarChart3 size={16} className="menu-item-icon" />
                  <span>Leaderboard</span>
                </button>

                <button type="button" onClick={() => goTo("/rules")}>
                  <ShieldCheck size={16} className="menu-item-icon" />
                  <span>Rules & Fair Play</span>
                </button>

                <button type="button" onClick={() => goTo("/notifications")}>
                  <Bell size={16} className="menu-item-icon" />
                  <span>All Notifications</span>
                </button>

                <div className="menu-divider" />
                <div className="menu-dropdown-heading">WALLET & BANKING</div>

                <button type="button" onClick={() => goTo("/wallet")}>
                  <Wallet size={16} className="menu-item-icon" />
                  <span>Wallet Overview</span>
                </button>

                <button type="button" onClick={() => goTo("/deposit")}>
                  <ArrowDownLeft size={16} className="menu-item-icon" />
                  <span>Deposit Funds</span>
                </button>

                <button type="button" onClick={() => goTo("/withdraw")}>
                  <ArrowUpRight size={16} className="menu-item-icon" />
                  <span>Withdraw Winnings</span>
                </button>

                <button type="button" onClick={() => goTo("/bank-details")}>
                  <Landmark size={16} className="menu-item-icon" />
                  <span>Bank Details</span>
                </button>

                <button type="button" onClick={() => goTo("/winning-history")}>
                  <Award size={16} className="menu-item-icon" />
                  <span>Winning History</span>
                </button>

                <button type="button" onClick={() => goTo("/deposit-history")}>
                  <History size={16} className="menu-item-icon" />
                  <span>Deposit History</span>
                </button>

                <button type="button" onClick={() => goTo("/withdraw-history")}>
                  <History size={16} className="menu-item-icon" />
                  <span>Withdraw History</span>
                </button>

                <div className="menu-divider" />

                <button type="button" onClick={() => goTo("/help")}>
                  <HelpCircle size={16} className="menu-item-icon" />
                  <span>Support Center</span>
                </button>

                <button
                  type="button"
                  className="menu-logout"
                  onClick={handleLogout}
                >
                  <LogOut size={16} className="menu-item-icon" />
                  <span>Logout</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const tabs = [
    { path: "/", label: "Arena", Icon: Home, end: true },
    { path: "/tournaments", label: "Tourneys", Icon: Trophy },
    { path: "/my-matches", label: "Matches", Icon: Crosshair },
    { path: "/wallet", label: "Wallet", Icon: Wallet },
    { path: "/profile", label: "Profile", Icon: User },
  ];

  return (
    <nav className="nav-bottom" aria-label="Mobile bottom navigation">
      {tabs.map(({ path, label, Icon, end }) => (
        <NavLink
          key={path}
          to={path}
          end={end || false}
          className={({ isActive }) =>
            `nav-tab ${isActive ? "nav-tab-active" : ""}`
          }
        >
          <Icon size={18} className="nav-tab-icon" />
          <span className="nav-tab-label">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
};

export default Navbar;
