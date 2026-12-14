import http from './http';

export async function uploadResumeApi(file, { label, onUploadProgress } = {}) {
  const formData = new FormData();
  formData.append('resume', file);
  if (typeof label === 'string' && label.trim()) {
    formData.append('label', label.trim());
  }

  const { data } = await http.post('/resumes', formData, {
    timeout: 60000,
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress,
  });
  return data.data;
}

export async function listResumesApi() {
  const { data } = await http.get('/resumes');
  return data.data;
}

export async function getPrimaryResumeSummaryApi() {
  const { data } = await http.get('/resumes/primary-summary');
  return data.data;
}

export async function getResumeApi(id) {
  const { data } = await http.get(`/resumes/${encodeURIComponent(id)}`);
  return data.data;
}

export async function updateResumeApi(id, payload) {
  const { data } = await http.patch(`/resumes/${encodeURIComponent(id)}`, payload);
  return data.data;
}

export async function deleteResumeApi(id) {
  const { data } = await http.delete(`/resumes/${encodeURIComponent(id)}`);
  return data.data;
}

export async function analyzeResumeApi(id) {
  const { data } = await http.post(
    `/resumes/${encodeURIComponent(id)}/analyze`,
    undefined,
    { timeout: 70000 },
  );
  return data.data;
}

export async function getResumeDownloadUrlApi(id) {
  const { data } = await http.get(
    `/resumes/${encodeURIComponent(id)}/download-url`,
  );
  return data.data;
}

export async function importResumeSkillsApi(id, payload) {
  const { data } = await http.post(
    `/resumes/${encodeURIComponent(id)}/import-skills`,
    payload,
  );
  return data.data;
}
