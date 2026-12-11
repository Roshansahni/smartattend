import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { erpService } from '@/services/erp.service';
import { Bell, Menu } from 'lucide-react';

export default function Topbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const { user, role } = useAuth();
  const navigate = useNavigate();

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => erpService.getNotifications(),
    enabled: !!user,
  });

  const unreadCount = Array.isArray(notifications)
    ? notifications.filter((n: any) => !n.is_read).length
    : 0;

  const handleBellClick = () => {
    if (role === 'student') {
      navigate('/student/notifications');
    } else if (role === 'faculty') {
      navigate('/faculty/leaves');
    } else {
      navigate('/admin/audit');
    }
  };

  const handleAvatarClick = () => {
    if (role === 'student') {
      navigate('/student/profile');
    } else if (role === 'faculty') {
      navigate('/faculty/profile');
    }
  };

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
        <button
          type="button"
          onClick={handleBellClick}
          aria-label="Notifications"
          className="relative p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200 transition"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500" />
          )}
        </button>
        <button
          type="button"
          onClick={handleAvatarClick}
          title={user?.full_name || 'Profile'}
          className="h-8 w-8 bg-primary-600 hover:bg-primary-700 rounded-full flex items-center justify-center text-white text-sm font-semibold transition"
        >
          {user?.full_name?.charAt(0) || 'U'}
        </button>
      </div>
    </header>
  );
}
