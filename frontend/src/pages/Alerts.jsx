import { useCallback, useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

export default function Alerts() {
  const { user } = useAuth();
  const [alerts, setAlerts] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      setAlerts(await api("/alerts"));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (user.role === "INSTRUCTOR") load();
  }, [user.role, load]);

  if (user.role !== "INSTRUCTOR") return <Navigate to="/" replace />;

  async function dismiss(alert) {
    setBusyId(alert.enrollmentId);
    setError("");
    try {
      await api(`/alerts/${alert.enrollmentId}/dismiss`, { method: "POST" });
      await load();
      window.dispatchEvent(new Event("alerts-changed")); // tells the navigation badge to refresh
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Inactivity alerts</h1>
        <p className="text-sm text-gray-600 mt-1">
          Learners who are in progress but have made no progress for more than 14 days. A dismissed alert
          comes back if the learner makes progress again and then goes quiet for another 14 days.
        </p>
      </div>

      {error && <p className="text-red-600">{error}</p>}

      {!alerts ? (
        <p className="text-gray-500">Loading alerts...</p>
      ) : alerts.length === 0 ? (
        <div className="bg-white border rounded-xl p-6 text-gray-600">No inactive learners right now.</div>
      ) : (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="p-3">Learner</th>
                <th className="p-3">Course</th>
                <th className="p-3">Last progress</th>
                <th className="p-3 text-right">Days quiet</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {alerts.map((a) => (
                <tr key={a.enrollmentId} className="border-b last:border-0">
                  <td className="p-3">
                    {a.learner.name}
                    <div className="text-xs text-gray-500">{a.learner.email}</div>
                  </td>
                  <td className="p-3">
                    <Link className="text-indigo-600 hover:underline" to={`/courses/${a.course.id}`}>
                      {a.course.title}
                    </Link>
                  </td>
                  <td className="p-3 text-gray-600">{new Date(a.lastProgressAt).toLocaleDateString("en-IN")}</td>
                  <td className="p-3 text-right font-medium text-red-600">{a.daysInactive}</td>
                  <td className="p-3 text-right">
                    <button
                      disabled={busyId === a.enrollmentId}
                      onClick={() => dismiss(a)}
                      className="px-3 py-1.5 rounded-md border text-xs hover:bg-gray-100 disabled:opacity-50"
                    >
                      {busyId === a.enrollmentId ? "Dismissing..." : "Dismiss"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}