import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { studentService } from '@/services/student.service';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';

export default function StudentsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: 'Student@123',
    enrollment_number: '',
    department_id: '',
    semester: 7,
    batch_year: 2023,
    section: 'A',
  });

  const { data } = useQuery({
    queryKey: ['students-list', search],
    queryFn: () => studentService.getStudents(1, 50, search),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => erpService.getDepartments(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      studentService.createStudent({
        ...form,
        department_id: form.department_id || departments[0]?.id,
      }),
    onSuccess: () => {
      toast.success('Student enrolled and activated cleanly');
      setShowForm(false);
      setForm({ ...form, full_name: '', email: '', enrollment_number: '' });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      queryClient.invalidateQueries({ queryKey: ['courses'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to add student'),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => studentService.toggleStatus(id),
    onSuccess: (res: any) => {
      toast.success(res.message || 'Status updated');
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to update status'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Student Directory</h2>
          <p className="text-sm text-slate-500">Manage institutional enrollments and student account access</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Add Student'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-base">Register New Student</h3>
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
                placeholder="Full Name"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="email"
                placeholder="Email (e.g. student@smartattend.com)"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                placeholder="Enrollment / Roll No."
                value={form.enrollment_number}
                onChange={(e) => setForm({ ...form, enrollment_number: e.target.value })}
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
                max={8}
                placeholder="Semester"
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <Button type="submit" isLoading={createMutation.isPending}>
                Enroll Student
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, email or roll no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <span className="text-xs text-slate-400">{data?.total ?? 0} total students</span>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Name</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Enrollment No.</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Dept</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Semester</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Status</th>
                  <th className="text-right px-6 py-3 font-medium text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {data?.items?.map(s => (
                  <tr key={s.id}>
                    <td className="px-6 py-3 font-medium">
                      <div>{s.user.full_name}</div>
                      <div className="text-[11px] text-slate-400">{s.user.email}</div>
                    </td>
                    <td className="px-6 py-3 font-mono">{s.enrollment_number}</td>
                    <td className="px-6 py-3">{s.department.code}</td>
                    <td className="px-6 py-3">{s.semester}</td>
                    <td className="px-6 py-3">
                      <Badge variant={s.is_active ? 'success' : 'danger'}>{s.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => toggleMutation.mutate(s.id)}
                      >
                        {s.is_active ? 'Deactivate' : 'Activate'}
                      </Button>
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
