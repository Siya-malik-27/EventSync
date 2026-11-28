import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type { AdminUserSummary, UserRole } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
import { buttonStyles } from '../components/ui/button-styles';
import { AdminLayout } from '../features/admin/AdminLayout';
import { changeUserRole, listAdminUsers } from '../features/admin/admin-api';
import { useAuth } from '../features/auth/useAuth';
import { formatDateTime, formatUpdatedAt } from '../features/events/event-format';
import { ApiError } from '../lib/api';
import { cn } from '../lib/cn';

const roleLabels: Record<UserRole, string> = {
  CUSTOMER: 'Customer',
  ORGANIZER: 'Organizer',
  ADMIN: 'Admin',
};

const roleStyles: Record<UserRole, string> = {
  CUSTOMER: 'border-line-strong bg-surface-soft text-ink-600',
  ORGANIZER: 'border-accent-strong/20 bg-accent-wash-soft text-action-hover',
  ADMIN: 'border-action bg-action text-on-action',
};

const PAGE_SIZE = 25;

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'' | UserRole>('');
  const [offset, setOffset] = useState(0);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, UserRole>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await listAdminUsers({
          q: q || undefined,
          role: role || undefined,
          limit: PAGE_SIZE,
          offset,
        });

        if (!active) return;
        setUsers(response.users);
        setTotal(response.total);
        setRoleDrafts(
          Object.fromEntries(response.users.map((entry) => [entry.id, entry.role])) as Record<
            string,
            UserRole
          >,
        );
      } catch (caught) {
        if (active) {
          setError(caught instanceof ApiError ? caught.message : 'Could not load users right now.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [q, role, offset, reloadKey]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setQ(searchInput.trim());
  }

  async function saveRole(user: AdminUserSummary) {
    const nextRole = roleDrafts[user.id];

    if (!nextRole || nextRole === user.role) return;

    const confirmed = window.confirm(
      `Change ${user.name}'s role from ${roleLabels[user.role]} to ${roleLabels[nextRole]}?\n\nTheir active refresh sessions will be revoked immediately.`,
    );

    if (!confirmed) return;

    setBusyId(user.id);
    setNotice(null);

    try {
      const response = await changeUserRole(user.id, { role: nextRole });
      setUsers((current) => current.map((entry) => (entry.id === user.id ? response.user : entry)));
      setRoleDrafts((current) => ({ ...current, [user.id]: response.user.role }));
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text: caught instanceof ApiError ? caught.message : 'Could not change this role right now.',
      });
      setRoleDrafts((current) => ({ ...current, [user.id]: user.role }));
    } finally {
      setBusyId(null);
    }
  }

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + users.length, total);

  return (
    <AdminLayout
      eyebrow="Accounts"
      title="People, with clear permissions."
      description="Change a role only when it is genuinely needed. Every change is audited and revokes that account's refresh sessions so old privileges cannot linger."
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-5">
          {notice.text}
        </PaperNotice>
      ) : null}

      <form
        onSubmit={applySearch}
        className="rounded-2xl border border-line bg-surface p-4 shadow-[var(--shadow-card)] sm:p-5"
        role="search"
      >
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end">
          <div>
            <label htmlFor="admin-user-search" className="field-label">
              Search name or email
            </label>
            <div className="relative">
              <Search
                size={14}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
                aria-hidden="true"
              />
              <input
                id="admin-user-search"
                type="search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Name or email"
                className="field-input pl-9"
              />
            </div>
          </div>

          <div>
            <label htmlFor="admin-user-role" className="field-label">
              Role filter
            </label>
            <select
              id="admin-user-role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value as '' | UserRole);
                setOffset(0);
              }}
              className="field-input"
            >
              <option value="">All roles</option>
              <option value="CUSTOMER">Customer</option>
              <option value="ORGANIZER">Organizer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>

          <button type="submit" className={buttonStyles({ size: 'md' })}>
            Apply search
          </button>
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-ink-700">
          {loading ? 'Loading users…' : `${total} ${total === 1 ? 'account' : 'accounts'}`}
        </p>
        <p className="text-[10px] text-ink-400">
          Showing {rangeStart}–{rangeEnd}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-3 inline-flex items-center gap-2 text-[11px] font-semibold underline underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : loading ? (
        <div className="mt-3 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-16 animate-pulse rounded-xl border border-line bg-surface-soft"
            />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-line-strong bg-surface px-6 py-14 text-center">
          <p className="font-display text-[24px] font-bold tracking-[-0.03em] text-ink-950">
            No accounts match.
          </p>
          <p className="mt-2 text-[12px] text-ink-500">
            Try a broader search or clear the role filter.
          </p>
        </div>
      ) : (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-card)]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <caption className="sr-only">
                Platform accounts with role, activity counts, and last sign-in
              </caption>
              <thead>
                <tr className="border-b border-line">
                  {['Account', 'Role', 'Activity', 'Last sign-in', 'Joined', 'Change role'].map(
                    (heading) => (
                      <th
                        key={heading}
                        scope="col"
                        className="px-3 py-2.5 text-[9px] font-semibold text-ink-400 first:pl-5 last:pr-5"
                      >
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((user) => {
                  const draftRole = roleDrafts[user.id] ?? user.role;
                  const isSelf = currentUser?.id === user.id;
                  const selfDemotion = isSelf && draftRole !== 'ADMIN';
                  const changed = draftRole !== user.role;
                  const busy = busyId === user.id;

                  return (
                    <tr
                      key={user.id}
                      className="align-middle transition-colors hover:bg-surface-soft/50"
                    >
                      <td className="px-3 py-3.5 first:pl-5">
                        <p className="text-[12px] font-medium text-ink-900">
                          {user.name}
                          {isSelf ? (
                            <span className="ml-2 rounded-full bg-volt px-2 py-0.5 text-[9px] font-semibold text-night">
                              You
                            </span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink-400">{user.email}</p>
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={cn(
                            'inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold',
                            roleStyles[user.role],
                          )}
                        >
                          {roleLabels[user.role]}
                        </span>
                      </td>
                      <td className="tabular px-3 py-3.5 text-[10px] leading-5 text-ink-500">
                        {user.counts.eventsOwned} events
                        <br />
                        {user.counts.bookingsMade} bookings
                      </td>
                      <td className="px-3 py-3.5 text-[10px] text-ink-500">
                        {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
                      </td>
                      <td className="px-3 py-3.5 text-[10px] text-ink-400">
                        {formatUpdatedAt(user.createdAt)}
                      </td>
                      <td className="px-3 py-3.5 last:pr-5">
                        <div className="flex items-center gap-2">
                          <label htmlFor={`role-${user.id}`} className="sr-only">
                            Role for {user.name}
                          </label>
                          <select
                            id={`role-${user.id}`}
                            value={draftRole}
                            disabled={busy}
                            onChange={(event) =>
                              setRoleDrafts((current) => ({
                                ...current,
                                [user.id]: event.target.value as UserRole,
                              }))
                            }
                            className="h-9 rounded-lg border border-line-strong bg-surface px-2 text-[11px] text-ink-800 outline-none transition focus:border-accent-strong disabled:opacity-50"
                          >
                            <option value="CUSTOMER">Customer</option>
                            <option value="ORGANIZER">Organizer</option>
                            <option value="ADMIN">Admin</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void saveRole(user)}
                            disabled={!changed || busy || selfDemotion}
                            title={
                              selfDemotion
                                ? 'You cannot remove your own admin access.'
                                : changed
                                  ? 'Save this role change'
                                  : 'Choose a different role first'
                            }
                            className={buttonStyles({
                              variant: 'secondary',
                              size: 'sm',
                              className: 'h-9',
                            })}
                          >
                            <ShieldCheck size={11} />
                            {busy ? 'Saving' : 'Save'}
                          </button>
                        </div>
                        {selfDemotion ? (
                          <p className="mt-1 text-[9px] text-danger-500">Self-demotion blocked</p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Previous
        </button>
        <p className="text-[10px] text-ink-400">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className={buttonStyles({ variant: 'secondary', size: 'sm' })}
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
