import { useEffect, useState, type FormEvent } from 'react';
import { RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type { AdminUserSummary, UserRole } from '@eventsync/shared';
import { PaperNotice } from '../components/paper/PaperNotice';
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
  CUSTOMER: 'border-ink-950/20 bg-ink-950/5 text-ink-950/60',
  ORGANIZER: 'border-coral-500/50 bg-coral-500/10 text-coral-600',
  ADMIN: 'border-ink-950 bg-ink-950 text-ivory-100',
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
          setError(
            caught instanceof ApiError
              ? caught.message
              : 'Could not load users right now.',
          );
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
      setUsers((current) =>
        current.map((entry) => (entry.id === user.id ? response.user : entry)),
      );
      setRoleDrafts((current) => ({ ...current, [user.id]: response.user.role }));
      setNotice({ tone: 'success', text: response.message });
    } catch (caught) {
      setNotice({
        tone: 'error',
        text:
          caught instanceof ApiError ? caught.message : 'Could not change this role right now.',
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
      title={
        <>
          People, with
          <br />
          <span className="italic text-coral-600">clear permissions.</span>
        </>
      }
      description="Change a role only when it is genuinely needed. Every change is audited and revokes that account's refresh sessions so old privileges cannot linger."
    >
      {notice ? (
        <PaperNotice tone={notice.tone} className="mb-6">
          {notice.text}
        </PaperNotice>
      ) : null}

      <form
        onSubmit={applySearch}
        className="grid gap-4 border-y border-ink-950/15 py-4 sm:grid-cols-[minmax(0,1fr)_200px_auto] sm:items-end"
        role="search"
      >
        <div>
          <label
            htmlFor="admin-user-search"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Search name or email
          </label>
          <div className="mt-2 flex items-center gap-2 border-b border-ink-950/20 focus-within:border-coral-500">
            <Search size={13} className="shrink-0 text-ink-950/35" aria-hidden="true" />
            <input
              id="admin-user-search"
              type="search"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="e.g. asha or organizer@eventsync.dev"
              className="w-full bg-transparent py-2.5 text-[13px] text-ink-950 outline-none placeholder:text-ink-950/30"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="admin-user-role"
            className="block font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/55"
          >
            Role filter
          </label>
          <select
            id="admin-user-role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value as '' | UserRole);
              setOffset(0);
            }}
            className="mt-2 w-full border-b border-ink-950/20 bg-transparent py-2.5 text-[13px] text-ink-950 outline-none focus:border-coral-500"
          >
            <option value="">All roles</option>
            <option value="CUSTOMER">Customer</option>
            <option value="ORGANIZER">Organizer</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>

        <button
          type="submit"
          className="h-10 border border-ink-950 bg-ink-950 px-5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-ivory-100 transition-colors hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500"
        >
          Apply search
        </button>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-ink-950/15 pb-3">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-950/50">
          {loading ? 'Loading users' : `${total} ${total === 1 ? 'account' : 'accounts'}`}
        </p>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Showing {rangeStart}–{rangeEnd}
        </p>
      </div>

      {error ? (
        <PaperNotice tone="error" className="mt-6">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-3 inline-flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.16em] underline decoration-coral-500 underline-offset-4"
          >
            <RefreshCw size={11} />
            Try again
          </button>
        </PaperNotice>
      ) : loading ? (
        <div className="mt-5 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-16 animate-pulse bg-ink-950/5" />
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="mt-6 border border-dashed border-ink-950/20 px-6 py-14 text-center">
          <p className="font-display text-3xl tracking-[-0.03em]">No accounts match.</p>
          <p className="mt-3 text-[13px] text-ink-950/55">
            Try a broader search or clear the role filter.
          </p>
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <caption className="sr-only">
              Platform accounts with role, activity counts, and last sign-in
            </caption>
            <thead>
              <tr className="border-b border-ink-950/15">
                {['Account', 'Role', 'Activity', 'Last sign-in', 'Joined', 'Change role'].map(
                  (heading) => (
                    <th
                      key={heading}
                      scope="col"
                      className="py-2 pr-4 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-ink-950/40"
                    >
                      {heading}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-950/10">
              {users.map((user) => {
                const draftRole = roleDrafts[user.id] ?? user.role;
                const isSelf = currentUser?.id === user.id;
                const selfDemotion = isSelf && draftRole !== 'ADMIN';
                const changed = draftRole !== user.role;
                const busy = busyId === user.id;

                return (
                  <tr key={user.id} className="align-middle">
                    <td className="py-3 pr-4">
                      <p className="text-[12px] font-medium text-ink-950">
                        {user.name}
                        {isSelf ? (
                          <span className="ml-2 font-mono text-[7px] uppercase tracking-[0.14em] text-coral-600">
                            You
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ink-950/45">{user.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={cn(
                          'inline-flex border px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.14em]',
                          roleStyles[user.role],
                        )}
                      >
                        {roleLabels[user.role]}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[9px] leading-5 text-ink-950/55">
                      {user.counts.eventsOwned} events
                      <br />
                      {user.counts.bookingsMade} bookings
                    </td>
                    <td className="py-3 pr-4 font-mono text-[9px] leading-5 text-ink-950/45">
                      {user.lastLoginAt ? formatDateTime(user.lastLoginAt) : 'Never'}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[9px] uppercase tracking-[0.06em] text-ink-950/40">
                      {formatUpdatedAt(user.createdAt)}
                    </td>
                    <td className="py-3">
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
                          className="h-9 border border-ink-950/20 bg-transparent px-2 font-mono text-[9px] uppercase tracking-[0.1em] text-ink-950 outline-none focus:border-coral-500 disabled:opacity-50"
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
                          className="inline-flex h-9 items-center gap-1.5 border border-ink-950/25 px-3 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coral-500 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <ShieldCheck size={11} />
                          {busy ? 'Saving' : 'Save'}
                        </button>
                      </div>
                      {selfDemotion ? (
                        <p className="mt-1 font-mono text-[7px] uppercase tracking-[0.1em] text-coral-600">
                          Self-demotion blocked
                        </p>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="mt-6 flex items-center justify-between gap-3 border-t border-ink-950/15 pt-4">
        <button
          type="button"
          onClick={() => setOffset((current) => Math.max(0, current - PAGE_SIZE))}
          disabled={offset === 0 || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Previous
        </button>
        <p className="font-mono text-[8px] uppercase tracking-[0.14em] text-ink-950/35">
          Page {Math.floor(offset / PAGE_SIZE) + 1} of{' '}
          {Math.max(1, Math.ceil(total / PAGE_SIZE))}
        </p>
        <button
          type="button"
          onClick={() => setOffset((current) => current + PAGE_SIZE)}
          disabled={offset + PAGE_SIZE >= total || loading}
          className="h-9 border border-ink-950/25 px-4 font-mono text-[8px] font-semibold uppercase tracking-[0.14em] text-ink-950 transition-colors hover:border-coral-500 hover:text-coral-600 disabled:cursor-not-allowed disabled:opacity-35"
        >
          Next
        </button>
      </div>
    </AdminLayout>
  );
}
