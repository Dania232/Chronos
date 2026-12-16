export async function api(path, { method = 'GET', body, ...options } = {}) {
  const token = localStorage.getItem('chronos.token');
  const response = await fetch(`/api${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), ...options,
  });
  let result;
  try { result = await response.json(); } catch { throw new Error('Сервер повернув некоректну відповідь'); }
  if (!response.ok) {
    const error = new Error(result.message || 'Не вдалося виконати запит');
    error.status = response.status;
    throw error;
  }
  return result;
}
