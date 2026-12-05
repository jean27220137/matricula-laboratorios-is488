import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AuthState {
  token: string | null;
  role: 'student' | 'admin' | null;
  name: string | null;
  studentId: number | null;
  login: (token: string, role: 'student' | 'admin', name: string, studentId: number) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      token: null,
      role: null,
      name: null,
      studentId: null,
      login: (token, role, name, studentId) => set({ token, role, name, studentId }),
      logout: () => set({ token: null, role: null, name: null, studentId: null }),
      isAuthenticated: () => !!get().token,
    }),
    { name: 'auth' }
  )
);
