import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import CareNexusLogo from './CareNexusLogo.tsx';
import type { AppView, UserInfo } from '../types.ts';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserInfo | null;
  onLogout: () => void;
}

const NAV_ITEMS: Array<{ view: AppView; label: string }> = [
  { view: 'home', label: 'Home' },
  { view: 'symptoms', label: 'Symptoms' },
  { view: 'alerts', label: 'Alerts' },
  { view: 'doctor', label: 'Doctors' },
  { view: 'contact', label: 'Contact' },
];

export default function Navbar({ currentView, onNavigate, user, onLogout }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePrimaryClick = () => {
    if (!user) {
      handleNav('auth');
    } else if (user.role === 'admin') {
      handleNav('admin');
    } else if (user.role === 'doctor') {
      handleNav('doctor');
    } else {
      handleNav('symptoms');
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur border-b border-[#DCE6F1]">
      <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand logo & wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          aria-label="CareNexus Home"
          className="whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-lg"
        >
          <CareNexusLogo size="md" />
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active = currentView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                  active
                    ? 'text-[#102A43] border-[#2563EB]'
                    : 'text-[#486581] border-transparent hover:text-[#102A43] hover:border-[#BCCCDC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="hidden md:flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={handlePrimaryClick}
              className="px-4 py-2 text-sm font-medium text-white bg-[#102A43] rounded-lg hover:bg-[#1D3E5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              {user.role === 'admin'
                ? 'Admin Console'
                : user.role === 'doctor'
                  ? 'Doctor Queue'
                  : user.fullName.split(' ')[0]}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="px-4 py-2 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              Sign In
            </button>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="md:hidden p-2 text-[#102A43] rounded-lg hover:bg-[#EAF4FF] transition-colors"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#DCE6F1] bg-white px-6 py-4 space-y-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => handleNav(item.view)}
              className={`block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium ${
                currentView === item.view
                  ? 'bg-[#EAF4FF] text-[#2563EB]'
                  : 'text-[#334E68] hover:bg-[#F5F8FC]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav('admin')}
            className={`block w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium ${
              currentView === 'admin'
                ? 'bg-[#EAF4FF] text-[#2563EB]'
                : 'text-[#334E68] hover:bg-[#F5F8FC]'
            }`}
          >
            Admin Console
          </button>
          <div className="pt-3 mt-2 border-t border-[#DCE6F1] flex items-center justify-between gap-3">
            {user ? (
              <>
                <span className="text-xs text-[#486581] truncate">
                  {user.fullName} · {user.role}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setMobileOpen(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-[#DC2626] border border-[#FECACA] rounded-lg"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#2563EB] rounded-lg"
              >
                Patient & Doctor Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
