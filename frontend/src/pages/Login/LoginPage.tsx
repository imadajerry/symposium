import React, { useState } from 'react';
import { useAuth } from '../../context';
import { Eye, EyeOff } from 'lucide-react';
import { Alert, Button, Field, Input, Logo } from '../../components/ui';

const LoginPage: React.FC = () => {
  const { login, register, isSubmitting } = useAuth();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isLoginMode) {
      const failure = await login(formData.email, formData.password);
      if (failure) {
        setError(failure);
      }
    } else {
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      if (formData.password.length < 6) {
        setError('Password must be at least 6 characters');
        return;
      }
      const failure = await register(formData.name, formData.email, formData.password);
      if (failure) {
        setError(failure);
      }
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
    setError('');
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5 py-page">
      <div className="w-full max-w-sm">
        <Logo size="lg" />
        <h1 className="mt-group font-display text-4xl font-semibold tracking-tight">
          {isLoginMode ? 'Welcome back' : 'Create your account'}
        </h1>

        <form onSubmit={handleSubmit} className="mt-group space-y-group">
          {!isLoginMode && (
            <Field label="Full name">
              {(id) => <Input id={id} className="h-12" type="text" name="name" value={formData.name} onChange={handleInputChange} placeholder="John Doe" required />}
            </Field>
          )}

          <Field label="Email">
            {(id) => <Input id={id} className="h-12" type="email" name="email" value={formData.email} onChange={handleInputChange} placeholder="you@example.com" required />}
          </Field>

          <Field label="Password">
            {(id) => (
              <div className="relative">
                <Input
                  id={id}
                  className="h-12 pr-12"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  value={formData.password}
                  onChange={handleInputChange}
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-subtle hover:text-ink"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
            )}
          </Field>

          {!isLoginMode && (
            <Field label="Confirm password">
              {(id) => <Input id={id} className="h-12" type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleInputChange} placeholder="••••••••" required />}
            </Field>
          )}

          {error && <Alert tone="error">{error}</Alert>}

          <Button type="submit" className="w-full h-12" loading={isSubmitting}>
            {isLoginMode ? 'Sign in' : 'Create account'}
          </Button>
        </form>

        <button
          onClick={() => {
            setIsLoginMode(!isLoginMode);
            setError('');
          }}
          className="mt-group text-sm font-semibold text-ink-muted hover:text-ink underline underline-offset-4 decoration-line/50"
        >
          {isLoginMode ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
        </button>

        {/* Demo credentials: only shown in development builds, never in production */}
        {import.meta.env.DEV && (
          <div className="mt-section text-xs text-ink-subtle space-y-1">
            <p className="font-semibold">Demo accounts (development only)</p>
            <p>Student: alex@student.com / student123</p>
            <p>Teacher: sarah@symposium.edu / teacher123</p>
            <p>Admin: admin@symposium.edu / admin123</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default LoginPage;
