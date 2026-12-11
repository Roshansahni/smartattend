import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { erpService } from '@/services/erp.service';
import { courseService } from '@/services/course.service';
import { facultyService } from '@/services/faculty.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Calendar, Plus } from 'lucide-react';
import toast from 'react-hot-toast';

export default function TimetableManagementPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [courseId, setCourseId] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [day, setDay] = useState('Monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [roomNumber, setRoomNumber] = useState('LH-101');

  const { data: schedule = [] } = useQuery({
    queryKey: ['admin-timetable'],
    queryFn: () => erpService.getTimetable(),
  });
  const { data: courses = [] } = useQuery({ queryKey: ['courses'], queryFn: () => courseService.getCourses() });
  const { data: facultyData } = useQuery({ queryKey: ['faculty-list'], queryFn: () => facultyService.getFaculty() });
  const { data: depts = [] } = useQuery({ queryKey: ['departments'], queryFn: () => erpService.getDepartments() });

  const createMutation = useMutation({
    mutationFn: () =>
      erpService.createTimetableEntry({
        course_id: courseId || courses[0]?.id,
        faculty_id: facultyId || facultyData?.items?.[0]?.id,
        department_id: departmentId || depts[0]?.id,
        day_of_week: day,
        start_time: startTime,
        end_time: endTime,
        room_number: roomNumber,
        semester: 7,
        section: 'A',
      }),
    onSuccess: () => {
      toast.success('Timetable lecture slot created!');
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: ['admin-timetable'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to create lecture slot');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Timetable & Schedule Management</h2>
          <p className="text-sm text-slate-500">Configure lecture slots, faculty room assignments, and academic time slots</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Create Lecture Slot'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-base">Add New Class Slot</h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <select
                value={courseId || courses[0]?.id || ''}
                onChange={(e) => setCourseId(e.target.value)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {courses.map(c => (
                  <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                ))}
              </select>
              <select
                value={facultyId || facultyData?.items?.[0]?.id || ''}
                onChange={(e) => setFacultyId(e.target.value)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {facultyData?.items?.map(f => (
                  <option key={f.id} value={f.id}>{f.user.full_name}</option>
                ))}
              </select>
              <select
                value={departmentId || depts[0]?.id || ''}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {depts.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                ))}
              </select>
              <select
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input type="text" value={startTime} onChange={(e) => setStartTime(e.target.value)} placeholder="09:00" className="w-1/2 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg" />
                <input type="text" value={endTime} onChange={(e) => setEndTime(e.target.value)} placeholder="10:00" className="w-1/2 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg" />
              </div>
              <div className="flex gap-2">
                <input type="text" value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="Room No" className="w-1/2 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg" />
                <Button type="submit" isLoading={createMutation.isPending} className="w-1/2">Save Slot</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary-600" />
            Master Institutional Schedule ({schedule.length} active slots)
          </h3>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-400">
              <tr>
                <th className="text-left px-6 py-3 font-semibold">Day & Time</th>
                <th className="text-left px-6 py-3 font-semibold">Course</th>
                <th className="text-left px-6 py-3 font-semibold">Assigned Faculty</th>
                <th className="text-center px-4 py-3 font-semibold">Room / Lab</th>
                <th className="text-center px-4 py-3 font-semibold">Semester & Sec</th>
                <th className="text-right px-6 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {schedule.map((item: any) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="px-6 py-3 font-medium text-slate-900 dark:text-white">
                    <span className="font-bold text-primary-600 block">{item.day}</span>
                    <span className="text-xs text-slate-400 font-mono">{item.start_time} – {item.end_time}</span>
                  </td>
                  <td className="px-6 py-3">
                    <span className="font-bold font-mono text-xs text-slate-500">{item.course_code}</span>
                    <span className="block text-slate-900 dark:text-white">{item.course_name}</span>
                  </td>
                  <td className="px-6 py-3 text-slate-600 dark:text-slate-300">{item.faculty_name}</td>
                  <td className="px-4 py-3 text-center">
                    <Badge variant="info">{item.room_number}</Badge>
                  </td>
                  <td className="px-4 py-3 text-center font-mono text-xs">
                    Sem {item.semester} ({item.section})
                  </td>
                  <td className="px-6 py-3 text-right">
                    <Badge variant="success">Active</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
