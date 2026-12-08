import { lazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore, authActions } from './store/authStore'
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Orders = lazy(() => import('./pages/Orders'))
const OrderDetail = lazy(() => import('./pages/OrderDetail'))
const Earnings = lazy(() => import('./pages/Earnings'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Support = lazy(() => import('./pages/Support'))
const Settings = lazy(() => import('./pages/Settings'))
import BottomNav from './components/BottomNav'
import Sidebar from './components/Sidebar'
import RiderTopBar from './components/RiderTopBar'
const Profile = lazy(() => import('./pages/Profile'))
const PublicNotifications = lazy(() => import('./pages/PublicNotifications'))
import { ThemeProvider } from './store/themeStore.jsx'
import { applyUiMode } from '../../../shared/ui-mode.js'
import { installActionFeedbackViewport } from '../../../shared/actionFeedback.js'

function PrivateRoute({ children }) {
  const { rider, loading } = useAuthStore()
  if (loading) return <p className="p-6 text-gray-400 text-sm">Loading...</p>
  return rider ? children : <Navigate to="/login" />
}

/**
 * AppLayout wraps authenticated pages with the desktop sidebar (>=1024px)
 * and the mobile bottom navigation (<1024px). All pages share the same
 * features on both breakpoints — only the navigation arrangement differs.
 */
function AppLayout({ children }) {
  return (
    <div className="rider-app min-h-dvh">
      <Sidebar />
      <div className="rider-app-main min-h-dvh lg:pl-64">
        <RiderTopBar />
        {children}
      </div>
      <BottomNav />
    </div>
  )
}

export default function App() {
  const initAuth = authActions.initAuth

  useEffect(() => {
    initAuth()
    applyUiMode()
    return installActionFeedbackViewport()
  }, [])

  return (
    <ThemeProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Suspense fallback={<p className="p-6 text-gray-400 text-sm">Loading...</p>}>
          <Routes>
          {/* Public route - live notifications without login */}
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/notifications" element={<PublicNotifications />} />
          <Route path="/login" element={<Login />} />

          {/* Protected routes */}
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <AppLayout><Dashboard /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <PrivateRoute>
                <AppLayout><Orders /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/order/:id"
            element={
              <PrivateRoute>
                <AppLayout><OrderDetail /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/earnings"
            element={
              <PrivateRoute>
                <AppLayout><Earnings /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/wallet"
            element={<Navigate to="/earnings" replace />}
          />
          <Route
            path="/performance"
            element={<Navigate to="/earnings" replace />}
          />
          <Route
            path="/profile"
            element={
              <PrivateRoute>
                <AppLayout><Profile /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/notifications-page"
            element={
              <PrivateRoute>
                <AppLayout><Notifications /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/support"
            element={
              <PrivateRoute>
                <AppLayout><Support /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <PrivateRoute>
                <AppLayout><Settings /></AppLayout>
              </PrivateRoute>
            }
          />
          <Route path="/refer" element={<Navigate to="/earnings" replace />} />
          <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ThemeProvider>
  )
}
