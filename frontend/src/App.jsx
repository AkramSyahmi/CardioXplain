import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { t, useLanguage } from "./i18n.jsx";
import { AuthProvider, ProtectedRoute, homeFor, useAuth } from "./auth.jsx";
import { TourProvider } from "./tour.jsx";
import AdminDashboardPage from "./pages/AdminDashboardPage.jsx";
import AdminUsersPage from "./pages/AdminUsersPage.jsx";
import AssessmentPage from "./pages/AssessmentPage.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import HistoryPage from "./pages/HistoryPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import NavigatorPage from "./pages/NavigatorPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";
import PlanHistoryPage from "./pages/PlanHistoryPage.jsx";
import PlanPage from "./pages/PlanPage.jsx";
import PreviousPlanPage from "./pages/PreviousPlanPage.jsx";
import PrivacyPage, { Notice } from "./pages/PrivacyPage.jsx";
import ResultPage from "./pages/ResultPage.jsx";
import SimulatorPage from "./pages/SimulatorPage.jsx";

function Home() {
  const { user, loading } = useAuth();
  if (loading) return <p>{t("Loading...")}</p>;
  return <Navigate to={user ? homeFor(user) : "/login"} replace />;
}

const USER_PAGES = [
  ["/dashboard", DashboardPage],
  ["/assessment", AssessmentPage],
  ["/result/:id", ResultPage],
  ["/simulator", SimulatorPage],
  ["/history", HistoryPage],
  ["/plan", PlanPage],
  ["/plan/history", PlanHistoryPage],
  ["/plan/:id", PreviousPlanPage],
  ["/navigator", NavigatorPage],
];
const ADMIN_PAGES = [
  ["/admin", AdminDashboardPage],
  ["/admin/users", AdminUsersPage],
];

/** Someone who has not accepted the Privacy Notice sees it in place of the page. The server refuses the requests too. */
function WithConsent({ children }) {
  return useAuth().user.privacy_accepted ? children : <Notice asking />;
}

export function AppRoutes() {
  // Every text on the site is read while drawing, so a new language draws the open page again. Forms keep their values.
  useLanguage();
  return (
    <TourProvider>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      {USER_PAGES.map(([path, Page]) => (
        <Route key={path} path={path} element={<ProtectedRoute role="general_user"><WithConsent><Page /></WithConsent></ProtectedRoute>} />
      ))}
      {ADMIN_PAGES.map(([path, Page]) => (
        <Route key={path} path={path} element={<ProtectedRoute role="admin"><Page /></ProtectedRoute>} />
      ))}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </TourProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
