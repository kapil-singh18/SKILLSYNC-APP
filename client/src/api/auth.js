import http from './http';

export async function registerApi(payload) {
  const { data } = await http.post('/auth/register', payload);
  return data.data;
}

export async function loginApi(payload) {
  const { data } = await http.post('/auth/login', payload);
  return data.data;
}

export async function verifyEmailApi(payload) {
  const { data } = await http.post('/auth/verify-email', payload);
  return data.data;
}

export async function resendVerificationApi(payload) {
  const { data } = await http.post('/auth/resend-verification', payload);
  return data.data;
}

export async function forgotPasswordApi(payload) {
  const { data } = await http.post('/auth/forgot-password', payload);
  return data.data;
}

export async function resetPasswordApi(payload) {
  const { data } = await http.post('/auth/reset-password', payload);
  return data.data;
}

export async function changePasswordApi(payload) {
  const { data } = await http.post('/auth/change-password', payload);
  return data.data;
}

export async function logoutAllApi() {
  const { data } = await http.post('/auth/logout-all');
  return data.data;
}

export async function getMeApi() {
  const { data } = await http.get('/auth/me');
  return data.data;
}
