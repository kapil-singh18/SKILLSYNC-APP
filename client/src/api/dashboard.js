import http from './http';

export async function getDashboardSummaryApi() {
  const { data } = await http.get('/dashboard/summary');
  return data.data;
}
