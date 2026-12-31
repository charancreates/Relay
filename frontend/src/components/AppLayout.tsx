import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Activity,
  Bell,
  CheckCircle2,
  CheckSquare,
  FolderKanban,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Users,
  X,
} from 'lucide-react'
import { useNotificationPopups, useUnreadNotificationCount } from '../hooks/useNotifications'
import { useAuth } from '../lib/auth'
import { getInitials } from '../lib/format'
import { RoleBadge } from './Badges'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, minRole: null },
  { to: '/my-tasks', label: 'My Tasks', icon: CheckCircle2, end: false, minRole: null },
  { to: '/projects', label: 'Projects', icon: FolderKanban, end: false, minRole: null },
  { to: '/tasks', label: 'All Tasks', icon: CheckSquare, end: false, minRole: null },
  { to: '/notifications', label: 'Notifications', icon: Bell, end: false, minRole: null },
  { to: '/workload', label: 'Workload', icon: Activity, end: false, minRole: 'manager' },
  { to: '/team', label: 'Team', icon: Users, end: false, minRole: null },
  { to: '/activity', label: 'Activity Log', icon: ScrollText, end: false, minRole: 'admin' },
]

function UnreadBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span
      aria-label={`${count} unread`}
      className="rounded-full bg-orange-700 px-1.5 py-0.5 text-[11px] leading-none font-bold text-white tabular-nums"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

export function AppLayout() {
  const { user, isAdmin, isManagerOrAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const unreadCount = useUnreadNotificationCount()
  useNotificationPopups()
  const [mobileOpen, setMobileOpen] = useState(false)
  const visibleNavItems = NAV_ITEMS.filter(({ minRole }) => {
    if (minRole === 'admin') return isAdmin
    return minRole === null || isManagerOrAdmin
  })

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-[0_4px_12px_-2px_rgba(194,65,12,0.45)]">
          <Layers className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <p className="text-[15px] font-bold tracking-tight text-stone-900">Relay</p>
          <p className="truncate text-[11px] font-medium text-stone-500">
            {user?.organization?.name ?? 'Workspace'}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Main navigation">
        {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-white text-stone-900 shadow-[0_1px_3px_rgba(28,25,23,0.08)] ring-1 ring-stone-200/80'
                  : 'text-stone-600 hover:bg-stone-200/55 hover:text-stone-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`h-4.5 w-4.5 transition-colors ${
                    isActive ? 'text-orange-700' : 'text-stone-400 group-hover:text-stone-700'
                  }`}
                />
                <span className="flex-1">{label}</span>
                {to === '/notifications' && <UnreadBadge count={unreadCount} />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {user && (
        <div className="border-t border-stone-200/90 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-stone-200/90 text-xs font-semibold text-stone-700 ring-1 ring-stone-300/70">
              {getInitials(user.full_name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-stone-900">{user.full_name}</p>
              <p className="truncate text-xs text-stone-500">{user.email}</p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <RoleBadge role={user.role} />
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-200/60 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F5F3EE]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-stone-200/90 bg-[#ECE9E1] lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile header */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-stone-200/90 bg-[#F5F3EE]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm">
            <Layers className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-stone-900">Relay</span>
        </div>
        <div className="flex items-center gap-1">
          <Link
            to="/notifications"
            className="flex items-center gap-1 rounded-lg p-2 text-stone-600 hover:bg-stone-200/60"
            aria-label={`Notifications, ${unreadCount} unread`}
          >
            <Bell className="h-5 w-5" />
            <UnreadBadge count={unreadCount} />
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-stone-600 hover:bg-stone-200/60"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-stone-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-64 flex-col bg-[#ECE9E1] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/60"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
