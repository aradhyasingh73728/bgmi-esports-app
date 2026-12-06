import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { PlusCircle, ArrowRight, ShieldCheck, Receipt } from "lucide-react";
import { useToast } from "../context/ToastContext";
import { getStoredSession, clearStoredSession } from "../utils/security";
import "./Deposit.css";

const AMOUNTS = [50, 100, 200, 300, 400, 500, 1000, 5000];

export default function Deposit() {
  const [selected, setSelected] = useState(null);
  const navigate = useNavigate();
  const toast = useToast();

  const handleProceed = () => {
    const session = getStoredSession();
    if (!session) {
      toast.warning("Please sign in to deposit funds.");
      clearStoredSession();
      navigate("/login", { replace: true });
      return;
    }

    if (!selected) {
      toast.warning("Please select an amount to deposit.");
      return;
    }

    navigate("/deposit/qr", {
      state: { amount: selected },
    });
  };

  return (
    <div className="ca-page-shell deposit-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <PlusCircle size={14} /> WALLET TOP-UP
          </span>
          <h1 className="ca-page-title">Add Funds</h1>
          <p className="ca-page-subtitle">
            Select a preset deposit slab to generate your verified UPI payment QR code.
          </p>
        </div>

        <Link to="/deposit-history" className="ca-btn-secondary">
          <Receipt size={15} />
          <span>Deposit History</span>
        </Link>
      </header>

      <section className="deposit-card">
        <div className="deposit-card-top">
          <h2>Choose Deposit Amount</h2>
          <span className="ca-mono deposit-selected-badge">
            {selected ? `Selected: ₹${selected.toLocaleString("en-IN")}` : "No amount selected"}
          </span>
        </div>

        <div className="amount-grid">
          {AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              className={`amount-btn ca-mono ${selected === amt ? "active" : ""}`}
              onClick={() => setSelected(amt)}
            >
              ₹{amt.toLocaleString("en-IN")}
            </button>
          ))}
        </div>

        <div className="deposit-security-note">
          <ShieldCheck size={16} />
          <span>
            After scanning the UPI QR, submit your exact 12-digit UTR number on the next screen for verification.
          </span>
        </div>

        <button
          type="button"
          className="ca-btn-primary deposit-action"
          disabled={!selected}
          onClick={handleProceed}
        >
          <span>Proceed to UPI QR Payment</span>
          <ArrowRight size={16} />
        </button>
      </section>
    </div>
  );
}