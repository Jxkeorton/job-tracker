import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { totalPages } from '../lib/forms';

export const errorText = 'text-danger font-semibold';

const navLink = ({ isActive }: { isActive: boolean }) =>
  `my-2 shrink-0 rounded-full px-4 py-2 font-display text-base font-semibold no-underline decoration-transparent ${
    isActive ? 'bg-hivis text-ink' : 'text-paper hover:bg-paper/15 hover:text-paper'
  }`;

export function Layout() {
  const { session, logout } = useAuth();
  const office = session?.user.role === 'owner' || session?.user.role === 'office';
  return (
    <>
      <header className="bg-ink text-paper shadow-lg">
        <div className="flex items-center justify-between gap-3 px-2 sm:px-4">
          <nav aria-label="Main" className="flex overflow-x-auto">
            <NavLink to="/" end className={navLink}>
              Home
            </NavLink>
            {!office && (
              <NavLink to="/my-jobs" className={navLink}>
                My jobs
              </NavLink>
            )}
            {office && (
              <>
                <NavLink to="/board" className={navLink}>
                  Board
                </NavLink>
                <NavLink to="/jobs" className={navLink}>
                  Jobs
                </NavLink>
                <NavLink to="/customers" className={navLink}>
                  Customers
                </NavLink>
                <NavLink to="/sites" className={navLink}>
                  Sites
                </NavLink>
              </>
            )}
          </nav>
          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden text-sm sm:inline">{session?.user.name}</span>
            <button
              onClick={() => void logout()}
              className="min-h-9 border-paper/40 bg-transparent px-4 py-1 text-sm text-paper shadow-none hover:bg-paper/15"
            >
              Log out
            </button>
          </div>
        </div>
        <div className="hazard h-1" aria-hidden="true" />
      </header>
      <Outlet />
    </>
  );
}

export function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="mb-4 block">
      <div className="mb-1.5 text-sm font-bold text-muted">{label}</div>
      {children}
      {error && (
        <div role="alert" className={`${errorText} mt-1 text-sm`}>
          {error}
        </div>
      )}
    </label>
  );
}

/** Search box that updates its parent after a short pause in typing. */
export function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => text !== value && onChange(text), 300);
    return () => clearTimeout(id);
  }, [text, value, onChange]);
  return (
    <input
      type="search"
      className="max-w-sm"
      placeholder="Search…"
      aria-label="Search"
      value={text}
      onChange={(e) => setText(e.target.value)}
    />
  );
}

export function Pager({
  page: current,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const last = totalPages(total, pageSize);
  return (
    <p className="meta flex flex-wrap items-center gap-3">
      <button disabled={current <= 1} onClick={() => onPage(current - 1)}>
        Previous
      </button>
      <span>
        Page {current} of {last} ({total} total)
      </span>
      <button disabled={current >= last} onClick={() => onPage(current + 1)}>
        Next
      </button>
    </p>
  );
}

export function ListHeader({
  title,
  addTo,
  addLabel,
}: {
  title: string;
  addTo: string;
  addLabel: string;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="mb-0">{title}</h1>
      <Link
        to={addTo}
        className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 font-semibold text-white no-underline shadow-md hover:bg-hivis-deep hover:text-ink"
      >
        + {addLabel}
      </Link>
    </div>
  );
}
