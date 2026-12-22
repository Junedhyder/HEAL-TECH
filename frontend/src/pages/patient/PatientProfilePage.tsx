import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { InlineAlert, LoadingState } from '../../components/ui/Common';
import { useAuth } from '../../context/AuthContext';
import { api, ApiError } from '../../lib/api';
import { PatientProfile } from '../../types';

export function PatientProfilePage() {
  const { refreshUser } = useAuth();
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [sex, setSex] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ profile: PatientProfile }>('/patient/profile')
      .then((res) => {
        const p = res.profile;
        setProfile(p);
        setFullName(p.user?.fullName || '');
        setPhone(p.user?.phone || '');
        setAddress(p.address || '');
        setEmergencyContact(p.emergencyContact || '');
        setSex(p.sex || '');
        setDateOfBirth(p.dateOfBirth ? p.dateOfBirth.slice(0, 10) : '');
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load profile.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await api.patch('/patient/profile', {
        fullName,
        phone: phone || null,
        address: address || null,
        emergencyContact: emergencyContact || null,
        sex: sex || null,
        dateOfBirth: dateOfBirth || null,
      });
      await refreshUser();
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout title="Profile Settings">
        <LoadingState label="Loading profile..." />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      title="Profile Settings"
      subtitle="Update your basic contact and emergency information."
    >
      <div className="max-w-2xl space-y-5">
        {error && <InlineAlert type="error" message={error} onDismiss={() => setError(null)} />}
        {success && <InlineAlert type="success" message={success} onDismiss={() => setSuccess(null)} />}

        <form onSubmit={handleSave} className="card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="label-text">Patient ID</span>
              <input value={profile?.patientCode || ''} disabled className="input-field font-mono" />
            </div>
            <div>
              <span className="label-text">Primary Condition Focus</span>
              <input value={profile?.primaryCondition || ''} disabled className="input-field" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="label-text">Full Name</label>
              <input
                id="prof-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className="label-text">Phone Number</label>
              <input
                id="prof-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-dob" className="label-text">Date of Birth</label>
              <input
                id="prof-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="prof-sex" className="label-text">Sex</label>
              <input
                id="prof-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value)}
                className="input-field"
                placeholder="Optional"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prof-address" className="label-text">Address</label>
            <input
              id="prof-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="prof-emg" className="label-text">Emergency Contact</label>
            <input
              id="prof-emg"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              className="input-field"
              placeholder="Name & phone number"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
