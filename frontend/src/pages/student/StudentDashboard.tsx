import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  GraduationCap, TrendingUp, AlertTriangle, QrCode, Calendar,
  FileText, ShieldCheck, Sparkles, BookOpen
} from 'lucide-react';
import { attendanceService } from '@/services/attendance.service';
import { StatCard } from '@/components/ui/StatCard';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { Badge } from '@/components/ui/Badge';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';

export default function StudentDashboard() {
  const { data: summary } = useQuery({
    queryKey: ['my-attendance-summary'],
    queryFn: () => attendanceService.getMySummary(),
  });

  const total = summary?.total_sessions ?? 0;
  const present = summary?.attended_sessions ?? 0;
  const percentage = summary?.percentage ?? 100;
  const subjects = summary?.subjects || [];
  const isLowAttendance = total > 0 && percentage < 75;

  const riskLabel =
    total === 0 ? 'No Sessions Recorded' : percentage >= 75 ? 'Low Risk (Safe)' : percentage >= 65 ? 'Moderate Risk' : 'High Risk (Shortage)';

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Student Academic Portal</h2>
            <Badge variant={isLowAttendance ? 'danger' : 'success'}>
              {isLowAttendance ? 'SHORTAGE ALERT' : 'ELIGIBLE FOR EXAMS'}
            </Badge>
          </div>
          <p className="text-sm text-slate-500">B.Tech Computer Science & Engineering • 7th Semester</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/student/scan">
            <Button leftIcon={<QrCode className="h-4 w-4" />} className="bg-primary-600 hover:bg-primary-700 shadow-sm">
              Scan Live QR
            </Button>
          </Link>
          <Link to="/student/calendar">
            <Button variant="outline" leftIcon={<Calendar className="h-4 w-4" />}>
              Calendar
            </Button>
          </Link>
        </div>
      </div>

      {/* Critical Low Attendance Banner Alert if <75% */}
      {isLowAttendance && (
        <div className="p-4 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-red-700 dark:text-red-300">
            <span className="font-bold text-sm block">Low Attendance Warning Notice</span>
            Your current aggregate attendance ({percentage.toFixed(1)}%) is below the mandatory 75% university threshold.
            Please attend upcoming laboratory and lecture sessions to avoid debarment.
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Sessions" value={total} icon={<GraduationCap className="h-5 w-5" />} color="blue" />
        <StatCard label="Attended Classes" value={present} icon={<TrendingUp className="h-5 w-5" />} color="green" />
        <StatCard label="Missed Classes" value={Math.max(0, total - present)} icon={<AlertTriangle className="h-5 w-5" />} color="red" />
        <StatCard label="Overall Attendance" value={`${percentage.toFixed(1)}%`} icon={<ShieldCheck className="h-5 w-5" />} color={percentage >= 75 ? 'purple' : 'yellow'} />
      </div>

      {/* Attendance Summary & Subject Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardHeader>
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary-600" />
              Attendance Compliance
            </h3>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-center py-2">
              <div className="text-4xl font-extrabold text-slate-900 dark:text-white mb-1">
                {percentage.toFixed(1)}%
              </div>
              <p className="text-xs text-slate-400 mb-3">Overall Standing</p>
              <ProgressBar value={percentage} showLabel={false} className="max-w-[200px] mx-auto" />
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Risk Assessment:</span>
                <span className={`font-bold ${isLowAttendance ? 'text-red-600' : 'text-green-600'}`}>{riskLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Required Mandate:</span>
                <span className="font-mono font-bold text-primary-600">75.0%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Enrolled Courses:</span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-200">{subjects.length}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Subject-Wise Attendance Breakdown */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary-600" />
              Subject-Wise Attendance Breakdown
            </h3>
            <span className="text-xs text-slate-400">Min. 75% Mandate</span>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-400">
                <tr>
                  <th className="text-left px-6 py-3 font-semibold">Course Code & Name</th>
                  <th className="text-center px-4 py-3 font-semibold">Attended / Total</th>
                  <th className="text-center px-4 py-3 font-semibold">Percentage</th>
                  <th className="text-right px-6 py-3 font-semibold">Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {subjects.map((sub: any) => (
                  <tr key={sub.course_id}>
                    <td className="px-6 py-3">
                      <span className="font-bold text-xs text-primary-600 font-mono block">{sub.course_code}</span>
                      <span className="font-medium text-slate-900 dark:text-white">{sub.course_name}</span>
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-xs">{sub.attended} / {sub.total}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`font-bold font-mono text-xs ${sub.percentage >= 75 ? 'text-green-600' : 'text-red-600'}`}>
                        {sub.percentage.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <Badge variant={sub.percentage >= 75 ? 'success' : 'danger'}>
                        {sub.percentage >= 75 ? 'ELIGIBLE' : 'SHORTAGE'}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {subjects.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center py-8 text-xs text-slate-400">
                      No course enrollment records found yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick ERP Links Card */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Link to="/student/scan" className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-500 transition text-center group">
          <QrCode className="h-6 w-6 text-primary-600 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="font-semibold text-xs text-slate-900 dark:text-white block">QR Scanner</span>
          <span className="text-[10px] text-slate-400">Mark Live Attendance</span>
        </Link>
        <Link to="/student/calendar" className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-500 transition text-center group">
          <Calendar className="h-6 w-6 text-green-600 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="font-semibold text-xs text-slate-900 dark:text-white block">Attendance Calendar</span>
          <span className="text-[10px] text-slate-400">Monthly Visual Log</span>
        </Link>
        <Link to="/student/leave" className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-500 transition text-center group">
          <FileText className="h-6 w-6 text-amber-500 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="font-semibold text-xs text-slate-900 dark:text-white block">Leave Application</span>
          <span className="text-[10px] text-slate-400">Online Submission</span>
        </Link>
        <Link to="/student/dispute" className="p-4 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-primary-500 transition text-center group">
          <AlertTriangle className="h-6 w-6 text-purple-600 mx-auto mb-2 group-hover:scale-110 transition-transform" />
          <span className="font-semibold text-xs text-slate-900 dark:text-white block">Attendance Dispute</span>
          <span className="text-[10px] text-slate-400">Request Correction</span>
        </Link>
      </div>
    </div>
  );
}
