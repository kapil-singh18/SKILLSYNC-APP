import http from './http';

export async function globalSearchApi({ q, types, limit = 5 }, signal) {
  const params = { q, limit };
  if (Array.isArray(types) && types.length > 0) {
    params.types = types.join(',');
  }
  const { data } = await http.get('/search', { params, signal });
  return data.data;
}
