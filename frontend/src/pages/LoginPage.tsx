import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, Stethoscope, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo, DisclaimerBanner, InlineAlert } from '../components/ui/Common';
import { ApiError } from '../lib/api';

const DEMO_PATIENT_EMAIL = 'patient.demo@caretrack.local';
const DEMO_CLINICIAN_EMAIL = 'clinician.demo@caretrack.local';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(user.role === 'CLINICIAN' ? '/clinician' : '/patient');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const prefillDemo = (role: 'PATIENT' | 'CLINICIAN') => {
    setError(null);
    setEmail(role === 'PATIENT' ? DEMO_PATIENT_EMAIL : DEMO_CLINICIAN_EMAIL);
    setPassword(['CareTrack', 'Demo', '2026!'].join(''));
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#f4f7fa]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-navy-800 p-12 text-white relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 15% 20%, #1d63dc 0%, transparent 45%), radial-gradient(circle at 85% 80%, #0d9488 0%, transparent 40%)',
          }}
        />
        <div className="relative">
          <Link to="/">
            <BrandLogo dark size="lg" />
          </Link>
        </div>

        <div className="relative space-y-6 max-w-md">
          <h1 className="text-3xl font-extrabold text-white leading-tight">
            Connected monitoring for patients and authorised care teams.
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in to submit health readings, inspect longitudinal trends, configure patient-specific thresholds, and manage follow-up alerts with a complete audit trail.
          </p>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 text-xs text-slate-200 space-y-1.5">
            <p className="font-semibold text-tealcare-200 uppercase tracking-wider">Exhibition Demo Mode</p>
            <p>All pre-seeded accounts use synthetic demonstration records only. Demo credentials are documented in the project README for local judging.</p>
          </div>
        </div>

        <p className="relative text-xs text-slate-400">
          CareTrack · Remote Patient Monitoring Platform · Not a diagnostic tool
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="lg:hidden">
            <Link to="/">
              <BrandLogo size="md" />
            </Link>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-navy-800">Sign in to CareTrack</h2>
            <p className="mt-1 text-sm text-slate-500">
              Access your patient portal or clinician monitoring dashboard.
            </p>
          </div>

          {/* Quick Demo Buttons for Judges */}
          <div className="card p-4 bg-slate-50/70 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Quick Fill Synthetic Demo Account
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => prefillDemo('PATIENT')}
                className="btn-secondary justify-start text-xs py-2"
              >
                <User className="h-4 w-4 text-tealcare-600" />
                Demo Patient
              </button>
              <button
                type="button"
                onClick={() => prefillDemo('CLINICIAN')}
                className="btn-secondary justify-start text-xs py-2"
              >
                <Stethoscope className="h-4 w-4 text-brand-600" />
                Demo Clinician
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="card p-6 space-y-4">
            {error && <InlineAlert type="error" message={error} />}

            <div>
              <label htmlFor="login-email" className="label-text">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field pl-10"
                  placeholder="name@example.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="label-text">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field pl-10"
                  placeholder="Enter your password"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Signing in...' : 'Sign In'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>

            <p className="text-center text-xs text-slate-500 pt-1">
              New to CareTrack?{' '}
              <Link to="/register" className="font-semibold text-brand-600 hover:underline">
                Create an account
              </Link>
            </p>
          </form>

          <DisclaimerBanner compact />
        </div>
      </div>
    </div>
  );
}
