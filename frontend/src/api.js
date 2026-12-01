const BASE = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function api(path, { method = "GET", body, raw } = {}) {
  const headers = {};
  const token = localStorage.getItem("token");
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Token expired or invalid: go back to login
  if (res.status === 401 && token) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  }
  if (raw) return res;
  if (res.status === 204) return null;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

// CSV needs the login token too, so we fetch it and save it as a file
export async function downloadCsv(courseId) {
  const res = await api(`/courses/${courseId}/export.csv`, { raw: true });
  if (!res.ok) throw new Error("Could not export the CSV");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = `course-${courseId}-progress.csv`;
  a.click();
  URL.revokeObjectURL(url);
}