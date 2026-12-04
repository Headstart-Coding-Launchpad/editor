import React, { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { firestore, functions } from '../shared/firebase'
import { useAuth } from '../auth/useAuth'
import { AdminBadge, AdminCell, AdminTable } from './AdminUi'
import { normaliseHandle } from '../shared/sessionKey'

const createAccount = httpsCallable(functions, 'createAccount')
const setUserRole = httpsCallable(functions, 'setUserRole')
const setUserHandle = httpsCallable(functions, 'setUserHandle')
const disableAccount = httpsCallable(functions, 'disableAccount')
const enableAccount = httpsCallable(functions, 'enableAccount')
const deleteAccount = httpsCallable(functions, 'deleteAccount')
const updateAccountPassword = httpsCallable(functions, 'updateAccountPassword')

export default function AccountManagement() {
  const { user: currentUser } = useAuth()
  const [accounts, setAccounts] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [newRole, setNewRole] = useState('teacher')
  const [newHandle, setNewHandle] = useState('')
  // Handle being edited per account id (a tutor's short word for their own live class and links).
  const [handleDrafts, setHandleDrafts] = useState({})
  const [formError, setFormError] = useState(null)
  const [formLoading, setFormLoading] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [snapshotError, setSnapshotError] = useState(null)
  const [passwordAccountId, setPasswordAccountId] = useState(null)
  const [passwordValue, setPasswordValue] = useState('')

  useEffect(() => {
    return onSnapshot(
      collection(firestore, 'users'),
      (snap) => {
        setSnapshotError(null)
        setAccounts(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
      },
      (err) => setSnapshotError(err.message)
    )
  }, [])

  async function handleCreate(e) {
    e.preventDefault()
    // Tutor privacy: every tutor runs their own class under their link name (handle).
    if (newRole === 'teacher' && !normaliseHandle(newHandle)) {
      setFormError('A tutor needs a link name: 2-20 lower-case letters or numbers, no spaces.')
      return
    }
    setFormError(null)
    setFormLoading(true)
    try {
      await createAccount({
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        displayName: newDisplayName.trim(),
        handle: newHandle.trim(),
      })
      setNewEmail('')
      setNewPassword('')
      setNewDisplayName('')
      setNewRole('teacher')
      setNewHandle('')
      setShowForm(false)
    } catch (err) {
      setFormError(err.message)
    } finally {
      setFormLoading(false)
    }
  }

  async function handleAction(fn, payload, label) {
    setActionError(null)
    try {
      await fn(payload)
    } catch (err) {
      setActionError(`${label}: ${err.message}`)
    }
  }

  async function handlePasswordReset(account) {
    if (passwordValue.length < 8) {
      setActionError('Set password: password must be at least 8 characters.')
      return
    }
    setActionError(null)
    try {
      await updateAccountPassword({ uid: account.id, password: passwordValue })
      setPasswordAccountId(null)
      setPasswordValue('')
    } catch (err) {
      setActionError(`Set password: ${err.message}`)
    }
  }

  return (
    <section style={s.section}>
      <div style={s.header}>
        <h2 style={s.title}>Account Management</h2>
        <button
          className="btn-primary"
          style={s.addBtn}
          onClick={() => {
            setShowForm((v) => !v)
            setFormError(null)
          }}
        >
          {showForm ? 'Cancel' : 'Add Account'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} style={s.form}>
          <h3 style={s.formTitle}>New Account</h3>
          <div style={s.formRow}>
            <div style={s.field}>
              <label style={s.label}>Display Name</label>
              <input
                style={s.input}
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Ms Smith"
              />
            </div>
            <div style={s.field}>
              <label style={s.label}>Email</label>
              <input
                style={s.input}
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="teacher@school.co.uk"
              />
            </div>
          </div>
          <div style={s.formRow}>
            <div style={s.field}>
              <label style={s.label}>Password</label>
              <input
                style={s.input}
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div style={s.field}>
              <label style={s.label} htmlFor="new-account-role">
                Role
              </label>
              <select
                id="new-account-role"
                style={s.select}
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
              >
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div style={s.formRow}>
            <div style={s.field}>
              <label style={s.label} htmlFor="new-account-handle">
                Link name (handle){newRole === 'teacher' ? '' : ' (optional)'}
              </label>
              <input
                id="new-account-handle"
                style={s.input}
                value={newHandle}
                maxLength={20}
                required={newRole === 'teacher'}
                onChange={(e) => setNewHandle(e.target.value)}
                placeholder="sam"
              />
              <small>
                A short word for this tutor&apos;s own class and links (2-20 lower-case letters or
                numbers); every tutor needs one. It can&apos;t change once links are posted.
              </small>
            </div>
          </div>
          {formError && <p style={s.error}>{formError}</p>}
          <button
            className="btn-secondary"
            style={s.submitBtn}
            type="submit"
            disabled={formLoading}
          >
            {formLoading ? 'Creating…' : 'Create Account'}
          </button>
        </form>
      )}

      {snapshotError && <p style={s.error}>Could not load accounts: {snapshotError}</p>}
      {actionError && <p style={s.error}>{actionError}</p>}

      <AdminTable headers={['Name', 'Email', 'Role', 'Handle', 'Status', 'Actions']}>
        {accounts.length === 0 && (
          <tr>
            <AdminCell colSpan={6} style={{ color: '#888', textAlign: 'center' }}>
              No accounts yet.
            </AdminCell>
          </tr>
        )}
        {accounts.map((account) => (
          <tr key={account.id}>
            <AdminCell>{account.displayName || '—'}</AdminCell>
            <AdminCell>{account.email}</AdminCell>
            <AdminCell>
              <select
                style={s.roleSelect}
                value={account.role}
                disabled={account.id === currentUser?.uid}
                onChange={(e) =>
                  handleAction(setUserRole, { uid: account.id, role: e.target.value }, 'Set role')
                }
              >
                <option value="teacher">Teacher</option>
                <option value="admin">Admin</option>
              </select>
            </AdminCell>
            <AdminCell>
              <div style={s.actionsCell}>
                <input
                  style={{ ...s.input, width: 110 }}
                  aria-label={`Handle for ${account.displayName || account.email}`}
                  maxLength={20}
                  value={handleDrafts[account.id] ?? account.handle ?? ''}
                  onChange={(e) =>
                    setHandleDrafts((drafts) => ({ ...drafts, [account.id]: e.target.value }))
                  }
                />
                {(handleDrafts[account.id] ?? account.handle ?? '') !== (account.handle ?? '') && (
                  <button
                    className="btn-ghost-outline"
                    style={s.actionBtn}
                    onClick={() =>
                      handleAction(
                        setUserHandle,
                        { uid: account.id, handle: handleDrafts[account.id] },
                        'Set handle'
                      ).then(() =>
                        setHandleDrafts((drafts) => {
                          const { [account.id]: _done, ...rest } = drafts
                          return rest
                        })
                      )
                    }
                  >
                    Save
                  </button>
                )}
              </div>
            </AdminCell>
            <AdminCell>
              <AdminBadge
                style={{
                  background: account.disabled ? '#e5e7eb' : '#dcfce7',
                  color: account.disabled ? '#6b7280' : '#15803d',
                }}
              >
                {account.disabled ? 'Disabled' : 'Active'}
              </AdminBadge>
            </AdminCell>
            <AdminCell>
              <div style={s.actionsCell}>
                {account.disabled ? (
                  <button
                    className="btn-ghost-outline"
                    style={s.actionBtn}
                    disabled={account.id === currentUser?.uid}
                    onClick={() => handleAction(enableAccount, { uid: account.id }, 'Enable')}
                  >
                    Enable
                  </button>
                ) : (
                  <button
                    className="btn-ghost-outline"
                    style={s.actionBtn}
                    disabled={account.id === currentUser?.uid}
                    onClick={() => handleAction(disableAccount, { uid: account.id }, 'Disable')}
                  >
                    Disable
                  </button>
                )}
                <button
                  className="btn-danger"
                  style={s.actionBtn}
                  disabled={account.id === currentUser?.uid}
                  onClick={() => {
                    if (window.confirm(`Permanently delete ${account.email}?`)) {
                      handleAction(deleteAccount, { uid: account.id }, 'Delete')
                    }
                  }}
                >
                  Delete
                </button>
                <button
                  className="btn-ghost-outline"
                  style={s.actionBtn}
                  disabled={account.id === currentUser?.uid}
                  onClick={() => {
                    setPasswordAccountId((id) => (id === account.id ? null : account.id))
                    setPasswordValue('')
                  }}
                >
                  Password
                </button>
              </div>
              {passwordAccountId === account.id && (
                <div style={s.passwordResetRow}>
                  <input
                    style={s.passwordInput}
                    type="password"
                    minLength={8}
                    value={passwordValue}
                    onChange={(e) => setPasswordValue(e.target.value)}
                    placeholder="New password"
                  />
                  <button
                    className="btn-secondary"
                    style={s.actionBtn}
                    onClick={() => handlePasswordReset(account)}
                  >
                    Set
                  </button>
                </div>
              )}
            </AdminCell>
          </tr>
        ))}
      </AdminTable>

      {accounts.length > 0 && (
        <p style={s.note}>Role and disable/delete actions are unavailable for your own account.</p>
      )}
    </section>
  )
}

const s = {
  section: { display: 'flex', flexDirection: 'column', gap: 16 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  title: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '1.1rem',
    color: 'var(--colour-text)',
    margin: 0,
  },
  addBtn: { padding: '8px 18px', fontSize: '0.88rem' },
  form: {
    background: '#f9fafb',
    border: '1.5px solid #e5e7eb',
    borderRadius: 8,
    padding: '20px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  formTitle: {
    fontFamily: 'var(--font-title)',
    fontWeight: 700,
    fontSize: '0.95rem',
    color: 'var(--colour-text)',
    margin: 0,
  },
  formRow: { display: 'flex', gap: 12 },
  field: { flex: 1, display: 'flex', flexDirection: 'column', gap: 4 },
  label: {
    fontFamily: 'var(--font-body)',
    fontWeight: 600,
    fontSize: '0.82rem',
    color: 'var(--colour-text)',
  },
  input: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
    padding: '8px 10px',
    border: '1.5px solid #d1d5db',
    borderRadius: 6,
    outline: 'none',
    color: 'var(--colour-text)',
    background: '#fff',
  },
  select: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.9rem',
    padding: '8px 10px',
    border: '1.5px solid #d1d5db',
    borderRadius: 6,
    outline: 'none',
    color: 'var(--colour-text)',
    background: '#fff',
    cursor: 'pointer',
  },
  submitBtn: { alignSelf: 'flex-start', padding: '8px 20px', fontSize: '0.9rem' },
  error: { fontFamily: 'var(--font-body)', fontSize: '0.85rem', color: '#dc2626', margin: 0 },
  roleSelect: {
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
    padding: '4px 6px',
    border: '1px solid #d1d5db',
    borderRadius: 4,
    cursor: 'pointer',
    background: '#fff',
  },
  actionBtn: { padding: '4px 10px', fontSize: '0.82rem' },
  actionsCell: { display: 'flex', gap: 6, flexWrap: 'wrap' },
  passwordResetRow: { display: 'flex', gap: 6, marginTop: 8 },
  passwordInput: {
    width: 150,
    fontFamily: 'var(--font-body)',
    fontSize: '0.85rem',
    padding: '5px 8px',
    border: '1px solid #d1d5db',
    borderRadius: 4,
  },
  note: { fontFamily: 'var(--font-body)', fontSize: '0.78rem', color: '#9ca3af', margin: 0 },
}
