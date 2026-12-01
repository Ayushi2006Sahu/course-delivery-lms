import { useState } from "react";
import { api } from "../api";
import StatusBadge from "./StatusBadge";

const input = "w-full rounded-md border border-gray-300 px-3 py-2 text-sm";
const smallBtn = "px-2.5 py-1 rounded-md border text-xs hover:bg-gray-100 disabled:opacity-40";

function LessonForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ title: initial?.title || "", content: initial?.content || "" });
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    await onSubmit(form);
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-2 bg-gray-50 border rounded-lg p-3">
      <input className={input} placeholder="Lesson title" value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })} required />
      <textarea className={input} rows={3} placeholder="Lesson content" value={form.content}
        onChange={(e) => setForm({ ...form, content: e.target.value })} required />
      <div className="flex gap-2">
        <button disabled={busy} className="rounded-md bg-indigo-600 text-white px-3 py-1.5 text-sm disabled:opacity-60">
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="rounded-md border px-3 py-1.5 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function LessonList({ course, isInstructor, onChanged }) {
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [adding, setAdding] = useState(false);

  const lessons = course.lessons;
  const base = `/courses/${course.id}/lessons`;
  const editable = isInstructor && course.status !== "ARCHIVED";
  const enrollment = course.myEnrollment;
  const done = new Set(enrollment?.completedLessonIds || []);
  const canLearn = enrollment && course.status === "PUBLISHED" && enrollment.status !== "COMPLETED";

  // Runs an API call, shows the server's message if it fails, reloads the course if it works
  async function run(fn) {
    setError("");
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e.message);
    }
  }

  const add = (values) =>
    run(async () => {
      await api(base, { method: "POST", body: values });
      setAdding(false);
    });

  const save = (lesson, values) =>
    run(async () => {
      await api(`${base}/${lesson.id}`, { method: "PATCH", body: values });
      setEditingId(null);
    });

  const remove = (lesson) => {
    if (!window.confirm(`Remove "${lesson.title}"? Learner progress on it is removed too.`)) return;
    return run(() => api(`${base}/${lesson.id}`, { method: "DELETE" }));
  };

  // the server wants the full list of ids in the new order
  const move = (index, delta) =>
    run(async () => {
      const ids = lessons.map((l) => l.id);
      const target = index + delta;
      [ids[index], ids[target]] = [ids[target], ids[index]];
      await api(`${base}/reorder`, { method: "PUT", body: { lessonIds: ids } });
    });

  const complete = (lesson) =>
    run(() => api(`/enrollments/${enrollment.id}/lessons/${lesson.id}/complete`, { method: "POST" }));

  const percent = lessons.length ? Math.round((done.size / lessons.length) * 100) : 0;

  return (
    <section className="bg-white border rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Lessons ({lessons.length})</h2>
        {editable && !adding && (
          <button className={smallBtn} onClick={() => setAdding(true)}>+ Add lesson</button>
        )}
      </div>

      {isInstructor && course.status === "ARCHIVED" && (
        <p className="text-sm text-amber-700">Restore this course to change its lessons.</p>
      )}

      {enrollment && (
        <div>
          <div className="flex items-center gap-3 text-sm text-gray-600 mb-1">
            <StatusBadge value={enrollment.status} />
            <span>{done.size} of {lessons.length} lessons ({percent}%)</span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-500" style={{ width: `${percent}%` }} />
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {adding && <LessonForm submitLabel="Add lesson" onSubmit={add} onCancel={() => setAdding(false)} />}

      {lessons.length === 0 && !adding && (
        <p className="text-sm text-gray-500">
          This course has no lessons yet.{editable ? " Add one before publishing." : ""}
        </p>
      )}

      <ol className="space-y-3">
        {lessons.map((lesson, index) => (
          <li key={lesson.id} className="border rounded-lg p-3">
            {editingId === lesson.id ? (
              <LessonForm
                initial={lesson}
                submitLabel="Save lesson"
                onSubmit={(values) => save(lesson, values)}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <div className="flex gap-3">
                <div className="text-sm font-semibold text-gray-400 w-6">{index + 1}</div>
                <div className="flex-1">
                  <div className="font-medium">{lesson.title}</div>
                  <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{lesson.content}</p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  {editable && (
                    <div className="flex gap-1">
                      <button className={smallBtn} disabled={index === 0} onClick={() => move(index, -1)}>Up</button>
                      <button className={smallBtn} disabled={index === lessons.length - 1} onClick={() => move(index, 1)}>Down</button>
                      <button className={smallBtn} onClick={() => setEditingId(lesson.id)}>Edit</button>
                      <button className={smallBtn} onClick={() => remove(lesson)}>Delete</button>
                    </div>
                  )}
                  {enrollment &&
                    (done.has(lesson.id) ? (
                      <span className="text-sm text-green-700">Done ✓</span>
                    ) : (
                      canLearn && (
                        <button className="rounded-md bg-indigo-600 text-white px-3 py-1 text-xs" onClick={() => complete(lesson)}>
                          Mark complete
                        </button>
                      )
                    ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}