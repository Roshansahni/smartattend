import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { attendanceService } from '@/services/attendance.service';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export default function AttendanceCalendarPage() {
  const [viewDate, setViewDate] = useState(() => new Date());

  const { data: records = [] } = useQuery({
    queryKey: ['my-attendance'],
    queryFn: () => attendanceService.getMyAttendance(),
  });

  const { data: leaves = [] } = useQuery({
    queryKey: ['my-leaves'],
    queryFn: () => erpService.getMyLeaveApplications(),
  });

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const totalDays = new Date(year, month + 1, 0).getDate();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = Array.from({ length: totalDays }, (_, i) => i + 1);

  const attendanceMap: Record<number, 'present' | 'absent' | 'leave' | 'weekend' | 'unmarked'> = {};

  daysInMonth.forEach(day => {
    const d = new Date(year, month, day);
    const dow = d.getDay();
    if (dow === 0 || dow === 6) {
      attendanceMap[day] = 'weekend';
    } else {
      attendanceMap[day] = 'unmarked';
    }
  });

  // Apply approved leaves
  leaves.forEach((l: any) => {
    if (String(l.status).toLowerCase() === 'approved') {
      const s = new Date(l.start_date);
      const e = new Date(l.end_date);
      daysInMonth.forEach(day => {
        const cur = new Date(year, month, day);
        if (cur >= s && cur <= e && attendanceMap[day] !== 'weekend') {
          attendanceMap[day] = 'leave';
        }
      });
    }
  });

  // Apply real DB attendance records
  records.forEach((r) => {
    const dt = new Date(r.marked_at);
    if (dt.getFullYear() === year && dt.getMonth() === month) {
      attendanceMap[dt.getDate()] = r.is_present ? 'present' : 'absent';
    }
  });

  const presentCount = Object.values(attendanceMap).filter(v => v === 'present').length;
  const absentCount = Object.values(attendanceMap).filter(v => v === 'absent').length;
  const leaveCount = Object.values(attendanceMap).filter(v => v === 'leave').length;
  const totalMarked = presentCount + absentCount;
  const monthlyPct = totalMarked > 0 ? ((presentCount / totalMarked) * 100).toFixed(1) : '—';

  const changeMonth = (delta: number) => {
    setViewDate(new Date(year, month + delta, 1));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Attendance Calendar</h2>
          <p className="text-sm text-slate-500">Monthly attendance log synchronized with database records</p>
        </div>

        <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
          <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => changeMonth(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="font-semibold text-sm px-3 min-w-[140px] text-center">{monthLabel}</span>
          <Button variant="outline" size="sm" className="h-8 w-8 p-0" onClick={() => changeMonth(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
          <p className="text-xs text-slate-400 font-medium">Monthly Percentage</p>
          <p className="text-2xl font-bold text-primary-600 mt-1">{monthlyPct === '—' ? '—' : `${monthlyPct}%`}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
          <p className="text-xs text-slate-400 font-medium">Days Present</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{presentCount}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
          <p className="text-xs text-slate-400 font-medium">Days Absent</p>
          <p className="text-2xl font-bold text-red-500 mt-1">{absentCount}</p>
        </div>
        <div className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
          <p className="text-xs text-slate-400 font-medium">Approved Leave</p>
          <p className="text-2xl font-bold text-amber-500 mt-1">{leaveCount}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-primary-600" />
              {monthLabel}
            </h3>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-green-500" /> Present</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Absent</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Leave</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" /> Weekend / No Session</span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-400 mb-2">
            <span>SUN</span><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`empty-${i}`} />
            ))}
            {daysInMonth.map(day => {
              const status = attendanceMap[day];
              return (
                <div
                  key={day}
                  className={`p-3 rounded-xl border text-center transition-all ${
                    status === 'present'
                      ? 'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300'
                      : status === 'absent'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-600 dark:text-red-300'
                      : status === 'leave'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-300'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-100 dark:border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="font-bold text-sm">{day}</div>
                  <div className="text-[10px] mt-1 font-medium">
                    {status === 'present' ? '✓ Present' : status === 'absent' ? '✗ Absent' : status === 'leave' ? '○ Leave' : status === 'weekend' ? 'Off' : '—'}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
