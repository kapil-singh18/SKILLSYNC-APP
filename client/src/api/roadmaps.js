import http from './http';

export async function getRoadmapSuggestionsApi() {
  const { data } = await http.get('/roadmaps/suggestions');
  return data.data;
}

export async function listRoadmapsApi({
  status = 'active',
  page = 1,
  limit = 10,
} = {}) {
  const { data } = await http.get('/roadmaps', {
    params: { status, page, limit },
  });
  return data.data;
}

export async function getRoadmapApi(roadmapId) {
  const { data } = await http.get(`/roadmaps/${encodeURIComponent(roadmapId)}`);
  return data.data;
}

export async function generateRoadmapApi({
  goal,
  startingLevel,
  weeklyHours,
  durationWeeks,
}) {
  const { data } = await http.post(
    '/roadmaps',
    { goal, startingLevel, weeklyHours, durationWeeks },
    { timeout: 60000 },
  );
  return data.data;
}

export async function toggleRoadmapStepApi(roadmapId, stepId, completed) {
  const { data } = await http.patch(
    `/roadmaps/${encodeURIComponent(roadmapId)}/steps/${encodeURIComponent(stepId)}`,
    { completed },
  );
  return data.data;
}

export async function updateRoadmapStatusApi(roadmapId, status) {
  const { data } = await http.patch(
    `/roadmaps/${encodeURIComponent(roadmapId)}`,
    { status },
  );
  return data.data;
}

export async function deleteRoadmapApi(roadmapId) {
  const { data } = await http.delete(
    `/roadmaps/${encodeURIComponent(roadmapId)}`,
  );
  return data.data;
}
