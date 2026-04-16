/**
 * InterviewOS — Shared Navbar
 *
 * Phase 2 dropdown — three permanent items, one conditional:
 *   🎨  Practice Whiteboard    → /interview-p2   (always)
 *   🎤  New Interview          → /app             (always)
 *   ⏵  Continue Interview     → /app             (only when active session exists)
 *   📊  Post-Session Analysis  → /analysis-p2    (always)
 *
 * Active-session detection reads localStorage directly (SSR-safe: deferred to useEffect).
 * The CTA button in the top-right also toggles between "New Interview" and "Continue".
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LayoutDashboard, Mic, FileText, Zap, Paintbrush, BarChart3,
  ChevronDown, Menu, X, User, Plus, ClipboardList, Play,
} from 'lucide-react';
import { useUser, SignInButton, UserButton } from '@clerk/nextjs';

// ─── Types ────────────────────────────────────────────────────────────────────

interface NavChild {
  name: string;
  href: string;
  icon: React.ElementType;
  subtitle: string;
  requiresActiveSession?: boolean;
  highlight?: boolean;
}

interface NavItem {
  name: string;
  href?: string;
  icon: React.ElementType;
  children?: NavChild[];
  badge?: string;
}

// ─── Static nav structure ─────────────────────────────────────────────────────

const PHASE2_CHILDREN: NavChild[] = [
  {
    name: 'Practice Whiteboard',
    href: '/interview-p2',
    icon: Paintbrush,
    subtitle: 'Free drawing — no questions, no pressure',
  },
  {
    name: 'New Interview',
    href: '/app',
    icon: Mic,
    subtitle: 'Resume → questions → whiteboard → scorecard',
  },
  {
    name: 'Continue Interview',
    href: '/app',
    icon: Play,
    subtitle: 'Resume where you left off',
    requiresActiveSession: true,
    highlight: true,
  },
  {
    name: 'Post-Session Analysis',
    href: '/analysis-p2',
    icon: BarChart3,
    subtitle: 'Replay · Timeline · Voice stats',
  },
];

const NAV_ITEMS: NavItem[] = [
  { name: 'Dashboard',     href: '/dashboard',  icon: LayoutDashboard },
  { name: 'My Interviews', href: '/interviews', icon: ClipboardList },
  { name: 'Interview',     href: '/app',        icon: Mic },
  { name: 'Analysis',      href: '/analysis',   icon: FileText },
  { name: 'Phase 2', icon: Zap, badge: 'NEW', children: PHASE2_CHILDREN },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function isActive(href: string, pathname: string): boolean {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(href + '/');
}

function isGroupActive(children: NavChild[], pathname: string): boolean {
  return children.some(c => !c.requiresActiveSession && isActive(c.href, pathname));
}

/** Read localStorage directly — no React state, no SSR mismatch */
function checkHasActiveSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const id = localStorage.getItem('ios:active_session_id');
    if (!id) return false;
    const raw = localStorage.getItem(`ios:session:${id}`);
    if (!raw) return false;
    const s = JSON.parse(raw);
    return s.status === 'active' || s.status === 'paused';
  } catch {
    return false;
  }
}

// ─── Logo ─────────────────────────────────────────────────────────────────────

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 flex-shrink-0 group">
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white transition-transform group-hover:scale-105"
        style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)', fontFamily: 'var(--font-mono)', boxShadow: '0 0 12px rgba(99,102,241,.35)' }}
      >IO</div>
      <span className="text-sm font-bold hidden sm:block" style={{ fontFamily: 'var(--font-display)', color: 'var(--os-text)' }}>
        InterviewOS
      </span>
    </Link>
  );
}

// ─── Desktop leaf link ────────────────────────────────────────────────────────

function DesktopNavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = item.href ? isActive(item.href, pathname) : false;
  const Icon = item.icon;
  return (
    <Link
      href={item.href!}
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150"
      style={{
        background: active ? 'rgba(99,102,241,.14)' : 'transparent',
        color: active ? '#818cf8' : 'var(--os-muted)',
        border: active ? '1px solid rgba(99,102,241,.28)' : '1px solid transparent',
      }}
    >
      <Icon size={13} style={{ color: active ? '#818cf8' : 'var(--os-muted)' }} />
      <span style={{ fontFamily: 'var(--font-body)' }}>{item.name}</span>
    </Link>
  );
}

// ─── Desktop Phase 2 dropdown ─────────────────────────────────────────────────

function Phase2Dropdown({ item, pathname }: { item: NavItem; pathname: string }) {
  const [open, setOpen] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<NodeJS.Timeout | null>(null);
  const Icon = item.icon;

  // Refresh session state when dropdown becomes visible
  useEffect(() => { setHasSession(checkHasActiveSession()); }, []);
  useEffect(() => { if (open) setHasSession(checkHasActiveSession()); }, [open]);

  const groupActive = isGroupActive(item.children!, pathname);

  const open_ = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpen(true);
  }, []);
  const close_ = useCallback(() => {
    closeTimer.current = setTimeout(() => setOpen(false), 120);
  }, []);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const click = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('keydown', esc);
    document.addEventListener('mousedown', click);
    return () => { window.removeEventListener('keydown', esc); document.removeEventListener('mousedown', click); };
  }, [open]);

  const visible = item.children!.filter(c => !c.requiresActiveSession || hasSession);

  return (
    <div ref={ref} className="relative" onMouseEnter={open_} onMouseLeave={close_}>
      {/* Trigger */}
      <button
        onClick={() => setOpen(p => !p)}
        aria-expanded={open}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150"
        style={{
          background: groupActive || open ? 'rgba(99,102,241,.14)' : 'transparent',
          color: groupActive || open ? '#818cf8' : 'var(--os-muted)',
          border: groupActive || open ? '1px solid rgba(99,102,241,.28)' : '1px solid transparent',
        }}
      >
        <Icon size={13} style={{ color: groupActive ? '#818cf8' : 'var(--os-muted)', filter: groupActive ? 'drop-shadow(0 0 4px #6366f1)' : 'none' }} />
        <span style={{ fontFamily: 'var(--font-body)' }}>{item.name}</span>
        {item.badge && (
          <span className="text-[9px] font-bold px-1 rounded" style={{ background: 'linear-gradient(90deg,rgba(99,102,241,.3),rgba(129,140,248,.3))', color: '#818cf8', fontFamily: 'var(--font-mono)' }}>
            {item.badge}
          </span>
        )}
        {hasSession && <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: '#10b981' }} />}
        <ChevronDown size={11} style={{ transform: open ? 'rotate(180deg)' : 'none', color: groupActive ? '#818cf8' : 'var(--os-muted)', transition: 'transform .2s' }} />
      </button>

      {/* Panel */}
      <div
        className="absolute top-full left-0 pt-2 z-50"
        onMouseEnter={open_}
        onMouseLeave={close_}
        style={{ pointerEvents: open ? 'auto' : 'none', opacity: open ? 1 : 0, transform: open ? 'translateY(0)' : 'translateY(-6px)', transition: 'opacity .15s ease, transform .15s ease' }}
      >
        <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(13,13,20,.97)', border: '1px solid rgba(99,102,241,.25)', backdropFilter: 'blur(16px)', boxShadow: '0 8px 32px rgba(0,0,0,.5)', minWidth: 252 }}>
          {/* Header */}
          <div className="px-4 py-2.5 flex items-center gap-2" style={{ borderBottom: '1px solid rgba(99,102,241,.12)', background: 'rgba(99,102,241,.06)' }}>
            <Zap size={11} style={{ color: '#818cf8' }} />
            <span className="text-xs font-bold tracking-widest uppercase" style={{ color: '#818cf8', fontFamily: 'var(--font-mono)' }}>
              Phase 2 Features
            </span>
          </div>

          {/* Items */}
          <div className="p-1.5">
            {visible.map(child => {
              const childActive = isActive(child.href, pathname) && child.href !== '/app';
              const isHighlight = !!child.highlight && hasSession;
              const ChildIcon = child.icon;
              return (
                <Link
                  key={child.name}
                  href={child.href}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-100 group"
                  style={{
                    background: isHighlight ? 'rgba(16,185,129,.1)' : childActive ? 'rgba(99,102,241,.14)' : 'transparent',
                    border: isHighlight ? '1px solid rgba(16,185,129,.25)' : '1px solid transparent',
                  }}
                >
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{
                      background: isHighlight ? 'rgba(16,185,129,.15)' : childActive ? 'rgba(99,102,241,.2)' : 'rgba(255,255,255,.04)',
                      border: `1px solid ${isHighlight ? 'rgba(16,185,129,.3)' : childActive ? 'rgba(99,102,241,.35)' : 'rgba(255,255,255,.06)'}`,
                    }}
                  >
                    <ChildIcon size={13} style={{ color: isHighlight ? '#10b981' : childActive ? '#818cf8' : '#64748b' }} className="group-hover:text-indigo-400 transition-colors" />
                  </div>
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <span className="text-xs font-medium leading-none" style={{ fontFamily: 'var(--font-body)', color: isHighlight ? '#10b981' : childActive ? '#818cf8' : 'var(--os-text)' }}>
                      {child.name}
                    </span>
                    <span className="text-[10px] leading-none truncate" style={{ color: isHighlight ? '#059669' : 'var(--os-muted)' }}>
                      {child.subtitle}
                    </span>
                  </div>
                  {(childActive || isHighlight) && (
                    <div className="ml-auto w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: isHighlight ? '#10b981' : '#818cf8', animation: isHighlight ? 'pulse 2s infinite' : 'none' }} />
                  )}
                </Link>
              );
            })}
          </div>

          {/* Footer */}
          <div className="px-4 py-2 flex items-center gap-1.5" style={{ borderTop: '1px solid rgba(99,102,241,.08)' }}>
            <div className="w-1.5 h-1.5 rounded-full" style={{ background: hasSession ? '#10b981' : '#334155', animation: hasSession ? 'pulse 2s infinite' : 'none' }} />
            <span className="text-[10px]" style={{ color: '#475569', fontFamily: 'var(--font-mono)' }}>
              {hasSession ? 'Active session saved — continue anytime' : 'WebSocket live · face-api.js · Whisper'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Mobile item ──────────────────────────────────────────────────────────────

function MobileNavItem({ item, pathname, onNavigate, hasSession }: {
  item: NavItem; pathname: string; onNavigate: () => void; hasSession: boolean;
}) {
  const Icon = item.icon;

  if (!item.children) {
    const active = item.href ? isActive(item.href, pathname) : false;
    return (
      <Link href={item.href!} onClick={onNavigate}
        className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
        style={{ background: active ? 'rgba(99,102,241,.14)' : 'transparent', border: active ? '1px solid rgba(99,102,241,.25)' : '1px solid transparent', color: active ? '#818cf8' : 'var(--os-text)' }}>
        <Icon size={16} style={{ color: active ? '#818cf8' : '#64748b' }} />
        <span className="text-sm font-medium" style={{ fontFamily: 'var(--font-body)' }}>{item.name}</span>
      </Link>
    );
  }

  const groupActive = isGroupActive(item.children, pathname);
  const visible = item.children.filter(c => !c.requiresActiveSession || hasSession);

  return (
    <div>
      <div className="flex items-center gap-3 px-4 py-2" style={{ color: groupActive ? '#818cf8' : '#475569' }}>
        <Icon size={14} style={{ color: groupActive ? '#818cf8' : '#475569' }} />
        <span className="text-[11px] font-bold uppercase tracking-widest" style={{ fontFamily: 'var(--font-mono)' }}>{item.name}</span>
        {item.badge && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded" style={{ background: 'rgba(99,102,241,.2)', color: '#818cf8', fontFamily: 'var(--font-mono)' }}>{item.badge}</span>}
        <div className="flex-1 h-px" style={{ background: 'rgba(99,102,241,.15)' }} />
      </div>
      <div className="pl-3 space-y-1">
        {visible.map(child => {
          const childActive = isActive(child.href, pathname) && child.href !== '/app';
          const isHighlight = !!child.highlight && hasSession;
          const ChildIcon = child.icon;
          return (
            <Link key={child.name} href={child.href} onClick={onNavigate}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all"
              style={{
                background: isHighlight ? 'rgba(16,185,129,.1)' : childActive ? 'rgba(99,102,241,.14)' : 'rgba(255,255,255,.02)',
                border: `1px solid ${isHighlight ? 'rgba(16,185,129,.25)' : childActive ? 'rgba(99,102,241,.28)' : 'rgba(255,255,255,.04)'}`,
              }}>
              <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ background: isHighlight ? 'rgba(16,185,129,.15)' : childActive ? 'rgba(99,102,241,.2)' : 'rgba(255,255,255,.04)' }}>
                <ChildIcon size={14} style={{ color: isHighlight ? '#10b981' : childActive ? '#818cf8' : '#64748b' }} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium" style={{ fontFamily: 'var(--font-body)', color: isHighlight ? '#10b981' : 'var(--os-text)' }}>{child.name}</div>
                <div className="text-[10px] truncate" style={{ color: '#475569' }}>{child.subtitle}</div>
              </div>
              {isHighlight && <div className="w-1.5 h-1.5 rounded-full flex-shrink-0 animate-pulse" style={{ background: '#10b981' }} />}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export default function Navbar() {
  const { pathname } = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const { isSignedIn, user: clerkUser } = useUser();

  useEffect(() => { setHasSession(checkHasActiveSession()); }, [pathname]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);
  useEffect(() => {
    if (!mobileOpen) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [mobileOpen]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-5 py-0"
        style={{ height: 52, background: 'rgba(10,10,15,.88)', borderBottom: '1px solid var(--os-border)', backdropFilter: 'blur(14px)' }}>
        <Logo />

        <nav className="hidden md:flex items-center gap-0.5" aria-label="Main navigation">
          {NAV_ITEMS.map(item =>
            item.children
              ? <Phase2Dropdown key={item.name} item={item} pathname={pathname} />
              : <DesktopNavLink key={item.name} item={item} pathname={pathname} />
          )}
        </nav>

        <div className="flex items-center gap-2">
          {isSignedIn ? (
            <>
              {hasSession ? (
                <Link href="/app"
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90 hover:scale-[1.02]"
                  style={{ background: 'linear-gradient(135deg,#10b981,#059669)', fontFamily: 'var(--font-display)', boxShadow: '0 0 14px rgba(16,185,129,.3)' }}>
                  <Play size={11} />
                  Continue
                </Link>
              ) : (
                <Link href="/app"
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90 hover:scale-[1.02]"
                  style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)', fontFamily: 'var(--font-display)', boxShadow: '0 0 14px rgba(99,102,241,.3)' }}>
                  <Plus size={12} />
                  New Interview
                </Link>
              )}
              {/* Clerk's UserButton: avatar + dropdown with account, sign-out */}
              <UserButton
                afterSignOutUrl="/"
                appearance={{
                  elements: {
                    avatarBox: 'w-8 h-8',
                    userButtonPopoverCard: 'bg-[#0d0d14] border border-[#1e1e2e]',
                    userButtonPopoverActionButton: 'hover:bg-white/5',
                    userButtonPopoverActionButtonText: 'text-slate-300',
                  },
                }}
              />
            </>
          ) : (
            <SignInButton mode="modal">
              <button
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90"
                style={{ background: 'linear-gradient(135deg,#6366f1,#818cf8)', fontFamily: 'var(--font-display)' }}>
                Sign In
              </button>
            </SignInButton>
          )}
          <Link href="/profile"
            className="hidden md:flex w-8 h-8 rounded-lg items-center justify-center hover:bg-white/5"
            style={{ border: isActive('/profile', pathname) ? '1px solid rgba(99,102,241,.4)' : '1px solid var(--os-border)', color: isActive('/profile', pathname) ? '#818cf8' : '#64748b' }}
            aria-label="Profile">
            <User size={14} />
          </Link>
          <button
            className="md:hidden flex w-8 h-8 rounded-lg items-center justify-center"
            style={{ border: '1px solid var(--os-border)', color: mobileOpen ? '#818cf8' : '#64748b', background: mobileOpen ? 'rgba(99,102,241,.1)' : 'transparent' }}
            onClick={() => setMobileOpen(p => !p)} aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}>
            {mobileOpen ? <X size={15} /> : <Menu size={15} />}
          </button>
        </div>
      </header>

      {mobileOpen && <div className="fixed inset-0 z-30 md:hidden" style={{ background: 'rgba(0,0,0,.6)', backdropFilter: 'blur(4px)' }} onClick={closeMobile} aria-hidden="true" />}

      <div className="fixed top-[52px] left-0 right-0 z-40 md:hidden overflow-y-auto"
        style={{ maxHeight: 'calc(100vh - 52px)', background: 'rgba(10,10,15,.97)', borderBottom: '1px solid var(--os-border)', backdropFilter: 'blur(16px)', transform: mobileOpen ? 'translateY(0)' : 'translateY(-100%)', opacity: mobileOpen ? 1 : 0, transition: 'transform .25s cubic-bezier(.4,0,.2,1), opacity .2s ease', pointerEvents: mobileOpen ? 'auto' : 'none' }}
        aria-hidden={!mobileOpen}>
        <nav className="p-4 space-y-1.5">
          {NAV_ITEMS.map(item => (
            <MobileNavItem key={item.name} item={item} pathname={pathname} onNavigate={closeMobile} hasSession={hasSession} />
          ))}
          <div className="h-px mx-2 my-3" style={{ background: 'var(--os-border)' }} />
          <Link href="/profile" onClick={closeMobile}
            className="flex items-center gap-3 px-4 py-3 rounded-xl"
            style={{ color: isActive('/profile', pathname) ? '#818cf8' : 'var(--os-text)' }}>
            <User size={16} style={{ color: '#64748b' }} />
            <span className="text-sm font-medium">Profile</span>
          </Link>
          <Link href="/app" onClick={closeMobile}
            className="flex items-center justify-center gap-2 mx-2 py-3 rounded-xl text-sm font-bold text-white mt-2"
            style={{ background: hasSession ? 'linear-gradient(135deg,#10b981,#059669)' : 'linear-gradient(135deg,#6366f1,#818cf8)', fontFamily: 'var(--font-display)', boxShadow: hasSession ? '0 0 20px rgba(16,185,129,.3)' : '0 0 20px rgba(99,102,241,.3)' }}>
            {hasSession ? <><Play size={14} />Continue Interview</> : <><Plus size={14} />Start New Interview</>}
          </Link>
        </nav>
      </div>

      <div style={{ height: 52 }} aria-hidden="true" />

      {/* Clerk handles the sign-in modal via <SignInButton mode="modal"> */}
    </>
  );
}
