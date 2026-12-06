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
