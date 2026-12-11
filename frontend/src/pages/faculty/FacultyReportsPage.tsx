import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';
import { FileDown, FileText, Download, AlertTriangle, BarChart3, CheckCircle } from 'lucide-react';

export default function FacultyReportsPage() {
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [downloading, setDownloading] = useState<'pdf' | 'csv' | null>(null);

  const { data: summary } = useQuery({
    queryKey: ['reports-summary'],
    queryFn: () => erpService.getReportsSummary(),
  });

  const handleDownload = async (format: 'pdf' | 'csv') => {
    setDownloading(format);
    try {
      await erpService.downloadReport(format, selectedCourseId || undefined);
      toast.success(`Downloaded official SmartAttend ${format.toUpperCase()} attendance report!`);
    } catch (err: any) {
      toast.error(err.response?.data?.detail || `Failed to export ${format.toUpperCase()} report`);
    } finally {
      setDownloading(null);
    }
  };

  const courses = summary?.courses || [];
  const lowAttendanceStudents = summary?.low_attendance_students || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Attendance Reports & Exports</h2>
          <p className="text-sm text-slate-500">Live institutional reports, CSV spreadsheets, and audit-compliant PDF downloads</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
          >
            <option value="">All Courses</option>
            {courses.map((c: any) => (
              <option key={c.course_id} value={c.course_id}>{c.code} — {c.name}</option>
            ))}
          </select>

          <Button
            onClick={() => handleDownload('pdf')}
            isLoading={downloading === 'pdf'}
            className="bg-primary-600 hover:bg-primary-700"
            leftIcon={<FileDown className="h-4 w-4" />}
          >
            Download PDF Report
          </Button>
          <Button
            onClick={() => handleDownload('csv')}
            isLoading={downloading === 'csv'}
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
          >
            Export Excel / CSV
          </Button>
        </div>
      </div>

      {/* Low Attendance Alert Section */}
      <Card className="border-red-200 dark:border-red-900 bg-red-50/30 dark:bg-red-950/20">
        <CardHeader>
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-lg flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              Students Below 75% Mandate ({lowAttendanceStudents.length})
            </h3>
            <Badge variant={lowAttendanceStudents.length > 0 ? 'danger' : 'success'}>
              {lowAttendanceStudents.length > 0 ? 'Action Required' : 'All Clear'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {lowAttendanceStudents.length > 0 ? (
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-red-100/40 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
                <tr>
                  <th className="text-left px-6 py-2.5 font-semibold">Student Name</th>
                  <th className="text-left px-6 py-2.5 font-semibold">Enrollment No.</th>
                  <th className="text-center px-4 py-2.5 font-semibold">Classes Missed</th>
                  <th className="text-center px-4 py-2.5 font-semibold">Current Attendance</th>
                  <th className="text-right px-6 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-red-100 dark:divide-red-900/40">
                {lowAttendanceStudents.map((s: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">{s.name}</td>
                    <td className="px-6 py-3 font-mono text-xs">{s.roll}</td>
                    <td className="px-4 py-3 text-center text-red-600 font-bold">{s.missed} / {s.total}</td>
                    <td className="px-4 py-3 text-center font-bold text-red-600 font-mono">{s.pct}%</td>
                    <td className="px-6 py-3 text-right">
                      <Badge variant="danger">Below 75%</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <CheckCircle className="h-4 w-4 text-green-500" />
              No students currently flagged below 75% across recorded sessions.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Course Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary-600" />
              Course Attendance Performance
            </h3>
          </CardHeader>
          <CardContent className="space-y-4">
            {courses.map((c: any) => (
              <div key={c.course_id}>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>{c.code} - {c.name}</span>
                  <span className="text-primary-600">{c.attendance_percentage}% ({c.records_count} marks)</span>
                </div>
                <div className="h-2 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-primary-600 rounded-full" style={{ width: `${c.attendance_percentage}%` }} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="font-semibold text-lg flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary-600" />
              Live Database Summary
            </h3>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-xs text-slate-500">
              Exported PDF and CSV reports contain live timestamps, verification method (QR vs Manual), and GPS distance logs from the database.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <span className="text-slate-400 block">Total Sessions Held</span>
                <span className="text-lg font-bold">{summary?.total_sessions ?? 0} Sessions</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <span className="text-slate-400 block">Recorded Attendance</span>
                <span className="text-lg font-bold text-green-600">{summary?.total_records ?? 0} Records</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
