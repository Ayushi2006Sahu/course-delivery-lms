import { useEffect, useState } from "react";
import { api, downloadCsv } from "../api";
import StatusBadge from "./StatusBadge";

const input = "rounded-md border border-gray-300 px-3 py-2 text-sm";

const RESULT_LABELS = {
  NEWLY_ENROLLED: ["Newly enrolled", "text-green-700"],
  ALREADY_ENROLLED: ["Already enrolled", "text-amber-700"],
  UNKNOWN_ADDRESS: ["Unknown address", "text-red-700"],
};

export default function EnrollmentPanel({ course, version, onChanged }) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [bulkResult, setBulkResult] = useState(null);
  const published = course.status === "PUBLISHED";

  // version changes after every action on the page, so this list stays fresh
  useEffect(() => {
    api(`/courses/${course.id}/enrollments`).then(setRows).catch((e) => setError(e.message));
  }, [course.id, version]);

  async function run(fn) {
    setError("");
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e.message);
    }
  }

  function enrolOne(e) {
    e.preventDefault();
    return run(async () => {
      await api(`/courses/${course.id}/enrollments`, { method: "POST", body: { email } });
      setEmail("");
    });
  }

  function enrolBulk(e) {
    e.preventDefault();
    return run(async () => {
      setBulkResult(await api(`/courses/${course.id}/bulk-enroll`, { method: "POST", body: { emails: bulkText } }));
      setBulkText("");
    });
  }

  async function readFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    setBulkText((current) => (current ? current + "\n" : "") + text);
    e.target.value = "";
  }

  return (
    <section className="bg-white border rounded-xl p-5 space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Enrolled learners ({rows.length})</h2>
        <button
          className="px-3 py-1.5 rounded-md border text-sm hover:bg-gray-100"
          onClick={() => downloadCsv(course.id).catch((e) => setError(e.message))}
        >
          Export progress (CSV)
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">Nobody is enrolled yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-gray-500 border-b">
              <tr>
                <th className="py-2">Learner</th>
                <th className="py-2">Progress</th>
                <th className="py-2">Lessons</th>
                <th className="py-2">Last progress</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.enrollmentId} className="border-b last:border-0">
                  <td className="py-2">
                    {r.learner.name}
                    <div className="text-xs text-gray-500">{r.learner.email}</div>
                  </td>
                  <td className="py-2"><StatusBadge value={r.status} /></td>
                  <td className="py-2">{r.completedLessons} / {r.totalLessons}</td>
                  <td className="py-2 text-gray-600">
                    {r.lastProgressAt ? new Date(r.lastProgressAt).toLocaleDateString("en-IN") : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {published ? (
        <div className="grid md:grid-cols-2 gap-5 border-t pt-4">
          <form onSubmit={enrolOne} className="space-y-2">
            <h3 className="font-medium text-sm">Enrol one learner</h3>
            <div className="flex gap-2">
              <input className={`${input} flex-1`} type="email" placeholder="learner@example.com"
                value={email} onChange={(e) => setEmail(e.target.value)} required />
              <button className="rounded-md bg-indigo-600 text-white px-3 py-2 text-sm">Enrol</button>
            </div>
          </form>

          <form onSubmit={enrolBulk} className="space-y-2">
            <h3 className="font-medium text-sm">Bulk enrol</h3>
            <textarea className={`${input} w-full`} rows={4}
              placeholder="Paste email addresses: one per line, or separated by commas"
              value={bulkText} onChange={(e) => setBulkText(e.target.value)} required />
            <div className="flex items-center gap-3">
              <button className="rounded-md bg-indigo-600 text-white px-3 py-2 text-sm">Enrol all</button>
              <label className="text-xs text-gray-600">
                or upload a .csv / .txt (addresses only, no header row){" "}
                <input type="file" accept=".csv,.txt" onChange={readFile} className="block mt-1 text-xs" />
              </label>
            </div>
          </form>
        </div>
      ) : (
        <p className="text-sm text-gray-500 border-t pt-4">Only published courses accept enrollments.</p>
      )}

      {bulkResult && (
        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium">
            {bulkResult.summary.newlyEnrolled} newly enrolled, {bulkResult.summary.alreadyEnrolled} already
            enrolled, {bulkResult.summary.unknownAddress} unknown
          </p>
          <ul className="text-sm space-y-1 max-h-48 overflow-y-auto">
            {bulkResult.results.map((r) => (
              <li key={r.email} className="flex justify-between gap-3">
                <span>{r.email}</span>
                <span className={RESULT_LABELS[r.result][1]}>{RESULT_LABELS[r.result][0]}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}