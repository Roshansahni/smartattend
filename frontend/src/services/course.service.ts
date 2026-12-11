import { api } from './api';
import type { Course } from '@/types';

export const courseService = {
  async getCourses(): Promise<Course[]> {
    const { data } = await api.get<Course[]>('/courses');
    return data;
  },
  async createCourse(payload: {
    code: string;
    name: string;
    description?: string;
    department_id: string;
    credit_hours: number;
    semester: number;
  }): Promise<Course> {
    const { data } = await api.post<Course>('/courses', payload);
    return data;
  },
};
