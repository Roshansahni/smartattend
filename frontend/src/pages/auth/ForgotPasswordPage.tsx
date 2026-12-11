import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authService } from '@/services/auth.service';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Mail, CheckCircle2 } from 'lucide-react';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
      toast.success('Reset instructions processed');
    } catch (err: any) {
      toast.error(err.response?.data?.detail || 'Could not process request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-900 flex items-center justify-center p-4">
      <Card className="max-w-md w-full">
        <CardContent className="space-y-4 pt-6">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Reset Password</h2>
          {sent ? (
            <div className="py-4 text-center space-y-3">
              <CheckCircle2 className="h-12 w-12 text-green-500 mx-auto" />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                If <b>{email}</b> is registered in SmartAttend, password reset instructions have been logged for your institutional administrator.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <p className="text-xs text-slate-500">
                Enter your registered institutional email address to request a password reset.
              </p>
              <Input
                label="Institutional Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                leftIcon={<Mail className="h-4 w-4" />}
                required
              />
              <Button type="submit" isLoading={submitting} className="w-full">
                Request Reset
              </Button>
            </form>
          )}
          <Link to="/login" className="block">
            <Button variant="outline" className="w-full">Return to Login</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
