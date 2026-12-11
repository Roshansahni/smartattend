import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { facultyService } from '@/services/faculty.service';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Plus } from 'lucide-react';
import toast from 'react-hot-toast';

export default function FacultyPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: 'Faculty@123',
    employee_id: '',
    department_id: '',
    designation: 'Assistant Professor',
    specialization: 'AI & Data Science',
  });

  const { data } = useQuery({
    queryKey: ['faculty-list'],
    queryFn: () => facultyService.getFaculty(),
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => erpService.getDepartments(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      facultyService.createFaculty({
        ...form,
        department_id: form.department_id || departments[0]?.id,
      }),
    onSuccess: () => {
      toast.success('Faculty profile created cleanly');
      setShowForm(false);
      setForm({ ...form, full_name: '', email: '', employee_id: '' });
      queryClient.invalidateQueries({ queryKey: ['faculty-list'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to add faculty'),
  });

  const toggleMutation = useMutation({
    mutationFn: (id: string) => facultyService.toggleStatus(id),
    onSuccess: (res: any) => {
      toast.success(res.message || 'Status updated');
      queryClient.invalidateQueries({ queryKey: ['faculty-list'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to update status'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Faculty Directory</h2>
          <p className="text-sm text-slate-500">Manage faculty instructors and academic credentials</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Add Faculty'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-base">Register Faculty Account</h3>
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
                placeholder="Full Name (e.g. Dr. Priya Singh)"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="email"
                placeholder="Institutional Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                placeholder="Employee ID (e.g. FAC002)"
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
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
                type="text"
                placeholder="Designation"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <Button type="submit" isLoading={createMutation.isPending}>
                Save Faculty
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Faculty Name</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Employee ID</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Department</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Designation</th>
                  <th className="text-left px-6 py-3 font-medium text-slate-500">Status</th>
                  <th className="text-right px-6 py-3 font-medium text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {data?.items?.map(f => (
                  <tr key={f.id}>
                    <td className="px-6 py-3 font-medium">
                      <div>{f.user.full_name}</div>
                      <div className="text-[11px] text-slate-400">{f.user.email}</div>
                    </td>
                    <td className="px-6 py-3 font-mono">{f.employee_id}</td>
                    <td className="px-6 py-3">{f.department.code}</td>
                    <td className="px-6 py-3">{f.designation}</td>
                    <td className="px-6 py-3">
                      <Badge variant={f.is_active ? 'success' : 'danger'}>{f.is_active ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-6 py-3 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => toggleMutation.mutate(f.id)}
                      >
                        {f.is_active ? 'Deactivate' : 'Activate'}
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
