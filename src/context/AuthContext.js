// src/context/AuthContext.js
import React, { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('bgmi_user');
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch {
      try {
        localStorage.removeItem('bgmi_user');
      } catch {
        // Ignore storage errors
      }
    }
    setLoading(false);
  }, []);

  const login = (userData) => {
    try {
      localStorage.setItem('bgmi_user', JSON.stringify(userData));
    } catch {
      // Ignore storage errors
    }
    setUser(userData);
  };

  const logout = () => {
    try {
      localStorage.removeItem('bgmi_user');
    } catch {
      // Ignore storage errors
    }
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
