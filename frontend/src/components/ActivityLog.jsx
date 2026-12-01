import { useEffect, useState } from "react";
import { api } from "../api";
import { describeActivity } from "../lib/describeActivity";

export default function ActivityLog({ courseId, isInstructor, version }) {
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    api(`/courses/${courseId}/activity?pageSize=100`).then(setData).catch((e) => setError(e.message));
  }, [courseId, version, reloads]);

  async function post(e) {
    e.preventDefault();
    setError("");
    try {
      await api(`/courses/${courseId}/comments`, { method: "POST", body: { text } });
      setText("");
      setReloads((n) => n + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="bg-white border rounded-xl p-5 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">{isInstructor ? "Activity log and comments" : "Comments"}</h2>
        <p className="text-xs text-gray-500">Entries cannot be edited or deleted, by anyone.</p>
      </div>

      <form onSubmit={post} className="flex gap-2">
        <input className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm"
          placeholder="Leave a comment" value={text} maxLength={1000}
          onChange={(e) => setText(e.target.value)} required />
        <button className="rounded-md bg-indigo-600 text-white px-4 py-2 text-sm">Post</button>
      </form>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {!data ? (
        <p className="text-sm text-gray-500">Loading...</p>
      ) : data.items.length === 0 ? (
        <p className="text-sm text-gray-500">Nothing here yet.</p>
      ) : (
        <ul className="space-y-3">
          {data.items.map((entry) => (
            <li key={entry.id} className="text-sm">
              <div className="text-xs text-gray-500">
                <span className="font-medium text-gray-700">{entry.actor.name}</span> ({entry.actor.role.toLowerCase()}) ·{" "}
                {new Date(entry.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
              </div>
              {entry.action === "COMMENT" ? (
                <p className="mt-1 bg-gray-50 border rounded-lg px-3 py-2 whitespace-pre-wrap">{describeActivity(entry)}</p>
              ) : (
                <p className="text-gray-700">{describeActivity(entry)}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.total > data.items.length && (
        <p className="text-xs text-gray-500">Showing the latest {data.items.length} of {data.total} entries.</p>
      )}
    </section>
  );
}