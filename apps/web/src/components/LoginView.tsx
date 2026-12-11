import { useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { IamUserDto, UserRole } from '@dream-erp/api-contracts';

export interface SessionUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  branchId?: string;
}

interface LoginViewProps {
  users: IamUserDto[];
  apiConnected: boolean;
  onLogin: (user: SessionUser) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner / Director',
  procurement_manager: 'Procurement Manager',
  warehouse_manager: 'Warehouse / Storekeeper',
  accounts_manager: 'Accounts / Biller',
  salesperson: 'Salesperson / Biller',
  external_ca: 'External CA (Read-Only)',
};

const FALLBACK_OPERATORS: SessionUser[] = [
  {
    id: '00000000-0000-0000-0000-000000000101',
    fullName: 'Rajesh Sharma',
    email: 'rajesh@apexmedsupply.in',
    role: 'owner',
    branchId: '00000000-0000-0000-0000-000000000011',
  },
  {
    id: '00000000-0000-0000-0000-000000000102',
    fullName: 'Amit Kulkarni',
    email: 'amit@apexmedsupply.in',
    role: 'procurement_manager',
    branchId: '00000000-0000-0000-0000-000000000011',
  },
  {
    id: '00000000-0000-0000-0000-000000000103',
    fullName: 'Suresh Patil',
    email: 'suresh@apexmedsupply.in',
    role: 'warehouse_manager',
    branchId: '00000000-0000-0000-0000-000000000011',
  },
  {
    id: '00000000-0000-0000-0000-000000000104',
    fullName: 'Anita Desai',
    email: 'anita@apexmedsupply.in',
    role: 'accounts_manager',
    branchId: '00000000-0000-0000-0000-000000000011',
  },
  {
    id: '00000000-0000-0000-0000-000000000105',
    fullName: 'Vikram Joshi',
    email: 'vikram@apexmedsupply.in',
    role: 'salesperson',
    branchId: '00000000-0000-0000-0000-000000000011',
  },
  {
    id: '00000000-0000-0000-0000-000000000106',
    fullName: 'CA Mehta & Associates',
    email: 'audit@mehtaca.in',
    role: 'external_ca',
  },
];

export function LoginView({ users, apiConnected, onLogin }: LoginViewProps) {
  const operators: SessionUser[] =
    users.length > 0
      ? users
          .filter((u) => u.isActive)
          .map((u) => ({
            id: u.id,
            fullName: u.fullName,
            email: u.email,
            role: u.role,
            branchId: u.branchId,
          }))
      : FALLBACK_OPERATORS;

  const [email, setEmail] = useState(operators[0]?.email ?? 'rajesh@apexmedsupply.in');
  const [pin, setPin] = useState('1234');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const matched = operators.find((op) => op.email.toLowerCase() === email.trim().toLowerCase());
    if (!matched) {
      setError('No active staff account found for this email.');
      return;
    }
    if (pin.trim().length < 4) {
      setError('Please enter your 4-digit staff PIN (demo PIN: 1234).');
      return;
    }
    setError(null);
    onLogin(matched);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        width: '100%',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
        background: '#ffffff',
      }}
    >
      {/* Left: Full-Height Enterprise Sign-In */}
      <div
        style={{
          padding: '2.25rem clamp(1.5rem, 5vw, 4rem)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          borderRight: '1px solid #e4e4e7',
          background: '#ffffff',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <img
              src="/dreamerp-logo.jpg"
              alt="DreamERP"
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                objectFit: 'cover',
                border: '1px solid #e4e4e7',
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.08rem', color: '#18181b', lineHeight: 1.1 }}>
                DreamERP
              </div>
              <div style={{ fontSize: '0.76rem', color: '#71717a' }}>
                Business Operating System
              </div>
            </div>
          </div>
          <span
            className="badge"
            style={{
              background: apiConnected ? '#ecfdf5' : '#fef2f2',
              color: apiConnected ? '#065f46' : '#991b1b',
              borderColor: apiConnected ? '#a7f3d0' : '#fecaca',
            }}
          >
            {apiConnected ? 'Server Online' : 'Offline Mode'}
          </span>
        </div>

        <div style={{ maxWidth: '400px', width: '100%', margin: '2rem auto' }}>
          <div style={{ marginBottom: '1.5rem' }}>
            <h1 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 700, color: '#18181b', letterSpacing: '-0.02em' }}>
              Staff Sign In
            </h1>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem', color: '#52525b' }}>
              Apex MedSupply Distributors Pvt Ltd · FY 2026–27
            </p>
          </div>

          {error && (
            <div className="erp-banner erp-banner-err" style={{ marginBottom: '1rem' }}>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1rem' }}>
            <div className="field">
              <label htmlFor="login-email">Work Email</label>
              <input
                id="login-email"
                type="email"
                className="erp-input"
                autoFocus
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="login-pin">Staff PIN / Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-pin"
                  type="password"
                  className="erp-input mono"
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                />
                <Lock size={14} style={{ position: 'absolute', right: 12, top: 11, color: '#71717a' }} />
              </div>
            </div>
            <button type="submit" className="erp-btn erp-btn-primary" style={{ padding: '0.7rem 1rem', fontSize: '0.92rem' }}>
              <span>Sign In to Workspace</span>
              <ArrowRight size={15} />
            </button>
          </form>

          {/* Quick Role Switcher for Demo / Staff */}
          <div style={{ marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid #e4e4e7' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.65rem' }}>
              Quick Staff Account Select (PIN: 1234)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.5rem' }}>
              {operators.map((op) => {
                const selected = op.email.toLowerCase() === email.toLowerCase();
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setEmail(op.email);
                      setPin('1234');
                      setError(null);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '0.55rem 0.7rem',
                      borderRadius: 10,
                      border: selected ? '1.5px solid #18181b' : '1px solid #e4e4e7',
                      background: selected ? '#f4f4f5' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#18181b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {op.fullName}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#52525b' }}>
                      {ROLE_LABELS[op.role]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#71717a', flexWrap: 'wrap', gap: 8 }}>
          <span>Role-locked session · Press Enter to Sign In</span>
          <span className="mono">GSTIN: 27AABCA1234F1Z5</span>
        </div>
      </div>

      {/* Right: Clean Architectural Operational Overview */}
      <div
        style={{
          padding: '2.5rem clamp(1.5rem, 5vw, 4rem)',
          backgroundColor: '#f8fafc',
          backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: '1.5rem',
        }}
      >
        <div style={{ maxWidth: '520px', width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <Building2 size={20} color="#18181b" />
            <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#18181b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Active Organization Profile
            </span>
          </div>

          <div className="erp-panel" style={{ padding: '1.25rem 1.4rem' }}>
            <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#18181b' }}>
              Apex MedSupply Distributors Pvt Ltd
            </div>
            <div style={{ fontSize: '0.82rem', color: '#52525b', marginTop: 4 }}>
              MIDC Cross Rd B, Andheri East, Mumbai 400093 · Branches: MUM-HQ, PUN-WH
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '1rem', paddingTop: '0.9rem', borderTop: '1px solid #e4e4e7' }}>
              {[
                ['GST Billing (Rule 46)', 'F2 Fast Picker, HSN & e-Way Bill'],
                ['Inventory & FEFO', 'Batch expiry & landed cost'],
                ['Double-Entry Ledger', 'P&L, Balance Sheet & TallyPrime 7.0'],
                ['Role-Scoped Access', 'Approval limits & audit log'],
              ].map(([title, sub]) => (
                <div key={title} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <CheckCircle2 size={15} color="#059669" style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#18181b' }}>{title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#52525b' }}>{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', fontSize: '0.8rem', color: '#52525b' }}>
            <ShieldCheck size={16} color="#18181b" />
            <span>Every financial entry is balanced, timestamped, and linked to an authorized staff account.</span>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', fontSize: '0.8rem', color: '#52525b' }}>
            <UserCheck size={16} color="#18181b" />
            <span>Select any staff profile on the left to preview role-specific permissions.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
