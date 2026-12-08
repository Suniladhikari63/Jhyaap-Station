import { createContext, useContext, useState, useEffect } from 'react';
import { sessionManager } from '@/lib/sessionManager';
import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

const AuthContext = createContext(null);

function getAccessTokenExpiration(token) {
  const payload = token.split('.')[1];
  if (!payload) throw new Error('The backend returned an invalid admin access token.');

  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(window.atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    if (!Number.isFinite(claims.exp)) throw new Error('Missing expiration');
    return new Date(claims.exp * 1000);
  } catch {
    throw new Error('The backend returned an invalid admin access token.');
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    // Check for existing session on mount
    const session = sessionManager.getSession();
    if (session) {
      setUser(sessionManager.getUserData());
      setIsAuthenticated(true);
    }
    setLoading(false);

    // Listen for session changes
    const unsubscribe = sessionManager.addListener((session) => {
      if (session) {
        setUser(sessionManager.getUserData());
        setIsAuthenticated(true);
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    });

    return unsubscribe;
  }, []);

  const login = async (credentials) => {
    try {
      const response = await fetchWithTimeout(`${API_BASE}/api/v1/auth/admin-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return { success: false, error: body.detail || 'Invalid admin email or password.' };
      if (!body.access_token) return { success: false, error: 'The backend did not return an admin access token.' };
      const accessTokenExpiresAt = getAccessTokenExpiration(body.access_token);
      if (accessTokenExpiresAt.getTime() <= Date.now()) {
        return { success: false, error: 'The backend returned an expired admin access token. Try again.' };
      }
      const admin = body.admin;
      const userData = {
        id: admin.id,
        role: admin.role || 'admin',
        name: admin.name || admin.email,
        email: admin.email,
        phone: admin.phone_number || '',
      };
      localStorage.setItem('nightowl_admin_token', body.access_token);
      sessionManager.createSession(userData, accessTokenExpiresAt);
      return { success: true, user: userData };
    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        error: error.message?.includes('access token') || error.message?.includes('timed out')
          ? error.message
          : 'Unable to connect to the backend.',
      };
    }
  };

  const logout = () => {
    sessionManager.destroySession();
    localStorage.removeItem('nightowl_admin_token');
    setUser(null);
    setIsAuthenticated(false);
  };

  const updateActivity = () => {
    sessionManager.updateActivity();
  };

  const value = {
    user,
    loading,
    isAuthenticated,
    login,
    logout,
    updateActivity,
    hasRole: (role) => sessionManager.hasRole(role),
    getUserRole: () => sessionManager.getUserRole()
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
