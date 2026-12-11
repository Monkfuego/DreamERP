import { useEffect, useState } from 'react';
import { Lock, ShieldAlert, ShieldCheck, UserPlus } from 'lucide-react';
import type {
  BranchDto,
  CreateIamUserRequest,
  ErpPolicySettingsDto,
  IamUserDto,
  UpdateIamUserRequest,
  UserRole,
} from '@dream-erp/api-contracts';
import { formatInr, paiseFromRupeesInput, type ErpApiClient } from '../api/erpClient';
import { StatusStamp } from './StatusStamp';

interface IamViewProps {
  api: ErpApiClient;
  currentRole: UserRole;
  users: IamUserDto[];
  branches: BranchDto[];
  onCreateUser: (req: CreateIamUserRequest) => Promise<void>;
  onUpdateUser: (userId: string, req: UpdateIamUserRequest) => Promise<void>;
}

const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Owner / Director',
  procurement_manager: 'Procurement Manager',
  warehouse_manager: 'Warehouse / Storekeeper',
  accounts_manager: 'Accounts / Biller',
  salesperson: 'Salesperson',
  external_ca: 'External CA (Read-Only)',
};

export function IamView({
  api,
  currentRole,
  users,
  branches,
  onCreateUser,
  onUpdateUser,
}: IamViewProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('accounts_manager');
  const [branchId, setBranchId] = useState('');
  const [limitRs, setLimitRs] = useState('25000');
  const [submitting, setSubmitting] = useState(false);
  const [policy, setPolicy] = useState<ErpPolicySettingsDto | null>(null);
  const [policySaved, setPolicySaved] = useState(false);

  const isOwner = currentRole === 'owner';

  useEffect(() => {
    api.getPolicySettings().then(setPolicy).catch(() => {});
  }, [api]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName || !email) return;
    setSubmitting(true);
    try {
      await onCreateUser({
        fullName,
        email,
        role,
        branchId: branchId || undefined,
        approvalLimitPaise: paiseFromRupeesInput(limitRs),
        mfaEnabled: role === 'owner' || role === 'external_ca',
      });
      setFullName('');
      setEmail('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* Current Session Identity Banner */}
      <section className="erp-panel" aria-labelledby="iam-session-heading">
        <div className="erp-panel-header">
          <h2 id="iam-session-heading" className="erp-panel-title">
            <ShieldCheck size={15} strokeWidth={1.7} />
            Active Staff Session & Access Boundaries
          </h2>
          <StatusStamp status={isOwner ? 'FULL OWNER AUTHORITY' : 'ROLE-SCOPED ACCESS'} />
        </div>
        <div className="erp-panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', fontSize: '0.82rem' }}>
          <div>
            <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Signed-In Role</div>
            <div style={{ fontWeight: 700, marginTop: '0.15rem' }}>{ROLE_LABELS[currentRole]}</div>
          </div>
          <div>
            <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Company Data Security</div>
            <div style={{ fontWeight: 600, marginTop: '0.15rem' }}>Isolated Company Workspace</div>
          </div>
          <div>
            <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Access Control</div>
            <div style={{ fontWeight: 600, marginTop: '0.15rem' }}>Role-Locked Staff Sign-In</div>
          </div>
          <div>
            <div style={{ color: 'var(--ink-3)', fontSize: '0.72rem' }}>Approval Rule</div>
            <div style={{ marginTop: '0.15rem' }}>POs above staff limit escalate to Owner</div>
          </div>
        </div>
      </section>

      {/* Operator Powers Table */}
      <section className="erp-panel" aria-labelledby="iam-users-heading">
        <div className="erp-panel-header">
          <h2 id="iam-users-heading" className="erp-panel-title">
            <Lock size={15} strokeWidth={1.7} />
            Staff Directory, Approval Limits & Permissions ({users.length})
          </h2>
          {!isOwner && (
            <span style={{ fontSize: '0.75rem', color: 'var(--warn-tx)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <ShieldAlert size={13} />
              Only the Owner can modify staff permissions
            </span>
          )}
        </div>
        <div className="erp-table-wrap">
          <table className="erp-table erp-table-grid">
            <thead>
              <tr>
                <th>Operator Name</th>
                <th>Role</th>
                <th>Branch Scope</th>
                <th className="num">PO Approval Limit</th>
                <th>MFA</th>
                <th>Allowed Modules / Actions</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{u.fullName}</div>
                    <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--ink-3)' }}>
                      {u.email}
                    </div>
                  </td>
                  <td>{ROLE_LABELS[u.role]}</td>
                  <td>
                    <div>{u.branchName}</div>
                    {u.accessExpiresAt && (
                      <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--warn-tx)' }}>
                        Expires: {u.accessExpiresAt}
                      </div>
                    )}
                  </td>
                  <td className="num" style={{ fontWeight: 700 }}>
                    {BigInt(u.approvalLimitPaise) >= 1_000_000_000n
                      ? 'Unlimited'
                      : formatInr(u.approvalLimitPaise)}
                  </td>
                  <td>
                    <StatusStamp status={u.mfaEnabled ? 'MFA ON' : 'MFA OFF'} />
                  </td>
                  <td className="mono" style={{ fontSize: '0.71rem', color: 'var(--ink-2)' }}>
                    {u.permissions.join(', ')}
                  </td>
                  <td>
                    <StatusStamp status={u.isActive ? 'ACTIVE' : 'DISABLED'} />
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                      {isOwner && u.role !== 'owner' && (
                        <>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() =>
                              void onUpdateUser(u.id, {
                                approvalLimitPaise:
                                  BigInt(u.approvalLimitPaise) === 5_000_000n
                                    ? '10000000'
                                    : '5000000',
                              })
                            }
                            title="Toggle PO approval limit between ₹50,000 and ₹1,00,000"
                          >
                            Adjust Limit
                          </button>
                          <button
                            type="button"
                            className="erp-btn erp-btn-sm"
                            onClick={() => void onUpdateUser(u.id, { isActive: !u.isActive })}
                          >
                            {u.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Operator Form (Owner Only) */}
      {isOwner && (
        <section className="erp-panel" aria-labelledby="iam-add-heading">
          <div className="erp-panel-header">
            <h2 id="iam-add-heading" className="erp-panel-title">
              <UserPlus size={15} strokeWidth={1.7} />
              Add New Operator / Staff / External CA
            </h2>
          </div>
          <form className="erp-panel-body form-grid" onSubmit={(e) => void handleCreate(e)} style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="iam-name">Full Name</label>
              <input
                id="iam-name"
                className="erp-input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Ramesh Kulkarni"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="iam-email">Work Email</label>
              <input
                id="iam-email"
                type="email"
                className="erp-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ramesh@apexmed.in"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="iam-role">Role Template</label>
              <select
                id="iam-role"
                className="erp-select"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
              >
                {Object.entries(ROLE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="iam-branch">Branch Scope</label>
              <select
                id="iam-branch"
                className="erp-select"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="iam-limit">PO Approval Limit (₹)</label>
              <input
                id="iam-limit"
                type="number"
                min={0}
                className="erp-input mono"
                value={limitRs}
                onChange={(e) => setLimitRs(e.target.value)}
              />
            </div>
            <div>
              <button type="submit" className="erp-btn erp-btn-primary" disabled={submitting}>
                {submitting ? 'Adding...' : '+ Add Operator'}
              </button>
            </div>
          </form>
        </section>
      )}

      {policy && (
        <section className="erp-panel" style={{ marginTop: '1rem' }}>
          <div className="erp-panel-header">
            <h3 className="erp-panel-title">Business Guardrails & Approval Policies</h3>
            {policySaved && <span className="badge badge-ok">Policy Saved</span>}
          </div>
          <div className="erp-panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', alignItems: 'end' }}>
            <div className="field">
              <label>Max Staff Discount (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                disabled={!isOwner}
                className="erp-input mono"
                value={policy.maxSalesDiscountPct}
                onChange={(e) => setPolicy({ ...policy, maxSalesDiscountPct: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Customer Credit Limit Check</label>
              <select
                disabled={!isOwner}
                className="erp-select"
                value={policy.creditLimitMode}
                onChange={(e) => setPolicy({ ...policy, creditLimitMode: e.target.value as 'BLOCK' | 'WARN' })}
              >
                <option value="BLOCK">Block Over-Limit Bills</option>
                <option value="WARN">Warn Only</option>
              </select>
            </div>
            <div className="field">
              <label>Default Payment Terms (Days)</label>
              <input
                type="number"
                min={0}
                disabled={!isOwner}
                className="erp-input mono"
                value={policy.defaultPaymentTermsDays}
                onChange={(e) => setPolicy({ ...policy, defaultPaymentTermsDays: Number(e.target.value) })}
              />
            </div>
            {isOwner && (
              <div>
                <button
                  type="button"
                  className="erp-btn erp-btn-primary"
                  onClick={async () => {
                    const updated = await api.updatePolicySettings(policy);
                    setPolicy(updated);
                    setPolicySaved(true);
                    setTimeout(() => setPolicySaved(false), 2000);
                  }}
                >
                  Save Guardrails
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
}
