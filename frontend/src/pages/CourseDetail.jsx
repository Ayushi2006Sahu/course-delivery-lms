import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import StatusBadge from "../components/StatusBadge";
import CourseForm from "../components/CourseForm";
import LessonList from "../components/LessonList";
import EnrollmentPanel from "../components/EnrollmentPanel";
import ActivityLog from "../components/ActivityLog";

// The one move an instructor can make from each state
const STATUS_ACTIONS = {
  DRAFT: { label: "Publish", path: "publish" },
  PUBLISHED: {
    label: "Archive",
    path: "archive",
    confirm: "Archive this course? It leaves the catalogue, but lessons and enrollments are kept.",
  },
  ARCHIVED: { label: "Restore", path: "restore" },
};

export default function CourseDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isInstructor = user.role === "INSTRUCTOR";

  const [course, setCourse] = useState(null);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0); // bumps after every change so the lists reload

  const load = useCallback(async () => {
    try {
      setCourse(await api(`/courses/${id}`));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    await load();
    setVersion((v) => v + 1);
  }

  async function act(fn) {
    setActionError("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      setActionError(e.message);
    }
  }

  async function saveEdit(values) {
    await api(`/courses/${id}`, { method: "PATCH", body: values });
    setEditing(false);
    await refresh();
  }

  if (!course) {
    return error ? (
      <div className="space-y-3">
        <p className="text-red-600">{error}</p>
        <Link to="/courses" className="text-sm text-indigo-600 hover:underline">Back to courses</Link>
      </div>
    ) : (
      <p className="text-gray-500">Loading course...</p>
    );
  }

  const enrollment = course.myEnrollment;
  const statusAction = isInstructor ? STATUS_ACTIONS[course.status] : null;
  const btn = "px-3 py-1.5 rounded-md border text-sm hover:bg-gray-100";

  return (
    <div className="space-y-6">
      <Link to="/courses" className="text-sm text-indigo-600 hover:underline">← Back to courses</Link>

      <section className="bg-white border rounded-xl p-5 space-y-3">
        {editing ? (
          <CourseForm initial={course} submitLabel="Save changes" onSubmit={saveEdit} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold">{course.title}</h1>
                <div className="text-sm text-gray-500 mt-1">
                  {course.category} · by {course.createdBy.name} · created{" "}
                  {new Date(course.createdAt).toLocaleDateString("en-IN")} · {course.enrollmentCount} enrolled
                </div>
              </div>
              <StatusBadge value={course.status} />
            </div>

            <p className="text-gray-700 whitespace-pre-wrap">{course.description}</p>

            <div className="flex flex-wrap gap-2 pt-1">
              {isInstructor && <button className={btn} onClick={() => setEditing(true)}>Edit details</button>}
              {statusAction && (
                <button
                  className={`${btn} ${statusAction.path === "publish" ? "bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600" : ""}`}
                  onClick={() => {
                    if (statusAction.confirm && !window.confirm(statusAction.confirm)) return;
                    act(() => api(`/courses/${id}/${statusAction.path}`, { method: "POST" }));
                  }}
                >
                  {statusAction.label}
                </button>
              )}
              {!isInstructor && course.status === "PUBLISHED" && !enrollment && (
                <button
                  className="px-4 py-2 rounded-md bg-indigo-600 text-white text-sm font-medium"
                  onClick={() => act(() => api(`/courses/${id}/enroll`, { method: "POST" }))}
                >
                  Enrol in this course
                </button>
              )}
            </div>
            {actionError && <p className="text-sm text-red-600">{actionError}</p>}
          </>
        )}
      </section>

      <LessonList course={course} isInstructor={isInstructor} onChanged={refresh} />

      {isInstructor && <EnrollmentPanel course={course} version={version} onChanged={refresh} />}

      {(isInstructor || enrollment) && (
        <ActivityLog courseId={course.id} isInstructor={isInstructor} version={version} />
      )}
    </div>
  );
}