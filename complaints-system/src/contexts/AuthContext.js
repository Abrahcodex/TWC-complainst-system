import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext();

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userType, setUserType] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const normalizeUser = (u) => {
      if (!u) return null;
      const role =
        u.role === 'HR' ? 'hr' : u.role === 'STAFF' ? 'staff' : (u.role || '').toString().toLowerCase();
      return { ...u, role };
    };

    (async () => {
      try {
        const data = await authService.getCurrentUser();
        const user = normalizeUser(data?.user);
        if (!active) return;
        if (user) {
          setCurrentUser(user);
          setUserType(user.role);
        } else {
          setCurrentUser(null);
          setUserType(null);
        }
      } catch {
        if (!active) return;
        setCurrentUser(null);
        setUserType(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = (user, type) => {
    setCurrentUser(user);
    setUserType(type);
  };

  const logout = () => {
    authService.logout().catch(() => {});
    setCurrentUser(null);
    setUserType(null);
  };

  const value = {
    currentUser,
    userType,
    login,
    logout,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
