import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { Bell, Menu } from 'lucide-react';

export default function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { user } = useAuth();
  return (
    <header className="h-16 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-4 sm:px-6 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}
        <div className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
          Smart Attendance System
        </div>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <button className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
          <Bell className="h-5 w-5" />
        </button>
        <div className="h-8 w-8 bg-primary-600 rounded-full flex items-center justify-center text-white text-sm font-semibold">
          {user?.full_name?.charAt(0) || 'U'}
        </div>
      </div>
    </header>
  );
}
