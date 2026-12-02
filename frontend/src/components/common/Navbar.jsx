import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Moon, Sun } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore.js';
import { useThemeStore } from '../../store/themeStore.js';
import api from '../../services/api.js';

export const BakuMark = ({ className = 'h-7 w-7' }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
    <rect width="32" height="32" rx="7" className="fill-accent" />
    <path
      d="M10 7h4v6.2a6 6 0 1 1-4 5.6V7zm6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
      className="fill-accent-ink"
    />
  </svg>
);

const Navbar = () => {
  const navigate = useNavigate();
  const { user, clearAuth } = useAuthStore();
  const { isDark, toggle } = useThemeStore();
  const isAuthenticated = Boolean(user);

  const handleLogout = async () => {
    await api.post('/auth/logout').catch(() => null);

    clearAuth();
    toast.success('Logged out');
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `relative h-14 inline-flex items-center px-1 text-sm font-medium transition-colors ${
      isActive
        ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-accent'
        : 'text-graphite hover:text-ink'
    }`;

  const initial = (user?.name || user?.email || '?').trim().charAt(0).toUpperCase();

  return (
    <header className="shrink-0 bg-sheet border-b border-rule">
      <nav className="h-14 px-3 sm:px-6 flex items-center gap-4 sm:gap-8">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Baku home">
          <BakuMark />
          <span className="text-[17px] font-bold tracking-tight text-ink">baku</span>
        </Link>

        {isAuthenticated && (
          <div className="flex items-center gap-4 sm:gap-6">
            <NavLink to="/problems" end className={linkClass}>
              Problems
            </NavLink>
            <NavLink to="/problems/new" className={linkClass}>
              Create
            </NavLink>
          </div>
        )}

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={toggle}
            className="btn btn-icon"
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          {!isAuthenticated ? (
            <>
              <Link to="/" className="btn btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary">
                Sign up
              </Link>
            </>
          ) : (
            <>
              <NavLink
                to="/profile"
                title="Your profile"
                className={({ isActive }) =>
                  `flex items-center gap-2 h-9 pl-1 pr-2.5 rounded-md text-sm font-medium transition-colors ${
                    isActive ? 'bg-sunken text-ink' : 'text-graphite hover:text-ink hover:bg-sunken'
                  }`
                }
              >
                <span className="h-7 w-7 rounded-full bg-ink text-paper grid place-items-center text-xs font-semibold">
                  {initial}
                </span>
                <span className="hidden sm:inline max-w-[10rem] truncate">{user.name || 'Profile'}</span>
              </NavLink>
              <button
                type="button"
                onClick={handleLogout}
                className="btn btn-icon"
                title="Log out"
                aria-label="Log out"
              >
                <LogOut size={17} />
              </button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
