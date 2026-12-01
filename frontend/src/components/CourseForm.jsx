import { useState } from "react";

const input = "w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

export default function CourseForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    title: initial?.title || "",
    description: initial?.description || "",
    category: initial?.category || "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input className={input} placeholder="Title" value={form.title} onChange={set("title")} required />
      <input className={input} placeholder="Category (for example Compliance)" value={form.category} onChange={set("category")} required />
      <textarea className={input} rows={4} placeholder="Description" value={form.description} onChange={set("description")} required />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy} className="rounded-md bg-indigo-600 text-white px-4 py-2 text-sm font-medium disabled:opacity-60">
          {busy ? "Saving..." : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className="rounded-md border px-4 py-2 text-sm">
          Cancel
        </button>
      </div>
    </form>
  );
}