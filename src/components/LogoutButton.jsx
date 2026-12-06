import React from "react";
import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { clearStoredSession } from "../utils/security";
import "./LogoutButton.css";

const LogoutButton = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    clearStoredSession();
    navigate("/login", { replace: true });
  };

  return (
    <button type="button" className="logout-btn" onClick={handleLogout}>
      <LogOut size={16} />
      <span>Logout</span>
    </button>
  );
};

export default LogoutButton;
