import http from './http';

export async function getProfileApi() {
  const { data } = await http.get('/profile');
  return data.data;
}

export async function updateProfileApi(payload) {
  const { data } = await http.put('/profile', payload);
  return data.data;
}

export async function switchRoleApi(payload) {
  const { data } = await http.put('/profile/role', payload);
  return data.data;
}

export async function uploadAvatarApi(file) {
  const formData = new FormData();
  formData.append('avatar', file);
  const { data } = await http.post('/profile/avatar', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data.data;
}

export async function deleteAvatarApi() {
  const { data } = await http.delete('/profile/avatar');
  return data.data;
}

export async function suggestSkillsApi(q) {
  const { data } = await http.get('/skills/suggest', {
    params: { q },
  });
  return data.data;
}

export async function getPublicProfileApi(id) {
  const { data } = await http.get(`/users/${encodeURIComponent(id)}`);
  return data.data;
}

export async function updateOnboardingApi(payload) {
  const { data } = await http.patch('/profile/onboarding', payload);
  return data.data;
}
