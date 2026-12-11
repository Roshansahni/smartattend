import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { courseService } from '@/services/course.service';
import { attendanceService } from '@/services/attendance.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';
import { Search } from 'lucide-react';

export default function ManualAttendancePage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [auditReason, setAuditReason] = useState('Faculty Manual Verification');

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: () => courseService.getCourses(),
  });

  useEffect(() => {
    if (!selectedCourseId && courses.length > 0) {
      setSelectedCourseId(courses[0].id);
    }
  }, [courses, selectedCourseId]);

  const { data: rosterData, isLoading } = useQuery({
    queryKey: ['manual-roster', selectedCourseId],
    queryFn: () => attendanceService.getManualRoster(selectedCourseId),
    enabled: !!selectedCourseId,
  });

  const mutation = useMutation({
    mutationFn: (vars: { studentId: string; isPresent: boolean }) =>
      attendanceService.markManualAttendance({
        course_id: selectedCourseId,
        student_id: vars.studentId,
        is_present: vars.isPresent,
        edit_reason: auditReason,
        session_id: rosterData?.session_id,
      }),
    onSuccess: () => {
      toast.success(`Saved attendance & logged audit reason: "${auditReason}"`);
      queryClient.invalidateQueries({ queryKey: ['manual-roster', selectedCourseId] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to update attendance');
    },
  });

  const roster = rosterData?.roster || [];
  const filtered = roster.filter((s: any) =>
    s.full_name.toLowerCase().includes(search.toLowerCase()) ||
    s.enrollment_number.toLowerCase().includes(search.toLowerCase())
  );

  const handleToggle = (studentId: string, currentPresent: boolean) => {
    if (!auditReason.trim()) {
      toast.error('Please enter an Audit Log Reason first');
      return;
    }
    mutation.mutate({ studentId, isPresent: !currentPresent });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Manual Attendance & Corrections</h2>
          <p className="text-sm text-slate-500">Override attendance with database persistence and immutable audit logging</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">Audit Log Reason:</label>
          <input
            type="text"
            value={auditReason}
            onChange={(e) => setAuditReason(e.target.value)}
            className="px-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg w-64"
          />
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <select
              value={selectedCourseId}
              onChange={(e) => setSelectedCourseId(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {courses.map(c => (
                <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
              ))}
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search name or roll no..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <span className="text-xs text-slate-400">
            {rosterData?.session_title || 'Latest Course Session'}
          </span>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-400">
              <tr>
                <th className="text-left px-6 py-3 font-semibold">Student Name</th>
                <th className="text-left px-6 py-3 font-semibold">Enrollment No.</th>
                <th className="text-center px-6 py-3 font-semibold">Current Status</th>
                <th className="text-right px-6 py-3 font-semibold">Manual Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {filtered.map((s: any) => (
                <tr key={s.student_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">{s.full_name}</td>
                  <td className="px-6 py-3 font-mono text-xs text-slate-500">{s.enrollment_number}</td>
                  <td className="px-6 py-3 text-center">
                    <Badge variant={s.is_present ? 'success' : 'danger'}>
                      {s.is_present ? 'Present' : 'Absent'}
                    </Badge>
                  </td>
                  <td className="px-6 py-3 text-right">
                    <Button
                      size="sm"
                      variant={s.is_present ? 'outline' : 'primary'}
                      isLoading={mutation.isPending}
                      onClick={() => handleToggle(s.student_id, s.is_present)}
                      className="text-xs"
                    >
                      {s.is_present ? 'Mark Absent' : 'Mark Present'}
                    </Button>
                  </td>
                </tr>
              ))}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-400 text-xs">
                    No enrolled students found for this course.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
