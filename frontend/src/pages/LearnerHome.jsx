import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import StatusBadge from "../components/StatusBadge";

export default function LearnerHome() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/me/enrollments").then(setItems).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!items) return <p className="text-gray-500">Loading your courses...</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">My learning</h1>

      {items.length === 0 ? (
        <div className="bg-white border rounded-xl p-6 text-gray-600">
          You are not enrolled in any course yet.{" "}
          <Link className="text-indigo-600 hover:underline" to="/courses">
            Browse the catalogue
          </Link>
          .
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {items.map((e) => {
            const percent = e.totalLessons ? Math.round((e.completedLessons / e.totalLessons) * 100) : 0;
            return (
              <div key={e.enrollmentId} className="bg-white border rounded-xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link className="font-medium text-indigo-700 hover:underline" to={`/courses/${e.course.id}`}>
                      {e.course.title}
                    </Link>
                    <div className="text-xs text-gray-500 mt-0.5">{e.course.category}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <StatusBadge value={e.status} />
                    {e.course.status === "ARCHIVED" && <StatusBadge value="ARCHIVED" />}
                  </div>
                </div>

                <div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-500" style={{ width: `${percent}%` }} />
                  </div>
                  <div className="text-xs text-gray-500 mt-1">
                    {e.completedLessons} of {e.totalLessons} lessons ({percent}%)
                  </div>
                </div>

                <div className="text-xs text-gray-500">
                  {e.completedAt
                    ? `Completed on ${new Date(e.completedAt).toLocaleDateString("en-IN")}`
                    : e.lastProgressAt
                    ? `Last activity ${new Date(e.lastProgressAt).toLocaleDateString("en-IN")}`
                    : `Enrolled on ${new Date(e.enrolledAt).toLocaleDateString("en-IN")}`}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}