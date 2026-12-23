import { useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { useNavigate, usePathname } from './lib/router.ts';
import { AdminPortal } from './pages/AdminPortal.tsx';
import { AssistantPage } from './pages/AssistantPage.tsx';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './pages/AuthPages.tsx';
import { ContactsPage } from './pages/ContactsPage.tsx';
import { EvidenceVaultPage } from './pages/EvidenceVaultPage.tsx';
import { FakeCallPage } from './pages/FakeCallPage.tsx';
import { GuardianViewPage } from './pages/GuardianViewPage.tsx';
import { JourneysPage } from './pages/JourneysPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import {
  AboutPage,
  ContactPage,
  FeaturesPage,
  HowItWorksPage,
  LegalPage,
  PublicGuidelinesPage,
} from './pages/PublicInfoPages.tsx';
import { CommunityMapPage, ReportAreaPage } from './pages/ReportsAndMapPages.tsx';
import { SafeRoutesPage } from './pages/SafeRoutesPage.tsx';
import { SosPage } from './pages/SosPage.tsx';
import { NearbyServicesPage, TrackingPage } from './pages/TrackingAndNearbyPages.tsx';
import { UserDashboard } from './pages/UserDashboard.tsx';
import {
  EmergencyHistoryPage,
  FeedbackPage,
  NotificationsPage,
  ProfilePage,
  SettingsPage,
  UserGuidelinesPage,
} from './pages/UserUtilityPages.tsx';

function RequireUser({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      nav('/login', true);
    }
  }, [loading, user, nav]);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5FC] text-sm text-[#645E80]">
        Loading SafeHer workspace...
      </div>
    );
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (!loading && (!user || user.role !== 'admin')) {
      nav('/admin-login', true);
    }
  }, [loading, user, nav]);

  if (loading || !user || user.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5FC] text-sm text-[#645E80]">
        Verifying administrator access...
      </div>
    );
  }
  return <>{children}</>;
}

function AppRouter() {
  const pathname = usePathname();

  if (pathname.startsWith('/guardian/')) {
    const token = pathname.slice('/guardian/'.length).split('/')[0];
    return <GuardianViewPage token={decodeURIComponent(token)} />;
  }

  switch (pathname) {
    case '/':
      return <LandingPage />;
    case '/about':
      return <AboutPage />;
    case '/features':
      return <FeaturesPage />;
    case '/how-it-works':
      return <HowItWorksPage />;
    case '/safety-guidelines':
      return <PublicGuidelinesPage />;
    case '/contact':
      return <ContactPage />;
    case '/privacy':
      return <LegalPage type="privacy" />;
    case '/terms':
      return <LegalPage type="terms" />;
    case '/login':
      return <LoginPage />;
    case '/admin-login':
      return <LoginPage adminOnly />;
    case '/register':
      return <RegisterPage />;
    case '/forgot-password':
      return <ForgotPasswordPage />;

    case '/app':
      return (
        <RequireUser>
          <UserDashboard />
        </RequireUser>
      );
    case '/app/sos':
      return (
        <RequireUser>
          <SosPage />
        </RequireUser>
      );
    case '/app/contacts':
      return (
        <RequireUser>
          <ContactsPage />
        </RequireUser>
      );
    case '/app/tracking':
      return (
        <RequireUser>
          <TrackingPage />
        </RequireUser>
      );
    case '/app/journeys':
      return (
        <RequireUser>
          <JourneysPage />
        </RequireUser>
      );
    case '/app/safe-routes':
      return (
        <RequireUser>
          <SafeRoutesPage />
        </RequireUser>
      );
    case '/app/fake-call':
      return (
        <RequireUser>
          <FakeCallPage />
        </RequireUser>
      );
    case '/app/vault':
      return (
        <RequireUser>
          <EvidenceVaultPage />
        </RequireUser>
      );
    case '/app/history':
      return (
        <RequireUser>
          <EmergencyHistoryPage />
        </RequireUser>
      );
    case '/app/report':
      return (
        <RequireUser>
          <ReportAreaPage />
        </RequireUser>
      );
    case '/app/community-map':
      return (
        <RequireUser>
          <CommunityMapPage />
        </RequireUser>
      );
    case '/app/nearby':
      return (
        <RequireUser>
          <NearbyServicesPage />
        </RequireUser>
      );
    case '/app/assistant':
      return (
        <RequireUser>
          <AssistantPage />
        </RequireUser>
      );
    case '/app/guidelines':
      return (
        <RequireUser>
          <UserGuidelinesPage />
        </RequireUser>
      );
    case '/app/notifications':
      return (
        <RequireUser>
          <NotificationsPage />
        </RequireUser>
      );
    case '/app/feedback':
      return (
        <RequireUser>
          <FeedbackPage />
        </RequireUser>
      );
    case '/app/profile':
      return (
        <RequireUser>
          <ProfilePage />
        </RequireUser>
      );
    case '/app/settings':
      return (
        <RequireUser>
          <SettingsPage />
        </RequireUser>
      );

    case '/admin':
      return (
        <RequireAdmin>
          <AdminPortal />
        </RequireAdmin>
      );

    default:
      return <LandingPage />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
