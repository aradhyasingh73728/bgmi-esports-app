import React from "react";
import { Link } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import "./Footer.css";

const Footer = () => {
  return (
    <footer className="footer-root">
      <div className="footer-inner">
        <div className="footer-brand-block">
          <div className="footer-brand-title">
            <ShieldCheck size={16} className="footer-brand-icon" />
            <span>CRIMSON ARENA</span>
          </div>
          <p className="footer-subtext">
            Independent competitive BGMI tournament platform. Not affiliated with KRAFTON, Inc.
          </p>
        </div>

        <nav className="footer-links" aria-label="Footer navigation">
          <Link to="/tournaments">Tournaments</Link>
          <Link to="/leaderboard">Leaderboard</Link>
          <Link to="/rules">Rules & Fair Play</Link>
          <Link to="/help">Support</Link>
        </nav>

        <span className="footer-copy">
          © {new Date().getFullYear()} CRIMSON ARENA
        </span>
      </div>
    </footer>
  );
};

export default Footer;
