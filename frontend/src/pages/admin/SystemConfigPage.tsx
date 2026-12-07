import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { erpService } from '@/services/erp.service';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import toast from 'react-hot-toast';
import { Sliders, QrCode, MapPin, Save } from 'lucide-react';

export default function SystemConfigPage() {
  const [threshold, setThreshold] = useState(75);
  const [rotationInterval, setRotationInterval] = useState(25);
  const [expirationWindow, setExpirationWindow] = useState(30);
  const [geofenceRadius, setGeofenceRadius] = useState(100);
  const [gpsEnforced, setGpsEnforced] = useState(true);
  const [antiProxyMode, setAntiProxyMode] = useState(true);

  const { data: config } = useQuery({
    queryKey: ['system-config'],
    queryFn: () => erpService.getSystemConfig(),
  });

  useEffect(() => {
    if (config) {
      setThreshold(config.attendance_threshold_percentage ?? 75);
      setRotationInterval(config.qr_rotation_interval_seconds ?? 25);
      setExpirationWindow(config.qr_token_expiration_seconds ?? 30);
      setGeofenceRadius(config.gps_geofence_radius_meters ?? 100);
      setGpsEnforced(config.gps_verification_enabled ?? true);
      setAntiProxyMode(config.anti_proxy_detection_enabled ?? true);
    }
  }, [config]);

  const mutation = useMutation({
    mutationFn: () =>
      erpService.updateSystemConfig({
        attendance_threshold_percentage: threshold,
        qr_rotation_interval_seconds: rotationInterval,
        qr_token_expiration_seconds: expirationWindow,
        gps_geofence_radius_meters: geofenceRadius,
        gps_verification_enabled: gpsEnforced,
        anti_proxy_detection_enabled: antiProxyMode,
      }),
    onSuccess: () => {
      toast.success('System parameters saved and synchronized!');
    },
    onError: () => {
      toast.error('Failed to save system configuration');
    },
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-white">System Configuration</h2>
        <p className="text-sm text-slate-500">Configure institutional attendance rules, cryptographic parameters, and thresholds</p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <Sliders className="h-5 w-5 text-primary-600" />
                Academic Attendance Policy
              </h3>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mandatory Minimum Attendance Percentage
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="50"
                    max="100"
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-24 px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold font-mono"
                  />
                  <span className="text-sm font-semibold">%</span>
                  <Badge variant="warning">University Mandate</Badge>
                </div>
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiProxyMode}
                    onChange={(e) => setAntiProxyMode(e.target.checked)}
                  />
                  Enable Anti-Proxy Detection & Duplicate Submission Guard
                </label>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <h3 className="font-semibold text-lg flex items-center gap-2">
                <QrCode className="h-5 w-5 text-primary-600" />
                Dynamic QR & Geofence Settings
              </h3>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    QR Rotation (sec)
                  </label>
                  <input
                    type="number"
                    min="10"
                    max="60"
                    value={rotationInterval}
                    onChange={(e) => setRotationInterval(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Token Expiration (sec)
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="120"
                    value={expirationWindow}
                    onChange={(e) => setExpirationWindow(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-primary-600" />
                  GPS Geofence Radius (meters)
                </label>
                <input
                  type="number"
                  min="25"
                  max="1000"
                  value={geofenceRadius}
                  onChange={(e) => setGeofenceRadius(Number(e.target.value))}
                  className="w-32 px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg font-bold font-mono"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gpsEnforced}
                    onChange={(e) => setGpsEnforced(e.target.checked)}
                  />
                  Enable Classroom GPS Verification Support
                </label>
              </div>
            </CardContent>
          </Card>
        </div>

        <Button type="submit" isLoading={mutation.isPending} leftIcon={<Save className="h-4 w-4" />}>
          Save System Configuration
        </Button>
      </form>
    </div>
  );
}
