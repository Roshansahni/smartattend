import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';
import { CheckCircle2, HelpCircle, Check, X } from 'lucide-react';

export default function DisputeReviewPage() {
  const queryClient = useQueryClient();
  const [responses, setResponses] = useState<Record<string, string>>({});

  const { data: disputes = [] } = useQuery({
    queryKey: ['pending-disputes'],
    queryFn: () => erpService.getPendingDisputes(),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status, response }: { id: string; status: string; response?: string }) =>
      erpService.resolveDispute(id, { status, response }),
    onSuccess: (_, vars) => {
      toast.success(`Dispute marked as ${vars.status}`);
      queryClient.invalidateQueries({ queryKey: ['pending-disputes'] });
    },
    onError: (err: any) => toast.error(err.response?.data?.detail || 'Failed to resolve dispute'),
  });

  const handleAction = (id: string, status: 'resolved' | 'rejected') => {
    resolveMutation.mutate({
      id,
      status,
      response: responses[id] || (status === 'resolved' ? 'Verified and accepted by instructor' : 'Unable to verify claim'),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Attendance Disputes & Corrections</h2>
        <p className="text-sm text-slate-500">Review and resolve student attendance correction requests</p>
      </div>

      <Card>
        <CardHeader>
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-primary-600" />
            Submitted Disputes ({disputes.length})
          </h3>
        </CardHeader>
        <CardContent className="p-0">
          {disputes.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-700">
              {disputes.map((d: any) => (
                <div key={d.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{d.student_name}</span>
                      <span className="text-xs font-mono text-slate-400">({d.enrollment_number})</span>
                      <Badge variant="info">{d.course_code}</Badge>
                      <Badge
                        variant={
                          String(d.status).toLowerCase() === 'resolved'
                            ? 'success'
                            : String(d.status).toLowerCase() === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {String(d.status).toUpperCase()}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">Session Date: <b>{d.session_date}</b></p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-800 p-2.5 rounded-lg max-w-xl">
                      "{d.reason}"
                    </p>
                    {d.faculty_response && (
                      <p className="text-xs text-primary-600 font-medium">Instructor Note: {d.faculty_response}</p>
                    )}
                  </div>

                  {String(d.status).toLowerCase() === 'pending' && (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        placeholder="Add response note..."
                        value={responses[d.id] || ''}
                        onChange={(e) => setResponses({ ...responses, [d.id]: e.target.value })}
                        className="px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg min-w-[200px]"
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleAction(d.id, 'resolved')}
                          className="bg-green-600 hover:bg-green-700 text-xs flex items-center gap-1"
                        >
                          <Check className="h-3.5 w-3.5" /> Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleAction(d.id, 'rejected')}
                          className="text-xs flex items-center gap-1"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="py-16 text-center text-slate-400">
              <CheckCircle2 className="h-10 w-10 mx-auto text-green-500 mb-2" />
              <p className="text-sm">No attendance dispute requests submitted.</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
