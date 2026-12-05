const BASE = '/api';

async function request<T>(path: string, options?: RequestInit & { token?: string }): Promise<T> {
  const { token, ...rest } = options ?? {};
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(`${BASE}${path}`, { ...rest, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'UNKNOWN' }));
    throw Object.assign(new Error((err as { message?: string }).message ?? 'Request failed'), { status: res.status, code: (err as { error?: string }).error });
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  login: (body: { code: string; password: string; turnstileToken: string }) =>
    request<{ token: string; role: string; name: string; studentId: number }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),

  logout: (token: string) =>
    request<void>('/auth/logout', { method: 'POST', token }),

  getCourses: (token: string) =>
    request<unknown[]>('/courses', { token }),

  enroll: (token: string, groupId: number, turnstileToken: string) =>
    request<{ enrollmentId: number; groupName: string; courseName: string; enrolledAt: string }>('/enrollment', {
      method: 'POST', token, body: JSON.stringify({ groupId, turnstileToken }),
    }),

  withdraw: (token: string, enrollmentId: number) =>
    request<void>(`/enrollment/${enrollmentId}`, { method: 'DELETE', token }),

  getMyEnrollments: (token: string) =>
    request<unknown[]>('/enrollment/mine', { token }),

  getCertificateStatus: (token: string, enrollmentId: number) =>
    fetch(`${BASE}/certificate/${enrollmentId}`, {
      headers: { Authorization: `Bearer ${token}` },
      redirect: 'manual',
    }),

  askFaq: (token: string, question: string) =>
    request<{ answer: string }>('/ai/faq', { method: 'POST', token, body: JSON.stringify({ question }) }),

  // Admin
  createCourse: (token: string, body: { code: string; name: string; semester: string }) =>
    request<{ id: number }>('/admin/courses', { method: 'POST', token, body: JSON.stringify(body) }),

  createGroup: (token: string, courseId: number, body: object) =>
    request<{ id: number }>(`/admin/courses/${courseId}/groups`, { method: 'POST', token, body: JSON.stringify(body) }),

  setWindow: (token: string, groupId: number, openAt: string, closeAt: string) =>
    request<unknown>(`/admin/groups/${groupId}/window`, { method: 'PUT', token, body: JSON.stringify({ openAt, closeAt }) }),

  closeWindowNow: (token: string, groupId: number) =>
    request<unknown>(`/admin/groups/${groupId}/window/close`, { method: 'PUT', token }),

  getGroupEnrollments: (token: string, groupId: number) =>
    request<unknown>(`/admin/groups/${groupId}/enrollments`, { token }),
};
