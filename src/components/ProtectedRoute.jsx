import React from "react";
import { Navigate } from "react-router-dom";
import { getStoredSession } from "../utils/security";

const ProtectedRoute = ({ children, redirectPath = "/login" }) => {
  const session = getStoredSession();

  if (!session) {
    return <Navigate to={redirectPath} replace />;
  }

  return children;
};

export default ProtectedRoute;