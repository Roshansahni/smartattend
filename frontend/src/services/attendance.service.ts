import { api } from './api';
import type { AttendanceSession, QRTokenData, AttendanceRecord, LiveAttendanceRecord } from '@/types';

export interface StartCourseSessionPayload {
  gps_required?: boolean;
  location_lat?: number;
  location_lng?: number;
  location_radius_meters?: number;
  force_new?: boolean;
}

export const attendanceService = {
  async startCourseSession(courseId: string, payload?: StartCourseSessionPayload) {
    return (await api.post(`/attendance/course/${courseId}/start`, payload || {})).data;
  },
  async endCourseSession(courseId: string) {
    return (await api.post(`/attendance/course/${courseId}/end`)).data;
  },
  async getCourseStatus(courseId: string) {
    return (await api.get(`/attendance/course/${courseId}/status`)).data;
  },
  async createSession(data: any): Promise<AttendanceSession> {
    return (await api.post<AttendanceSession>('/attendance/sessions', data)).data;
  },
  async startSession(sessionId: string): Promise<AttendanceSession> {
    return (await api.post<AttendanceSession>(`/attendance/sessions/${sessionId}/start`)).data;
  },
  async endSession(sessionId: string): Promise<AttendanceSession> {
    return (await api.post<AttendanceSession>(`/attendance/sessions/${sessionId}/end`)).data;
  },
  async getQRCode(sessionId: string): Promise<QRTokenData> {
    return (await api.get<QRTokenData>(`/attendance/sessions/${sessionId}/qr`)).data;
  },
  async rotateQR(sessionId: string): Promise<QRTokenData> {
    return (await api.post<QRTokenData>(`/attendance/sessions/${sessionId}/qr/rotate`)).data;
  },
  async markAttendance(qr_token: string, lat?: number, lng?: number) {
    return (await api.post('/attendance/mark', { qr_token, lat, lng })).data;
  },
  async getSessionRecords(sessionId: string): Promise<LiveAttendanceRecord[]> {
    const { data } = await api.get<LiveAttendanceRecord[]>(`/attendance/sessions/${sessionId}/records`);
    return Array.isArray(data) ? data : [];
  },
  async editRecord(recordId: string, is_present: boolean, edit_reason: string) {
    return (await api.put(`/attendance/records/${recordId}`, { is_present, edit_reason })).data;
  },
  async getMyAttendance(): Promise<AttendanceRecord[]> {
    const { data } = await api.get<AttendanceRecord[]>('/attendance/my-attendance');
    return Array.isArray(data) ? data : [];
  },
  async getMySummary() {
    return (await api.get('/attendance/my-summary')).data;
  },
  async getManualRoster(courseId: string) {
    return (await api.get(`/attendance/course/${courseId}/manual-roster`)).data;
  },
  async markManualAttendance(data: {
    course_id: string;
    student_id: string;
    is_present: boolean;
    edit_reason: string;
    session_id?: string | null;
  }) {
    return (await api.post('/attendance/manual', data)).data;
  },
};
