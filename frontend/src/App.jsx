import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate, useParams } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import api from './services/api.js';
import { useAuthStore } from './store/authStore.js';
import './App.css';
import Navbar from './components/common/Navbar.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Problems from './pages/Problems.jsx';
import ProblemDetailPage from './pages/ProblemDetailPage.jsx';
import CreateProblemPage from './pages/CreateProblemPage.jsx';
import Profile from './pages/Profile.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';

const StandardLayout = () => (
  // `relative` keeps absolutely positioned children (e.g. Tailwind's sr-only
  // labels) inside this scroll area. Without it they're placed against the
  // page itself, stretch the document, and Chrome shows a second scrollbar.
  <main className="relative flex-1 overflow-y-auto">
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
      <Outlet />
    </div>
  </main>
);

// Same as StandardLayout, but with the graph-paper background running the
// full width of the scroll area (see .grid-paper in index.css). The grid sits
// on a min-h-full wrapper rather than on <main> so it scrolls with the page.
const LandingLayout = () => (
  <main className="relative flex-1 overflow-y-auto">
    <div className="grid-paper min-h-full">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <Outlet />
      </div>
    </div>
  </main>
);

// Keyed on the id so moving between problems mounts a fresh page with fresh state.
const ProblemRoute = () => <ProblemDetailPage key={useParams().id} />;

function App() {
  const isBootstrapped = useAuthStore((state) => state.isBootstrapped);
  const user = useAuthStore((state) => state.user);

  useEffect(() => {
    if (isBootstrapped) return;

    const { user, setUser, clearAuth, completeBootstrap } = useAuthStore.getState();

    if (!user) {
      completeBootstrap();
      return;
    }

    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => clearAuth())
      .finally(() => completeBootstrap());
  }, [isBootstrapped]);

  return (
    <BrowserRouter>
      <div className="relative h-screen bg-paper text-ink flex flex-col overflow-hidden">
        <Navbar />
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/problems/:id" element={<ProblemRoute />} />
          </Route>

          <Route element={<LandingLayout />}>
            <Route path="/" element={user ? <Navigate to="/problems" replace /> : <Login />} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="/register" element={<Register />} />
          </Route>

          <Route element={<StandardLayout />}>
            <Route element={<ProtectedRoute />}>
              <Route path="/problems" element={<Problems />} />
              <Route path="/problems/new" element={<CreateProblemPage />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>
        </Routes>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              background: 'var(--sheet)',
              color: 'var(--ink)',
              border: '1px solid var(--rule)',
              fontSize: '14px',
              borderRadius: '8px',
            },
            success: { iconTheme: { primary: 'var(--ok)', secondary: 'var(--sheet)' } },
            error: { iconTheme: { primary: 'var(--bad)', secondary: 'var(--sheet)' } },
          }}
        />
      </div>
    </BrowserRouter>
  );
}

export default App;