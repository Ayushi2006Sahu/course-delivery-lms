import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";

function Stat({ label, value, to }) {
  const body = (
    <div className="bg-white border rounded-xl p-4 h-full">
      <div className="text-3xl font-semibold">{value}</div>
      <div className="text-sm text-gray-600 mt-1">{label}</div>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

function WeeklyChart({ weeks }) {
  const max = Math.max(1, ...weeks.map((w) => w.completions));
  return (
    <div>
      <div className="flex items-end gap-3 h-44">
        {weeks.map((w) => (
          <div key={w.weekStart} className="flex-1 flex flex-col items-center justify-end h-full">
            <span className="text-xs text-gray-600 mb-1">{w.completions}</span>
            <div
              className="w-full rounded-t bg-indigo-500"
              style={{ height: `${(w.completions / max) * 100}%`, minHeight: w.completions ? 4 : 2 }}
              title={`${w.completions} completions`}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-3 mt-2">
        {weeks.map((w) => (
          <div key={w.weekStart} className="flex-1 text-center text-xs text-gray-500">
            {new Date(w.weekStart).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-400 mt-2">Week starting (Monday, UTC)</p>
    </div>
  );
}

export default function InstructorDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/dashboard").then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!data) return <p className="text-gray-500">Loading dashboard...</p>;

  const { headline, progressStates, enrollmentsByCourse, completionsByWeek } = data;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Stat label="Total learners" value={headline.totalLearners} />
        <Stat label="Published courses" value={headline.publishedCourses} to="/courses" />
        <Stat label="Completions this month" value={headline.completionsThisMonth} />
        <Stat label="Learners in progress" value={headline.learnersInProgress} />
        <Stat label="Inactivity alerts" value={headline.inactivityAlerts} to="/alerts" />
      </div>

      <section>
        <h2 className="text-lg font-semibold mb-3">Enrollments by progress state</h2>
        <div className="grid grid-cols-3 gap-4">
          {["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].map((s) => (
            <div key={s} className="bg-white border rounded-xl p-4 flex items-center justify-between">
              <StatusBadge value={s} />
              <span className="text-2xl font-semibold">{progressStates[s]}</span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Enrollments by course</h2>
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="p-3">Course</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Enrolled</th>
                <th className="p-3 text-right">Not started</th>
                <th className="p-3 text-right">In progress</th>
                <th className="p-3 text-right">Completed</th>
              </tr>
            </thead>
            <tbody>
              {enrollmentsByCourse.map((c) => (
                <tr key={c.courseId} className="border-b last:border-0">
                  <td className="p-3">
                    <Link className="text-indigo-600 hover:underline" to={`/courses/${c.courseId}`}>
                      {c.title}
                    </Link>
                  </td>
                  <td className="p-3"><StatusBadge value={c.courseStatus} /></td>
                  <td className="p-3 text-right font-medium">{c.total}</td>
                  <td className="p-3 text-right">{c.NOT_STARTED}</td>
                  <td className="p-3 text-right">{c.IN_PROGRESS}</td>
                  <td className="p-3 text-right">{c.COMPLETED}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-3">Completions, last 8 weeks</h2>
        <div className="bg-white border rounded-xl p-4">
          <WeeklyChart weeks={completionsByWeek} />
        </div>
      </section>
    </div>
  );
}