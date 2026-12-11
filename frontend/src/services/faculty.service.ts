import { api } from './api';
import type { Faculty, PaginatedResponse } from '@/types';

export const facultyService = {
  async getFaculty(page = 1, page_size = 50): Promise<PaginatedResponse<Faculty>> {
    const { data } = await api.get<PaginatedResponse<Faculty>>('/faculty', {
      params: { page, page_size },
    });
    return data;
  },
  async createFaculty(payload: {
    email: string;
    password: string;
    full_name: string;
    phone?: string;
    employee_id: string;
    department_id: string;
    designation: string;
    specialization?: string;
  }) {
    const { data } = await api.post<Faculty>('/faculty', payload);
    return data;
  },
  async toggleStatus(facultyId: string) {
    const { data } = await api.patch(`/faculty/${facultyId}/status`);
    return data;
  },
};
