import { useState } from 'react';
import { ArrowRight, Building2, CheckCircle2, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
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
  const [rememberMe, setRememberMe] = useState(true);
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
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        backgroundColor: '#f4f4f5',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '1040px',
          minHeight: '620px',
          background: '#ffffff',
          borderRadius: '22px',
          border: '1px solid #ebebed',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.08)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          overflow: 'hidden',
        }}
      >
        {/* Left: Clean Sign-In Form */}
        <div
          style={{
            padding: '2.5rem 2.75rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <span className="erp-logo-badge" aria-hidden="true">D</span>
            <span style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--ink-1)' }}>DreamERP</span>
          </div>

          <div style={{ maxWidth: '360px', width: '100%', margin: '0 auto' }}>
            <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
              <span
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  background: '#18181b',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '0.85rem',
                  boxShadow: '0 6px 16px rgba(24, 24, 27, 0.18)',
                }}
              >
                <KeyRound size={20} />
              </span>
              <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-1)', letterSpacing: '-0.02em' }}>
                Sign in to your workspace
              </h1>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem', color: 'var(--ink-3)' }}>
                Enter your staff credentials or select a role-locked account
              </p>
            </div>

            {!apiConnected && (
              <div className="erp-banner erp-banner-err" role="alert" style={{ marginBottom: '1rem' }}>
                <span>Business server is offline. Please start the local server.</span>
              </div>
            )}

            {error && (
              <div className="erp-banner erp-banner-err" role="alert" style={{ marginBottom: '1rem' }}>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div className="field">
                <label htmlFor="login-email">Staff Email</label>
                <input
                  id="login-email"
                  type="email"
                  className="erp-input"
                  style={{ padding: '0.58rem 0.75rem', borderRadius: '10px' }}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="field">
                <label htmlFor="login-pin">Staff PIN</label>
                <input
                  id="login-pin"
                  type="password"
                  className="erp-input mono"
                  style={{ padding: '0.58rem 0.75rem', borderRadius: '10px' }}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--ink-2)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
                  <span>Keep me signed in</span>
                </label>
                <span className="mono" style={{ color: 'var(--ink-3)' }}>Demo PIN: 1234</span>
              </div>

              <button
                type="submit"
                className="erp-btn erp-btn-primary"
                style={{
                  justifyContent: 'center',
                  padding: '0.68rem 1rem',
                  borderRadius: '999px',
                  fontSize: '0.86rem',
                  marginTop: '0.25rem',
                }}
              >
                <span>Sign in</span>
                <ArrowRight size={15} />
              </button>
            </form>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', margin: '1.15rem 0 0.85rem', color: 'var(--ink-3)', fontSize: '0.74rem' }}>
              <span style={{ flex: 1, height: '1px', background: '#e4e4e7' }} />
              <span>or quick staff sign-in</span>
              <span style={{ flex: 1, height: '1px', background: '#e4e4e7' }} />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.45rem' }}>
              {operators.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  className="erp-btn"
                  style={{
                    justifyContent: 'space-between',
                    padding: '0.45rem 0.6rem',
                    borderRadius: '10px',
                    textAlign: 'left',
                    fontSize: '0.75rem',
                  }}
                  onClick={() => onLogin(op)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 0 }}>
                    <UserCheck size={13} color="#2563eb" style={{ flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong style={{ display: 'block', fontSize: '0.75rem' }}>{op.fullName}</strong>
                      <span style={{ fontSize: '0.66rem', color: 'var(--ink-3)' }}>{ROLE_LABELS[op.role]}</span>
                    </span>
                  </span>
                  <Lock size={11} color="var(--ink-3)" style={{ flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--ink-3)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Building2 size={13} />
              Apex MedSupply Distributors Pvt Ltd
            </span>
            <span className="mono">GSTIN 27AABCA1234F1Z5</span>
          </div>
        </div>

        {/* Right: Corporate Branded Showcase Panel (Theme-Matched) */}
        <div
          style={{
            background: 'linear-gradient(155deg, #18181b 0%, #27272a 55%, #0f172a 100%)',
            color: '#ffffff',
            padding: '2.5rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.28rem 0.65rem', borderRadius: '999px', background: 'rgba(255,255,255,0.1)', fontSize: '0.72rem', fontWeight: 600, marginBottom: '1.1rem' }}>
              <ShieldCheck size={13} color="#34d399" />
              <span>Indian GST &amp; Distribution Suite · FY 2026–27</span>
            </div>
            <h2 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.02em' }}>
              Run billing, stock, and GST compliance from one desk
            </h2>
            <p style={{ margin: '0.65rem 0 0', fontSize: '0.84rem', color: '#a1a1aa', lineHeight: 1.55 }}>
              Role-locked access for owners, billers, storekeepers, and your CA — with double-entry books and Tally XML export.
            </p>
          </div>

          {/* Preview Bento Card inside Showcase */}
          <div
            style={{
              background: '#ffffff',
              color: '#18181b',
              borderRadius: '16px',
              padding: '1.25rem',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#52525b' }}>LIVE WORKSPACE SNAPSHOT</span>
              <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#059669', background: '#dcfce7', padding: '0.15rem 0.5rem', borderRadius: '6px' }}>
                Balanced Books
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div style={{ padding: '0.75rem', background: '#f4f4f5', borderRadius: '10px' }}>
                <div style={{ fontSize: '0.7rem', color: '#71717a' }}>GST Billing</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.15rem' }}>CGST / IGST</div>
                <div style={{ fontSize: '0.68rem', color: '#059669', marginTop: '0.15rem' }}>Auto State Split</div>
              </div>
              <div style={{ padding: '0.75rem', background: '#f4f4f5', borderRadius: '10px' }}>
                <div style={{ fontSize: '0.7rem', color: '#71717a' }}>Inventory FEFO</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.15rem' }}>Batch &amp; Expiry</div>
                <div style={{ fontSize: '0.68rem', color: '#d97706', marginTop: '0.15rem' }}>90-Day Alerts</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.76rem', color: '#3f3f46' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <CheckCircle2 size={14} color="#059669" />
                <span>Keyboard-first billing (`Alt+N`, `Ctrl+K`, `Ctrl+S`)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <CheckCircle2 size={14} color="#059669" />
                <span>Credit Notes, P&amp;L, Balance Sheet &amp; TallyPrime XML</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
