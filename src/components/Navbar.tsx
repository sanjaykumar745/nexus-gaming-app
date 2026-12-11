import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import { UserAccount } from '../data/nexusData';
import { SoundToggle } from './SoundToggle';

const CyberDragon = lazy(() =>
  import('./CyberDragon').then((module) => ({ default: module.CyberDragon }))
);

interface NavbarProps {
  currentUser: UserAccount | null;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
  onLogout: () => void;
}

const NAV_LINKS = [
  { label: 'Games', href: '#games' },
  { label: 'Play Games', href: '#play-games' },
  { label: 'Schedule', href: '#schedule' },
  { label: 'Register', href: '#register' },
  { label: 'Leaderboard', href: '#leaderboard' },
];

export function Navbar({
  currentUser,
  onOpenAuth,
  onOpenAdmin,
  onLogout,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [dragonReady, setDragonReady] = useState(false);
  const brandRef = useRef<HTMLAnchorElement | null>(null);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setDragonReady(true), 700);
    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    setAccountMenuOpen(false);
  }, [currentUser?.id, currentUser?.role]);

  const handleLinkClick = () => {
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-[#050505]/90 backdrop-blur-md border-b border-purple-500/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          ref={brandRef}
          href="#home"
          className="font-display text-2xl font-extrabold tracking-wide text-white hover:text-purple-300 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-sm"
        >
          NEXUS GAMING
        </a>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-7">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="relative py-1 text-sm font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0 after:absolute after:left-0 after:bottom-0 after:h-[2px] after:w-0 after:bg-purple-400 after:transition-all after:duration-200 hover:after:w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 rounded-sm"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Account / Auth Action + Mobile Toggle */}
        <div className="flex items-center gap-3 shrink-0 relative">
          <SoundToggle compact />
          {currentUser ? (
            <div className="hidden sm:block relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-expanded={accountMenuOpen}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg border border-purple-500/40 bg-[#120E1E] hover:border-purple-400 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {currentUser.role === 'admin' ? (
                  <ShieldCheck className="w-4 h-4 text-purple-400" aria-hidden="true" />
                ) : (
                  <User className="w-4 h-4 text-purple-400" aria-hidden="true" />
                )}
                <span className="max-w-[120px] truncate">{currentUser.playerHandle}</span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl bg-[#100D1B] border border-purple-500/35 neon-edge py-1.5 shadow-xl">
                  <div className="px-3.5 py-2 border-b border-white/10">
                    <div className="text-xs font-semibold text-white truncate">
                      {currentUser.name}
                    </div>
                    <div className="text-xs text-purple-300 capitalize">
                      {currentUser.role} Account
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onOpenAdmin();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-purple-500/15 hover:text-white flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-purple-400" />
                    Admin Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/15 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Log Out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 min-h-[40px] text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 rounded-lg neon-button whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            data-soundfx="menu"
            className="md:hidden relative z-10 inline-flex touch-manipulation items-center justify-center w-11 h-11 rounded-lg border border-purple-500/30 bg-[#120D1C] text-zinc-100 hover:border-purple-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile Navigation"
          className="md:hidden relative z-10 border-t border-purple-500/20 bg-[#120D1C] px-4 py-3 space-y-1"
        >
          {[
            ...NAV_LINKS,
            { label: 'Free Fire', href: '#free-fire' },
            { label: 'BGMI', href: '#bgmi' },
            { label: 'News', href: '#news' },
            { label: 'Contact', href: '#contact' },
          ].map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={handleLinkClick}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-zinc-200 hover:text-white hover:bg-purple-500/15 transition-colors whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}

          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-sm font-medium text-zinc-200">Sound effects</span>
              <SoundToggle />
            </div>
            {currentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenAdmin();
                  }}
                  className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg bg-purple-600 hover:bg-purple-500 text-sm font-semibold text-white cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-lg border border-white/15 text-sm font-medium text-rose-300 cursor-pointer"
                >
                  Log Out ({currentUser.playerHandle})
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAuth();
                }}
                className="w-full flex items-center justify-center min-h-[44px] px-4 rounded-lg text-sm font-semibold text-white bg-purple-600 hover:bg-purple-500 transition-colors cursor-pointer"
              >
                Sign In / Sign Up
              </button>
            )}
          </div>
        </nav>
      )}

      {dragonReady && (
        <Suspense fallback={null}>
          <CyberDragon logoRef={brandRef} />
        </Suspense>
      )}
    </header>
  );
}
