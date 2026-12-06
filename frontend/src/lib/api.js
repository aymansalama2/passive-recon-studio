export async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(payload.error || `Erreur HTTP ${response.status}`);
  return payload;
}

export function jsonPost(payload) {
  return {
    method: "POST",
    body: JSON.stringify(payload),
  };
}
