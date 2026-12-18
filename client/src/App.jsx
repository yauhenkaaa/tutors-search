import { lazy, Suspense } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import { RequireRole } from './auth/RequireRole.jsx';

const HomePage = lazy(() => import('./pages/HomePage.jsx'));
const CatalogPage = lazy(() => import('./pages/CatalogPage.jsx'));
const TutorCardPage = lazy(() => import('./pages/TutorCardPage.jsx'));
const ContentPage = lazy(() => import('./pages/ContentPage.jsx'));
const StudentLayout = lazy(() => import('./pages/student/StudentLayout.jsx'));
const StudentProfilePage = lazy(() => import('./pages/student/StudentProfilePage.jsx'));
const StudentBookingsPage = lazy(() => import('./pages/student/StudentBookingsPage.jsx'));
const StudentBookPage = lazy(() => import('./pages/student/StudentBookPage.jsx'));
const StudentReviewPage = lazy(() => import('./pages/student/StudentReviewPage.jsx'));
const TutorLayout = lazy(() => import('./pages/tutor/TutorLayout.jsx'));
const TutorProfilePage = lazy(() => import('./pages/tutor/TutorProfilePage.jsx'));
const TutorDocumentsPage = lazy(() => import('./pages/tutor/TutorDocumentsPage.jsx'));
const TutorSlotsPage = lazy(() => import('./pages/tutor/TutorSlotsPage.jsx'));
const TutorBookingsPage = lazy(() => import('./pages/tutor/TutorBookingsPage.jsx'));
const TutorReviewsPage = lazy(() => import('./pages/tutor/TutorReviewsPage.jsx'));
const ChatPage = lazy(() => import('./pages/chat/ChatPage.jsx'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout.jsx'));
const AdminTutorsPage = lazy(() => import('./pages/admin/AdminTutorsPage.jsx'));
const AdminReviewsPage = lazy(() => import('./pages/admin/AdminReviewsPage.jsx'));
const AdminDictionariesPage = lazy(() => import('./pages/admin/AdminDictionariesPage.jsx'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage.jsx'));
const AdminCasePage = lazy(() => import('./pages/admin/AdminCasePage.jsx'));
const AccountProfilePage = lazy(() => import('./pages/AccountProfilePage.jsx'));
const OwnerLayout = lazy(() => import('./pages/owner/OwnerLayout.jsx'));
const OwnerAdminsPage = lazy(() => import('./pages/owner/OwnerAdminsPage.jsx'));
const OwnerSettingsPage = lazy(() => import('./pages/owner/OwnerSettingsPage.jsx'));
const OwnerAnalyticsPage = lazy(() => import('./pages/owner/OwnerAnalyticsPage.jsx'));
const OwnerAuditPage = lazy(() => import('./pages/owner/OwnerAuditPage.jsx'));

export default function App() {
  return (
    <Suspense fallback={<p className="muted">Загрузка…</p>}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="tutors" element={<CatalogPage />} />
          <Route path="tutors/:id" element={<TutorCardPage />} />
          <Route path="pages/:slug" element={<ContentPage />} />
          <Route path="student" element={<RequireRole roles={['STUDENT']}><StudentLayout /></RequireRole>}>
            <Route index element={<StudentProfilePage />} />
            <Route path="bookings" element={<StudentBookingsPage />} />
            <Route path="book" element={<StudentBookPage />} />
            <Route path="review" element={<StudentReviewPage />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="chat/:chatId" element={<ChatPage />} />
          </Route>
          <Route path="tutor" element={<RequireRole roles={['TUTOR']}><TutorLayout /></RequireRole>}>
            <Route index element={<TutorProfilePage />} />
            <Route path="documents" element={<TutorDocumentsPage />} />
            <Route path="slots" element={<TutorSlotsPage />} />
            <Route path="bookings" element={<TutorBookingsPage />} />
            <Route path="reviews" element={<TutorReviewsPage />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="chat/:chatId" element={<ChatPage />} />
          </Route>
          <Route path="admin" element={<RequireRole roles={['ADMIN', 'OWNER']}><AdminLayout /></RequireRole>}>
            <Route index element={<AdminTutorsPage />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="dictionaries" element={<AdminDictionariesPage />} />
            <Route path="users" element={<AdminUsersPage />} />
            <Route path="cases" element={<AdminCasePage />} />
            <Route path="cases/:bookingId" element={<AdminCasePage />} />
            <Route path="profile" element={<AccountProfilePage />} />
          </Route>
          <Route path="owner" element={<RequireRole roles={['OWNER']}><OwnerLayout /></RequireRole>}>
            <Route index element={<OwnerAdminsPage />} />
            <Route path="settings" element={<OwnerSettingsPage />} />
            <Route path="analytics" element={<OwnerAnalyticsPage />} />
            <Route path="audit" element={<OwnerAuditPage />} />
            <Route path="profile" element={<AccountProfilePage />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function NotFound() {
  return (
    <section className="stack">
      <h1>Страница не найдена</h1>
      <Link to="/">На главную</Link>
    </section>
  );
}
