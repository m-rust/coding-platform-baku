import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { useAuthStore } from '../store/authStore.js';
import AuthLayout from '../components/common/AuthLayout.jsx';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { setAuth } = useAuthStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const from = location.state?.from || '/problems';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await api.post('/auth/login', {
        email,
        password,
      });

      const { accessToken, user } = response.data;

      if (!accessToken || !user) {
        throw new Error('Invalid login response from server');
      }

      setAuth({ user, accessToken });
      toast.success('Logged in');
      navigate(from, { replace: true });
    } catch (error) {
      const message =
        error.response?.data?.error || error.message || 'Login failed';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="panel p-6 sm:p-7">
        <h2 className="text-xl font-bold tracking-tight text-ink">Log in</h2>
        <p className="mt-1 text-sm text-graphite">Pick up where you left off.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="field-label">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="field"
              placeholder="you@example.com"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="field-label">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="field"
            />
          </div>

          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full h-10">
            {isSubmitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </div>

      <p className="mt-4 text-sm text-graphite text-center">
        New to Baku?{' '}
        <Link to="/register" className="font-medium text-accent hover:underline underline-offset-2">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
};

export default Login;
