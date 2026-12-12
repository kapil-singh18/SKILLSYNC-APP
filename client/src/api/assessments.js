import http from './http';

export async function getAssessmentSkillsApi() {
  const { data } = await http.get('/assessments/skills');
  return data.data;
}

export async function startAssessmentApi({ skillKey, level }) {
  const { data } = await http.post(
    '/assessments/start',
    { skillKey, level },
    { timeout: 60000 },
  );
  return data.data;
}

export async function getAttemptApi(attemptId) {
  const { data } = await http.get(
    `/assessments/attempts/${encodeURIComponent(attemptId)}`,
  );
  return data.data;
}

export async function saveAnswersApi(attemptId, answers) {
  const { data } = await http.put(
    `/assessments/attempts/${encodeURIComponent(attemptId)}/answers`,
    { answers },
  );
  return data.data;
}

export async function submitAttemptApi(attemptId, answers) {
  const body = answers !== undefined ? { answers } : {};
  const { data } = await http.post(
    `/assessments/attempts/${encodeURIComponent(attemptId)}/submit`,
    body,
  );
  return data.data;
}

export async function listAttemptsApi({ page = 1, limit = 10 } = {}) {
  const { data } = await http.get('/assessments/attempts', {
    params: { page, limit },
  });
  return data.data;
}

export async function reportQuestionApi(questionId, reason) {
  const { data } = await http.post(
    `/assessments/questions/${encodeURIComponent(questionId)}/report`,
    { reason },
  );
  return data.data;
}
