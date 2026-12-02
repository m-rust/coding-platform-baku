import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../services/api.js';
import { useAuthStore } from '../store/authStore.js';
import AuthLayout from '../components/common/AuthLayout.jsx';

const Register = () => {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    try {
      const response = await api.post('/auth/register', {
        name,
        email,
        password,
      });

      const { accessToken, user } = response.data;

      if (!accessToken || !user) {
        throw new Error('Invalid registration response from server');
      }

      setAuth({ user, accessToken });
      toast.success('Account created');
      navigate('/problems', { replace: true });
    } catch (error) {
      const message =
        error.response?.data?.error || error.message || 'Registration failed';
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
      <div className="panel p-6 sm:p-7">
        <h2 className="text-xl font-bold tracking-tight text-ink">Create an account</h2>
        <p className="mt-1 text-sm text-graphite">Free, and you can start solving right away.</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reg-name" className="field-label">Name</label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="field"
              placeholder="Jane Doe"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="field-label">Email</label>
            <input
              id="reg-email"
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
            <label htmlFor="reg-password" className="field-label">Password</label>
            <input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="field"
            />
            <p className="field-hint mt-1">At least 6 characters.</p>
          </div>

          <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full h-10">
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>
      </div>

      <p className="mt-4 text-sm text-graphite text-center">
        Already have an account?{' '}
        <Link to="/" className="font-medium text-accent hover:underline underline-offset-2">
          Log in
        </Link>
      </p>
    </AuthLayout>
  );
};

export default Register;
