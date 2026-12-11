import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { courseService } from '@/services/course.service';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { BookOpen, Plus, Users, Clock } from 'lucide-react';
import toast from 'react-hot-toast';

export default function CoursesPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    department_id: '',
    credit_hours: 4,
    semester: 7,
  });

  const { data: courses = [] } = useQuery({
    queryKey: ['courses'],
    queryFn: () => courseService.getCourses(),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => erpService.getDepartments(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      courseService.createCourse({
        ...form,
        department_id: form.department_id || departments[0]?.id,
      }),
    onSuccess: () => {
      toast.success('Course created and active semester students enrolled');
      setShowForm(false);
      setForm({ ...form, code: '', name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to create course'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Course Management</h2>
          <p className="text-sm text-slate-500">Manage institutional subjects, credits, and student enrollments</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Add Course'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-base">Create New Academic Course</h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <input
                type="text"
                placeholder="Course Code (e.g. CS705)"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                placeholder="Course Title"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <select
                value={form.department_id || departments[0]?.id || ''}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                {departments.map((d: any) => (
                  <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={6}
                placeholder="Credits"
                value={form.credit_hours}
                onChange={(e) => setForm({ ...form, credit_hours: Number(e.target.value) })}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="number"
                min={1}
                max={8}
                placeholder="Semester"
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <Button type="submit" isLoading={createMutation.isPending}>Save Course</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map(c => (
          <Card key={c.id} className="hover:shadow-md transition">
            <CardHeader>
              <div className="flex items-center justify-between">
                <span className="font-bold font-mono text-xs bg-primary-50 text-primary-600 dark:bg-primary-950/40 px-2.5 py-1 rounded-md">
                  {c.code}
                </span>
                <Badge variant="info">Sem {c.semester}</Badge>
              </div>
              <h3 className="font-bold text-lg mt-2 text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary-600 shrink-0" />
                <span>{c.name}</span>
              </h3>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500 mb-4">{c.description || 'Core curriculum subject'}</p>
              <div className="flex items-center justify-between text-xs text-slate-400 pt-3 border-t border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {c.enrolled_count ?? 0} Enrolled</span>
                <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {c.credit_hours} Credits</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
