import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';
import { Building2, Plus } from 'lucide-react';

export default function DepartmentPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');

  const { data: departments = [] } = useQuery({
    queryKey: ['departments'],
    queryFn: () => erpService.getDepartments(),
  });

  const createMutation = useMutation({
    mutationFn: () => erpService.createDepartment({ name, code, description }),
    onSuccess: () => {
      toast.success('Department created successfully');
      setName('');
      setCode('');
      setDescription('');
      setShowForm(false);
      queryClient.invalidateQueries({ queryKey: ['departments'] });
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.detail || 'Failed to create department');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Department Management</h2>
          <p className="text-sm text-slate-500">Academic departments synchronized from institutional database</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setShowForm(!showForm)}>
          {showForm ? 'Cancel' : 'Add Department'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardHeader>
            <h3 className="font-semibold text-base">Create New Department</h3>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="grid grid-cols-1 sm:grid-cols-3 gap-4"
            >
              <input
                type="text"
                placeholder="Department Name (e.g. AI & Data Science)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <input
                type="text"
                placeholder="Code (e.g. AIDS)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                className="px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
              <Button type="submit" isLoading={createMutation.isPending}>
                Save Department
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {departments.map((d: any) => (
          <Card key={d.id} className="hover:shadow-md transition">
            <CardHeader>
              <div className="flex items-center justify-between">
                <span className="font-bold font-mono text-xs bg-primary-50 text-primary-600 dark:bg-primary-950/40 px-2.5 py-1 rounded-md">
                  {d.code}
                </span>
                <Badge variant={d.is_active ? 'success' : 'danger'}>
                  {d.is_active ? 'Active Division' : 'Inactive'}
                </Badge>
              </div>
              <h3 className="font-bold text-lg mt-2 text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary-600" />
                {d.name}
              </h3>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-slate-500">{d.description || 'Academic engineering department'}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
