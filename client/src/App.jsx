import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Toast from './components/ui/Toast';
import ErrorBoundary from './components/ui/ErrorBoundary';
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SignupPage = lazy(() => import('./pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const TwoFactorPage = lazy(() => import('./pages/TwoFactorPage'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const BrandKits = lazy(() => import('./pages/BrandKits'));
const BrandKitEditor = lazy(() => import('./pages/BrandKitEditor'));
const Assets = lazy(() => import('./pages/Assets'));
const CardEditor = lazy(() => import('./pages/CardEditor'));
const LetterheadEditor = lazy(() => import('./pages/LetterheadEditor'));
const LetterheadCanvasEditor = lazy(() => import('./pages/LetterheadCanvasEditor'));
const InvoiceEditor = lazy(() => import('./pages/InvoiceEditor'));
const OrgDashboard = lazy(() => import('./pages/OrgDashboard'));
const HRDocuments = lazy(() => import('./pages/HRDocuments'));
const QuotationEditor = lazy(() => import('./pages/QuotationEditor'));
const DeliveryChallanEditor = lazy(() => import('./pages/DeliveryChallanEditor'));
const PurchaseOrderEditor = lazy(() => import('./pages/PurchaseOrderEditor'));
const Inventory = lazy(() => import('./pages/Inventory'));
const CRM = lazy(() => import('./pages/CRM'));
const Workflows = lazy(() => import('./pages/Workflows'));
const OrganizationInvite = lazy(() => import('./pages/OrganizationInvite'));
const Reports = lazy(() => import('./pages/Reports'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const SeoToolsPage = lazy(() => import('./pages/SeoToolsPage'));

function ProtectedRoute({ children, requireVerified = false }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Loading…</div>;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user, loading, toast, dismissToast } = useAuth();
  const { pathname } = useLocation();

  useEffect(() => {
    const publicMarketing = !user && (pathname === '/' || pathname.startsWith('/tools/'));
    const robots = document.head.querySelector('meta[name="robots"]');
    if (!publicMarketing && robots) robots.setAttribute('content', 'noindex,nofollow');
  }, [pathname]);

  if (loading) return <div className="loading">Loading…</div>;

  return (
    <>
      {/* Global toast notifications */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          duration={toast.duration}
          onClose={dismissToast}
        />
      )}

      <ErrorBoundary>
        <AnimatePresence mode="wait">
          <Suspense fallback={<div className="loading" role="status">Loading…</div>}>
          <Routes>
          {/* Public auth routes */}
          <Route path="/tools/:tool" element={<SeoToolsPage />} />
          <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
          <Route path="/signup" element={<PublicRoute><SignupPage /></PublicRoute>} />
          <Route path="/forgot-password" element={<PublicRoute><ForgotPasswordPage /></PublicRoute>} />
          <Route path="/reset-password/:token" element={<PublicRoute><ResetPasswordPage /></PublicRoute>} />
          <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
          <Route path="/2fa" element={<TwoFactorPage />} />
          <Route path="/org-invite/:token" element={<ProtectedRoute><OrganizationInvite /></ProtectedRoute>} />

          {/* Protected app routes */}
          <Route path="/" element={user ? <ProtectedRoute><Layout /></ProtectedRoute> : <LandingPage />}>
            <Route index element={<Dashboard />} />
            <Route path="brandkits" element={<BrandKits />} />
            <Route path="brandkits/new" element={<BrandKitEditor />} />
            <Route path="brandkits/:id" element={<BrandKitEditor />} />
            <Route path="assets" element={<Assets />} />
            <Route path="assets/card/new" element={<CardEditor />} />
            <Route path="assets/card/:id" element={<CardEditor />} />
            <Route path="editor/letterhead" element={<LetterheadCanvasEditor />} />
            <Route path="editor/letterhead/:id" element={<LetterheadCanvasEditor />} />
            <Route path="assets/letterhead/new" element={<LetterheadEditor />} />
            <Route path="assets/letterhead/:id" element={<LetterheadEditor />} />
            <Route path="assets/invoice/new" element={<InvoiceEditor />} />
            <Route path="assets/invoice/:id" element={<InvoiceEditor />} />
            <Route path="assets/quotation/new" element={<QuotationEditor />} />
            <Route path="assets/quotation/:id" element={<QuotationEditor />} />
            <Route path="assets/sales-order/:id" element={<QuotationEditor />} />
            <Route path="assets/delivery-challan/new" element={<DeliveryChallanEditor />} />
            <Route path="assets/delivery-challan/:id" element={<DeliveryChallanEditor />} />
            <Route path="assets/purchase-order/new" element={<PurchaseOrderEditor />} />
            <Route path="assets/purchase-order/:id" element={<PurchaseOrderEditor />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="crm" element={<CRM />} />
            <Route path="workflows" element={<Workflows />} />
            <Route path="reports" element={<Reports />} />
            <Route path="hr-documents" element={<HRDocuments />} />
            <Route path="org" element={<OrgDashboard />} />
          </Route>
          </Routes>
          </Suspense>
        </AnimatePresence>
      </ErrorBoundary>
    </>
  );
}

