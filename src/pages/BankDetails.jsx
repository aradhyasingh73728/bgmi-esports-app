import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  Landmark,
  User,
  Hash,
  Smartphone,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Info,
  ArrowLeft,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../supabaseClient";
import {
  getStoredSession,
  getAuthToken,
  clearStoredSession,
  validateBankAccount,
  validateIfsc,
} from "../utils/security";
import "./BankDetails.css";

const USER_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5001"
    : "https://user-register-server-5001.onrender.com";

const BankDetails = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const [notice, setNotice] = useState({
    show: false,
    type: "success",
    title: "",
    message: "",
  });

  const [bankData, setBankData] = useState({
    account_holder: "",
    account_number: "",
    bank_name: "",
    upi_id: "",
    ifsc_code: "",
  });

  const [userId, setUserId] = useState("");
  const [realProfileName, setRealProfileName] = useState("");

  const showNotice = (type, title, message) => {
    setNotice({ show: true, type, title, message });
  };

  const closeNotice = () => {
    setNotice((prev) => ({ ...prev, show: false }));
  };

  useEffect(() => {
    const initBankDetails = async () => {
      try {
        const user = getStoredSession();
        if (!user?.profile_id) {
          clearStoredSession();
          navigate("/login", { replace: true });
          return;
        }

        setUserId(user.profile_id);

        if (isSupabaseConfigured) {
          const { data: profile } = await supabase
            .from("registeruser")
            .select("username, profile_id")
            .eq("profile_id", user.profile_id)
            .maybeSingle();

          const finalName =
            profile?.username?.trim() ||
            user?.username?.trim() ||
            user?.name?.trim() ||
            "Player";

          setRealProfileName(finalName);

          const { data: existing, error } = await supabase
            .from("user_bank_details")
            .select("*")
            .eq("user_id", user.profile_id)
            .maybeSingle();

          if (!error && existing) {
            setBankData({
              account_holder: existing.account_holder || "",
              account_number: existing.account_number || "",
              bank_name: existing.bank_name || "",
              upi_id: existing.upi_id || "",
              ifsc_code: existing.ifsc_code || "",
            });
            setSuccess(existing.is_verified === true);
          }
        } else {
          let finalName =
            user?.username?.trim() || user?.name?.trim() || "Player";
          const token = getAuthToken();
          if (token) {
            try {
              const res = await fetch(`${USER_API}/api/my-profile`, {
                headers: { Authorization: `Bearer ${token}` },
              });
              const json = await res.json().catch(() => ({}));
              if (res.ok && json?.user?.username) {
                finalName = json.user.username.trim();
              }
            } catch {
              // ignore fallback error
            }
          }
          setRealProfileName(finalName);
        }
      } catch {
        // fail gracefully
      }
    };

    initBankDetails();
  }, [navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!isSupabaseConfigured) {
      showNotice(
        "error",
        "Database Keys Required",
        "Direct Bank Details storage requires REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in your .env file."
      );
      return;
    }

    if (!userId) {
      showNotice(
        "error",
        "Session Missing",
        "Your account session could not be verified. Please sign in again."
      );
      return;
    }

    if (success) {
      showNotice(
        "info",
        "Already Verified",
        "Your bank details are already verified. You can continue to the withdrawal page."
      );
      return;
    }

    const cleanAccountHolder = bankData.account_holder.trim();
    const cleanAccountNumber = bankData.account_number.trim();
    const cleanBankName = bankData.bank_name.trim();
    const cleanUpi = bankData.upi_id.trim() ? bankData.upi_id.trim() : null;
    const cleanIfsc = bankData.ifsc_code.trim().toUpperCase();

    if (
      !cleanAccountHolder ||
      !cleanAccountNumber ||
      !cleanBankName ||
      !cleanIfsc
    ) {
      showNotice(
        "error",
        "Missing Information",
        "Please complete all required bank details before submitting."
      );
      return;
    }

    if (!validateBankAccount(cleanAccountNumber)) {
      showNotice(
        "error",
        "Invalid Account Number",
        "Please enter a valid 9 to 18 digit bank account number."
      );
      return;
    }

    if (!validateIfsc(cleanIfsc)) {
      showNotice(
        "error",
        "Invalid IFSC Code",
        "Please enter a valid 11-character IFSC code (e.g., SBIN0001234)."
      );
      return;
    }

    setLoading(true);

    try {
      const profileName = realProfileName?.trim() || "Player";
      const firstName = cleanAccountHolder.split(" ")[0] || "";
      const searchTags = [cleanBankName, firstName, profileName].filter(Boolean);

      const payload = {
        user_id: userId,
        profile_name: profileName,
        account_holder: cleanAccountHolder,
        account_number: cleanAccountNumber,
        bank_name: cleanBankName,
        upi_id: cleanUpi,
        ifsc_code: cleanIfsc,
        is_active: true,
        is_verified: true,
        search_tags: searchTags,
      };

      const { data: existing, error: existErr } = await supabase
        .from("user_bank_details")
        .select("id, is_verified")
        .eq("user_id", userId)
        .maybeSingle();

      if (existErr) throw new Error(existErr.message);

      if (existing?.is_verified === true) {
        setSuccess(true);
        showNotice(
          "info",
          "Already Verified",
          "Your bank details are already verified. You can proceed to withdrawals."
        );
        return;
      }

      const result = existing?.id
        ? await supabase
            .from("user_bank_details")
            .update(payload)
            .eq("user_id", userId)
            .select()
            .maybeSingle()
        : await supabase
            .from("user_bank_details")
            .insert([payload])
            .select()
            .maybeSingle();

      if (result.error) throw new Error(result.error.message);
      if (!result.data) {
        throw new Error("Bank details could not be saved. Please try again.");
      }

      setSuccess(true);
      showNotice(
        "success",
        "Bank Details Saved!",
        "Your bank details have been verified. You can now submit withdrawal requests."
      );
    } catch (error) {
      showNotice(
        "error",
        "Submission Failed",
        error.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleNoticeAction = () => {
    const isSuccess = notice.type === "success" || notice.type === "info";
    closeNotice();
    if (isSuccess && success) {
      navigate("/withdraw");
    }
  };

  return (
    <div className="ca-page-shell bank-container">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Landmark size={14} /> PAYOUT BENEFICIARY
          </span>
          <h1 className="ca-page-title">Bank Details</h1>
          <p className="ca-page-subtitle">
            Profile: <strong>{realProfileName || "Loading..."}</strong> ·{" "}
            <span className="ca-mono">ID: {userId || "..."}</span>
          </p>
        </div>

        <Link to="/withdraw" className="ca-btn-secondary">
          <ArrowLeft size={15} />
          <span>Back to Withdraw</span>
        </Link>
      </header>

      <section className="bank-card">
        {!isSupabaseConfigured && (
          <div className="bank-config-banner" role="alert">
            <AlertCircle size={18} />
            <span>
              Supabase client keys (<code>REACT_APP_SUPABASE_URL</code> &amp;{" "}
              <code>REACT_APP_SUPABASE_ANON_KEY</code>) are missing in <code>.env</code>.
              Add them to read and save bank details directly.
            </span>
          </div>
        )}

        {success && (
          <div className="bank-verified-banner">
            <CheckCircle2 size={18} />
            <span>
              Beneficiary bank details are verified and active for withdrawals.
            </span>
          </div>
        )}

        <form className="bank-form" onSubmit={handleSubmit}>
          <div className="bank-form-group">
            <label htmlFor="bank-holder">
              <User size={14} />
              <span>Account Holder Name</span>
            </label>
            <input
              id="bank-holder"
              type="text"
              value={bankData.account_holder}
              onChange={(e) =>
                setBankData({ ...bankData, account_holder: e.target.value })
              }
              className="bank-form-input"
              placeholder="Full name as per bank passbook"
              required={!success}
              disabled={success || loading}
            />
          </div>

          <div className="bank-form-group">
            <label htmlFor="bank-account">
              <Hash size={14} />
              <span>Account Number</span>
            </label>
            <input
              id="bank-account"
              type="text"
              inputMode="numeric"
              value={bankData.account_number}
              onChange={(e) =>
                setBankData({
                  ...bankData,
                  account_number: e.target.value.replace(/[^0-9]/g, ""),
                })
              }
              className="bank-form-input ca-mono"
              placeholder="9 to 18 digit account number"
              maxLength={18}
              required={!success}
              disabled={success || loading}
            />
          </div>

          <div className="bank-form-grid">
            <div className="bank-form-group">
              <label htmlFor="bank-name">
                <Landmark size={14} />
                <span>Bank Name</span>
              </label>
              <select
                id="bank-name"
                value={bankData.bank_name}
                onChange={(e) =>
                  setBankData({ ...bankData, bank_name: e.target.value })
                }
                className="bank-form-input"
                required={!success}
                disabled={success || loading}
              >
                <option value="">Select Bank</option>
                <option value="SBI">SBI</option>
                <option value="HDFC">HDFC</option>
                <option value="ICICI">ICICI</option>
                <option value="Axis Bank">Axis Bank</option>
                <option value="PNB">PNB</option>
                <option value="Bank of Baroda">Bank of Baroda</option>
              </select>
            </div>

            <div className="bank-form-group">
              <label htmlFor="bank-ifsc">
                <KeyRound size={14} />
                <span>IFSC Code</span>
              </label>
              <input
                id="bank-ifsc"
                type="text"
                value={bankData.ifsc_code}
                onChange={(e) =>
                  setBankData({
                    ...bankData,
                    ifsc_code: e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, ""),
                  })
                }
                className="bank-form-input ca-mono"
                placeholder="SBIN0001234"
                maxLength={11}
                required={!success}
                disabled={success || loading}
              />
            </div>
          </div>

          <div className="bank-form-group">
            <label htmlFor="bank-upi">
              <Smartphone size={14} />
              <span>UPI ID (Optional)</span>
            </label>
            <input
              id="bank-upi"
              type="text"
              value={bankData.upi_id}
              onChange={(e) =>
                setBankData({ ...bankData, upi_id: e.target.value })
              }
              className="bank-form-input"
              placeholder="username@upi"
              disabled={success || loading}
            />
          </div>

          <button
            type="submit"
            className="ca-btn-primary bank-submit-btn"
            disabled={success || loading}
          >
            {loading
              ? "Saving Details..."
              : success
              ? "Bank Details Verified"
              : "Save Bank Details"}
          </button>
        </form>
      </section>

      {notice.show && (
        <div className="bank-notice-overlay" onClick={closeNotice}>
          <div
            className={`bank-notice-box ${notice.type}`}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="bank-notice-title"
          >
            <div className="bank-notice-icon">
              {notice.type === "success" ? (
                <CheckCircle2 size={28} />
              ) : notice.type === "error" ? (
                <AlertCircle size={28} />
              ) : (
                <Info size={28} />
              )}
            </div>
            <h2 id="bank-notice-title">{notice.title}</h2>
            <p>{notice.message}</p>
            <button
              type="button"
              className="ca-btn-primary bank-notice-button"
              onClick={handleNoticeAction}
            >
              {notice.type === "success" || (notice.type === "info" && success)
                ? "Continue to Withdraw"
                : "Got It"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default BankDetails;
