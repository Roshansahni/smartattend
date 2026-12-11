import { api } from './api';
import type { Student, PaginatedResponse } from '@/types';

export const studentService = {
  async getStudents(page = 1, page_size = 50, search = ''): Promise<PaginatedResponse<Student>> {
    const { data } = await api.get<PaginatedResponse<Student>>('/students', {
      params: { page, page_size, search: search || undefined },
    });
    return data;
  },
  async createStudent(payload: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    enrollment_number: string;
    department_id: string;
    semester: number;
    batch_year: number;
    section?: string;
  }) {
    const { data } = await api.post<Student>('/students', payload);
    return data;
  },
  async toggleStatus(studentId: string) {
    const { data } = await api.patch(`/students/${studentId}/status`);
    return data;
  },
};
