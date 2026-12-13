import http from './http';

export async function discoverMatchesApi({
  type = 'peer',
  skill = '',
  page = 1,
  limit = 12,
  insights = true,
} = {}) {
  const params = {
    type,
    page,
    limit,
    insights: insights ? 'true' : 'false',
  };
  if (skill && skill.trim()) {
    params.skill = skill.trim();
  }
  const { data } = await http.get('/matches/discover', { params });
  return {
    ...data.data,
    hiddenFromMatching: Boolean(data.meta?.hiddenFromMatching),
  };
}

export async function dismissMatchApi(userId) {
  const { data } = await http.post(
    `/matches/${encodeURIComponent(userId)}/dismiss`,
  );
  return data.data;
}

export async function resetDismissedMatchesApi() {
  const { data } = await http.delete('/matches/dismissed');
  return data.data;
}
