import { api } from './api';
import type { AuthTokens, User } from '@/types';

export const authService = {
  async login(email: string, password: string): Promise<AuthTokens> {
    const { data } = await api.post<AuthTokens>('/auth/login', {
      email: email.trim().toLowerCase(),
      password,
    });
    return data;
  },
  async getMe(): Promise<User> {
    const { data } = await api.get<User>('/auth/me');
    return data;
  },
  async forgotPassword(email: string) {
    return (await api.post('/auth/forgot-password', { email })).data;
  },
  async changePassword(current_password: string, new_password: string) {
    return (await api.post('/auth/change-password', { current_password, new_password })).data;
  },
};
