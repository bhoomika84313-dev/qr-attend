import { ReactNode, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { homePathFor, Role, useAuth } from "./auth";
import DashboardLayout from "./components/DashboardLayout";
import PublicLayout from "./components/PublicLayout";
import ComingSoon from "./pages/ComingSoon";
import ForgotPassword from "./pages/ForgotPassword";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import Profile from "./pages/Profile";
import Register from "./pages/Register";
import ResetPassword from "./pages/ResetPassword";
import ShortageCalculator from "./pages/ShortageCalculator";
import ConfirmDevice from "./pages/ConfirmDevice";
import Notifications from "./pages/Notifications";
import StudentCalendar from "./pages/StudentCalendar";
import StudentClasses from "./pages/StudentClasses";
import StudentCorrections from "./pages/StudentCorrections";
import StudentHistory from "./pages/StudentHistory";
import StudentLeave from "./pages/StudentLeave";
import StudentMark from "./pages/StudentMark";
import StudentReports from "./pages/StudentReports";
import StudentSubjectWise from "./pages/StudentSubjectWise";
import StudentTimetable from "./pages/StudentTimetable";
import StudentDashboard from "./pages/StudentDashboard";
import TeacherAlerts from "./pages/TeacherAlerts";
import TeacherClassDetail from "./pages/TeacherClassDetail";
import TeacherClasses from "./pages/TeacherClasses";
import TeacherCorrections from "./pages/TeacherCorrections";
import TeacherCreateSession from "./pages/TeacherCreateSession";
import TeacherDashboard from "./pages/TeacherDashboard";
import TeacherHistory from "./pages/TeacherHistory";
import TeacherLeave from "./pages/TeacherLeave";
import TeacherLive from "./pages/TeacherLive";
import TeacherManual from "./pages/TeacherManual";
import TeacherRecords from "./pages/TeacherRecords";
import TeacherReports from "./pages/TeacherReports";
import TeacherSession from "./pages/TeacherSession";
import TeacherSubjects from "./pages/TeacherSubjects";
import TeacherTimetable from "./pages/TeacherTimetable";
import VerifyEmail from "./pages/VerifyEmail";

function ScrollToHash() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function Loading() {
  return <div className="page-loading">Loading...</div>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (user) return <Navigate to={homePathFor(user.role)} replace />;
  return <>{children}</>;
}

function Protected({ role, children }: { role: Role; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={homePathFor(user.role)} replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <ScrollToHash />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/confirm-device" element={<ConfirmDevice />} />
        </Route>

        <Route path="/teacher" element={<Protected role="teacher"><DashboardLayout role="teacher" /></Protected>}>
          <Route index element={<TeacherDashboard />} />
          <Route path="profile" element={<Profile />} />
          <Route path="classes" element={<TeacherClasses />} />
          <Route path="classes/:classId" element={<TeacherClassDetail />} />
          <Route path="subjects" element={<TeacherSubjects />} />
          <Route path="records" element={<TeacherRecords />} />
          <Route path="qr-attendance" element={<TeacherCreateSession />} />
          <Route path="manual-attendance" element={<TeacherManual />} />
          <Route path="live-monitoring" element={<TeacherLive />} />
          <Route path="sessions/:sessionId" element={<TeacherSession />} />
          <Route path="history" element={<TeacherHistory />} />
          <Route path="reports" element={<TeacherReports />} />
          <Route path="alerts" element={<TeacherAlerts />} />
          <Route path="corrections" element={<TeacherCorrections />} />
          <Route path="leave" element={<TeacherLeave />} />
          <Route path="timetable" element={<TeacherTimetable />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path=":section" element={<ComingSoon role="teacher" />} />
        </Route>

        <Route path="/student" element={<Protected role="student"><DashboardLayout role="student" /></Protected>}>
          <Route index element={<StudentDashboard />} />
          <Route path="profile" element={<Profile />} />
          <Route path="calculator" element={<ShortageCalculator />} />
          <Route path="classes" element={<StudentClasses />} />
          <Route path="mark-attendance" element={<StudentMark />} />
          <Route path="history" element={<StudentHistory />} />
          <Route path="subject-wise" element={<StudentSubjectWise />} />
          <Route path="calendar" element={<StudentCalendar />} />
          <Route path="timetable" element={<StudentTimetable />} />
          <Route path="reports" element={<StudentReports />} />
          <Route path="corrections" element={<StudentCorrections />} />
          <Route path="leave" element={<StudentLeave />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path=":section" element={<ComingSoon role="student" />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
