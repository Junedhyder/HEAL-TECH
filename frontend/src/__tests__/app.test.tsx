import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { LoginPage } from '../pages/LoginPage';
import { MeasurementEntryPage } from '../pages/patient/MeasurementEntryPage';
import { AuthProvider } from '../context/AuthContext';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

beforeEach(() => {
  mockFetch.mockReset();
  localStorage.clear();
  mockFetch.mockResolvedValue({
    ok: false,
    status: 401,
    json: async () => ({ success: false, error: { message: 'Unauthenticated' } }),
  });
});

describe('CareTrack Frontend Interactions', () => {
  it('renders the landing page with required branding, heading, and disclaimer', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Better Monitoring\./i)).toBeInTheDocument();
    expect(screen.getByText(/More Connected Care\./i)).toBeInTheDocument();
    expect(screen.getByText(/Launch Interactive Demo/i)).toBeInTheDocument();
    expect(screen.getByText(/does not diagnose medical conditions/i)).toBeInTheDocument();
  });

  it('prefills synthetic demo credentials when clicking Demo Patient and Demo Clinician buttons', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Demo Patient/i }));
    const emailInput = screen.getByLabelText(/Email Address/i) as HTMLInputElement;
    await waitFor(() => {
      expect(emailInput.value).toBe('patient.demo@caretrack.local');
    });

    fireEvent.click(screen.getByRole('button', { name: /Demo Clinician/i }));
    await waitFor(() => {
      expect(emailInput.value).toBe('clinician.demo@caretrack.local');
    });
  });

  it('submits a measurement form to backend API and displays alert creation feedback', async () => {
    mockFetch.mockImplementation(async (url: string, opts?: RequestInit) => {
      if (url.endsWith('/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: {
              user: {
                id: 'u1',
                email: 'patient.demo@caretrack.local',
                fullName: 'Aarav Sharma',
                role: 'PATIENT',
                isDemo: true,
                patientProfile: { id: 'p1', patientCode: 'CT-PT-1001' },
                clinicianProfile: null,
              },
            },
          }),
        };
      }
      if (url.endsWith('/devices')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { devices: [] } }),
        };
      }
      if (url.endsWith('/patient/measurements') && opts?.method === 'POST') {
        return {
          ok: true,
          status: 201,
          json: async () => ({
            success: true,
            data: {
              measurements: [{ id: 'm1' }, { id: 'm2' }],
              alertsCreated: [{ id: 'a1' }],
              confirmationRequested: true,
            },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true, data: {} }) };
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <MeasurementEntryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Systolic \(mmHg\)/i), { target: { value: '148' } });
    fireEvent.change(screen.getByLabelText(/Diastolic \(mmHg\)/i), { target: { value: '94' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Measurement/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/1 threshold alert was generated/i);
    });
  });
});
