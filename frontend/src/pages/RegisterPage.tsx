import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo, DisclaimerBanner, InlineAlert } from '../components/ui/Common';
import { ApiError } from '../lib/api';
import { UserRole } from '../types';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('PATIENT');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [primaryCondition, setPrimaryCondition] = useState('Hypertension');
  const [specialty, setSpecialty] = useState('Cardiology');
  const [department, setDepartment] = useState('Remote Monitoring Unit');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await register({
        role,
        fullName,
        email,
        password,
        phone: phone || undefined,
        ...(role === 'PATIENT' ? { primaryCondition } : { specialty, department }),
      });
      navigate(user.role === 'CLINICIAN' ? '/clinician' : '/patient');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f4f7fa] p-6">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex justify-center">
          <Link to="/">
            <BrandLogo size="md" />
          </Link>
        </div>

        <div className="card p-7 space-y-5">
          <div>
            <h1 className="text-2xl font-extrabold text-navy-800">Create your account</h1>
            <p className="mt-1 text-sm text-slate-500">
              Register as a patient or healthcare professional for the CareTrack platform.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            {(['PATIENT', 'CLINICIAN'] as UserRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  role === r ? 'bg-white text-navy-800 shadow-sm' : 'text-slate-600 hover:text-navy-800'
                }`}
              >
                {r === 'PATIENT' ? 'Patient Account' : 'Clinician Account'}
              </button>
            ))}
          </div>

          {error && <InlineAlert type="error" message={error} />}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="label-text" htmlFor="reg-name">Full Name</label>
              <input
                id="reg-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field"
                placeholder="e.g., Alex Morgan"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label-text" htmlFor="reg-email">Email Address</label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field"
                  placeholder="alex@example.com"
                />
              </div>
              <div>
                <label className="label-text" htmlFor="reg-phone">Phone (Optional)</label>
                <input
                  id="reg-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="input-field"
                  placeholder="+1-555-0199"
                />
              </div>
            </div>

            <div>
              <label className="label-text" htmlFor="reg-password">Password (min. 8 characters)</label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input-field"
                placeholder="Create a strong password"
              />
            </div>

            {role === 'PATIENT' ? (
              <div>
                <label className="label-text" htmlFor="reg-condition">Primary Monitoring Focus</label>
                <select
                  id="reg-condition"
                  value={primaryCondition}
                  onChange={(e) => setPrimaryCondition(e.target.value)}
                  className="input-field"
                >
                  <option value="Hypertension">Hypertension</option>
                  <option value="Type 2 Diabetes">Type 2 Diabetes</option>
                  <option value="Chronic Heart Failure">Chronic Heart Failure</option>
                  <option value="Hypertension & Type 2 Diabetes">Hypertension &amp; Type 2 Diabetes</option>
                  <option value="General Chronic Monitoring">General Chronic Monitoring</option>
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label-text" htmlFor="reg-spec">Specialty</label>
                  <input
                    id="reg-spec"
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label-text" htmlFor="reg-dept">Department</label>
                  <input
                    id="reg-dept"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? 'Creating account...' : 'Create Account'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="text-center text-xs text-slate-500">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </div>

        <DisclaimerBanner compact />
      </div>
    </div>
  );
}
