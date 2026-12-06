import React, { Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Link,
  useLocation,
} from "react-router-dom";

import { LoadingProvider } from "./context/LoadingContext";
import { ToastProvider } from "./context/ToastContext";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";
import OfflineIndicator from "./components/OfflineIndicator";
import PWAInstallBanner from "./components/PWAInstallBanner";
import ErrorBoundary from "./components/ErrorBoundary";
import { getStoredSession } from "./utils/security";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";

import "./styles/appTheme.css";

const Tournaments = lazy(() => import("./pages/Tournaments"));
const TournamentDetails = lazy(() => import("./pages/TournamentDetails"));
const MyMatches = lazy(() => import("./pages/MyMatches"));
const LiveMatches = lazy(() => import("./pages/LiveMatches"));
const Profile = lazy(() => import("./pages/Profile"));
const Wallet = lazy(() => import("./pages/Wallet"));
const Deposit = lazy(() => import("./pages/Deposit"));
const DepositQR = lazy(() => import("./pages/DepositQR"));
const DepositHistory = lazy(() => import("./pages/DepositHistory"));
const Withdraw = lazy(() => import("./pages/Withdraw"));
const WithdrawHistory = lazy(() => import("./pages/WithdrawHistory"));
const BankDetails = lazy(() => import("./pages/BankDetails"));
const WinningHistory = lazy(() => import("./pages/WinningHistory"));
const Help = lazy(() => import("./pages/Help"));
const Rules = lazy(() => import("./pages/Rules"));
const Leaderboard = lazy(() => import("./pages/Leaderboard"));
const Notifications = lazy(() => import("./pages/Notifications"));

const PageSuspenseFallback = () => (
  <div className="ca-page-shell ca-route-loader" aria-busy="true" aria-label="Loading page">
    <div className="ca-skeleton" style={{ height: 68 }} />
    <div className="ca-skeleton" style={{ height: 220 }} />
  </div>
);

const MainLayout = ({ children }) => {
  const location = useLocation();

  const hideLayout =
    location.pathname === "/login" ||
    location.pathname === "/register" ||
    location.pathname === "/forgot-password";

  if (hideLayout) {
    return children;
  }

  return (
    <div className="app-root-esports">
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Link to="/" className="app-topbar-brand">
            <img
              src="/assets/bgmi-logo.png"
              alt="CRIMSON ARENA"
              className="app-topbar-logo-image"
            />
            <div className="app-topbar-brand-text">
              <span className="app-topbar-brand-title">
                CRIMSON <span>ARENA</span>
              </span>
              <span className="app-topbar-brand-sub">BGMI ESPORTS</span>
            </div>
          </Link>

          <Navbar variant="top-menu" />
        </div>
      </header>

      <OfflineIndicator />

      <main className="app-main-esports">
        <Suspense fallback={<PageSuspenseFallback />}>{children}</Suspense>
      </main>

      <PWAInstallBanner />
      <Navbar variant="bottom-tabs" />
      <Footer />
    </div>
  );
};

const PublicOrProtectedRules = () => {
  const session = getStoredSession();
  if (session) {
    return (
      <MainLayout>
        <Rules />
      </MainLayout>
    );
  }
  return (
    <div className="app-root-esports">
      <header className="app-topbar">
        <div className="app-topbar-inner">
          <Link to="/login" className="app-topbar-brand">
            <img
              src="/assets/bgmi-logo.png"
              alt="CRIMSON ARENA"
              className="app-topbar-logo-image"
            />
            <div className="app-topbar-brand-text">
              <span className="app-topbar-brand-title">
                CRIMSON <span>ARENA</span>
              </span>
              <span className="app-topbar-brand-sub">BGMI ESPORTS</span>
            </div>
          </Link>
          <Link to="/login" className="ca-btn-primary">
            Player Sign In
          </Link>
        </div>
      </header>
      <main className="app-main-esports">
        <Suspense fallback={<PageSuspenseFallback />}>
          <Rules />
        </Suspense>
      </main>
    </div>
  );
};

const NotFoundFallback = () => {
  const session = getStoredSession();
  const content = (
    <div className="ca-page-shell" style={{ paddingTop: 24, paddingBottom: 32 }}>
      <div className="ca-empty-state">
        <h2>Page Not Found</h2>
        <p>The page you requested does not exist in CRIMSON ARENA.</p>
        <Link to={session ? "/" : "/login"} className="ca-btn-primary">
          {session ? "Back to Arena Home" : "Go to Sign In"}
        </Link>
      </div>
    </div>
  );

  if (session) {
    return <MainLayout>{content}</MainLayout>;
  }

  return <div className="app-root-esports">{content}</div>;
};

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <Router>
          <ToastProvider>
            <LoadingProvider>
              <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/rules" element={<PublicOrProtectedRules />} />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Home />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/tournaments"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Tournaments />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/tournaments/:id"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <TournamentDetails />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/my-matches"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <MyMatches />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/live-matches"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <LiveMatches />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/leaderboard"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Leaderboard />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/notifications"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Notifications />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/winning-history"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <WinningHistory />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/wallet"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Wallet />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/deposit-history"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <DepositHistory />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/withdraw-history"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <WithdrawHistory />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/deposit"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Deposit />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/deposit/qr"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <DepositQR />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/withdraw"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Withdraw />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/bank-details"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <BankDetails />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Profile />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/help"
                element={
                  <ProtectedRoute>
                    <MainLayout>
                      <Help />
                    </MainLayout>
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<NotFoundFallback />} />
            </Routes>
            </LoadingProvider>
          </ToastProvider>
        </Router>
      </ErrorBoundary>
    </MotionConfig>
  );
}

export default App;
