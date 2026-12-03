import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api';

const AuthContext = createContext(null);

function isJwtValid(token) {
  if (!token || typeof token !== 'string') return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(base64);
    const payload = JSON.parse(json);
    if (!payload.exp) return false;
    // Valid if more than 60s left before expiry
    return payload.exp * 1000 > Date.now() + 60000;
  } catch {
    return false;
  }
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    const saved = localStorage.getItem('campus_token');
    return isJwtValid(saved) ? saved : null;
  });

  const [staff, setStaff] = useState(() => {
    try {
      const savedToken = localStorage.getItem('campus_token');
      if (!isJwtValid(savedToken)) return null;
      const saved = localStorage.getItem('campus_staff');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [permissions, setPermissions] = useState(() => {
    try {
      const savedToken = localStorage.getItem('campus_token');
      if (!isJwtValid(savedToken)) return null;
      const saved = localStorage.getItem('campus_perms');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [demoAccounts, setDemoAccounts] = useState([]);
  const [signedOut, setSignedOut] = useState(false);

  const loginWithPayroll = useCallback(async (identifier, password) => {
    try {
      const res = await apiClient.post('/auth/login', {
        identifier,
        password: password || 'campus123'
      });

      if (res.data?.success) {
        setToken(res.data.token);
        setStaff(res.data.staff);
        setPermissions(res.data.permissions);
        setSignedOut(false);

        localStorage.setItem('campus_token', res.data.token);
        localStorage.setItem('campus_staff', JSON.stringify(res.data.staff));
        localStorage.setItem('campus_perms', JSON.stringify(res.data.permissions));
        return { success: true };
      }
      return { success: false, error: res.data?.error || 'Authentication failed' };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Authentication error. Please check credentials.'
      };
    }
  }, []);

  // Load demo accounts & auto-authenticate default persona if no valid token exists (unless explicitly signed out)
  useEffect(() => {
    let active = true;

    const bootstrap = async () => {
      try {
        const res = await apiClient.get('/auth/demo-accounts');
        if (active && res.data?.success && Array.isArray(res.data.accounts)) {
          setDemoAccounts(res.data.accounts);
        }
      } catch (err) {
        console.warn('Demo accounts fetch warning:', err.message);
      }

      const currentSaved = localStorage.getItem('campus_token');
      if (!isJwtValid(currentSaved) && !signedOut) {
        localStorage.removeItem('campus_token');
        await loginWithPayroll('PAY-1001', 'campus123');
      }
    };

    bootstrap();
    return () => {
      active = false;
    };
  }, [loginWithPayroll, signedOut]);

  // Listen for 401 expiry events from apiClient
  useEffect(() => {
    const handleExpired = () => {
      setToken(null);
      setStaff(null);
      setPermissions(null);
      localStorage.removeItem('campus_token');
      localStorage.removeItem('campus_staff');
      localStorage.removeItem('campus_perms');
      setSignedOut(true);
    };

    window.addEventListener('campus:auth-expired', handleExpired);
    return () => window.removeEventListener('campus:auth-expired', handleExpired);
  }, []);

  const switchPersona = async (payrollNumber) => {
    return await loginWithPayroll(payrollNumber, 'campus123');
  };

  const logout = () => {
    setStaff(null);
    setToken(null);
    setPermissions(null);
    setSignedOut(true);
    localStorage.removeItem('campus_token');
    localStorage.removeItem('campus_staff');
    localStorage.removeItem('campus_perms');
  };

  const updateStatus = async (newStatus) => {
    try {
      const res = await apiClient.post('/staff/status', { status: newStatus });
      if (res.data?.success) {
        const updated = { ...staff, status: newStatus };
        setStaff(updated);
        localStorage.setItem('campus_staff', JSON.stringify(updated));
      }
    } catch (err) {
      console.error('Failed to update presence status', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        staff,
        token,
        permissions,
        demoAccounts,
        signedOut,
        loading: false,
        loginWithPayroll,
        switchPersona,
        logout,
        updateStatus,
        setStaff
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
