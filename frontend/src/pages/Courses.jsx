import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import StatusBadge from "../components/StatusBadge";
import CourseForm from "../components/CourseForm";

const select = "rounded-md border border-gray-300 px-3 py-2 text-sm bg-white";
// small on purpose so the demo data shows pagination; raise it for real use
const PAGE_SIZE = 4;

export default function Courses() {
  const { user } = useAuth();
  const isInstructor = user.role === "INSTRUCTOR";
  const navigate = useNavigate();

  // Filters live in the URL, so a refreshed or shared link shows the same list
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ categories: [], instructors: [] });
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState(params.get("q") || "");

  const sort = params.get("sort") || "createdAt";
  const order = params.get("order") || "desc";
  const page = Number(params.get("page") || 1);
  const query = params.toString();

  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === "" || value == null) next.delete(key);
      else next.set(key, value);
    }
    if (!("page" in changes)) next.delete("page"); // any filter change goes back to page 1
    setParams(next);
  }

  useEffect(() => {
    api("/courses/filters").then(setFilters).catch(() => {});
  }, []);

  // wait 300 ms after typing before asking the server
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== (params.get("q") || "")) update({ q: search.trim() });
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  useEffect(() => {
    let alive = true;
    api(`/courses?${query}&pageSize=${PAGE_SIZE}`)
      .then((d) => {
        if (alive) {
          setData(d);
          setError("");
        }
      })
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [query]);

  async function create(values) {
    const course = await api("/courses", { method: "POST", body: values });
    navigate(`/courses/${course.id}`);
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{isInstructor ? "Courses" : "Course catalogue"}</h1>
        {isInstructor && !creating && (
          <button onClick={() => setCreating(true)} className="rounded-md bg-indigo-600 text-white px-4 py-2 text-sm font-medium">
            New course
          </button>
        )}
      </div>

      {creating && (
        <div className="bg-white border rounded-xl p-5">
          <h2 className="font-semibold mb-3">New course (starts as a draft)</h2>
          <CourseForm submitLabel="Create course" onSubmit={create} onCancel={() => setCreating(false)} />
        </div>
      )}

      <div className="bg-white border rounded-xl p-4 flex flex-wrap gap-3 items-center">
        <input className={`${select} w-64`} placeholder="Search titles and descriptions"
          value={search} onChange={(e) => setSearch(e.target.value)} />

        <select className={select} value={params.get("category") || ""} onChange={(e) => update({ category: e.target.value })}>
          <option value="">All categories</option>
          {filters.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>

        {isInstructor && (
          <select className={select} value={params.get("status") || ""} onChange={(e) => update({ status: e.target.value })}>
            <option value="">All statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        )}

        <select className={select} value={params.get("instructor") || ""} onChange={(e) => update({ instructor: e.target.value })}>
          <option value="">All instructors</option>
          {filters.instructors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>

        <div className="flex items-center gap-2 ml-auto">
          <span className="text-sm text-gray-500">Sort by</span>
          <select className={select} value={sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="createdAt">Created date</option>
            <option value="title">Title</option>
            <option value="enrollments">Enrollments</option>
          </select>
          <button className={select} onClick={() => update({ order: order === "asc" ? "desc" : "asc" })}>
            {order === "asc" ? "Ascending ↑" : "Descending ↓"}
          </button>
        </div>
      </div>

      {error && <p className="text-red-600">{error}</p>}
      {!data ? (
        <p className="text-gray-500">Loading courses...</p>
      ) : (
        <>
          <p className="text-sm text-gray-600">{data.total} {data.total === 1 ? "match" : "matches"}</p>

          <div className="bg-white border rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-gray-500 border-b">
                <tr>
                  <th className="p-3">Course</th>
                  {isInstructor && <th className="p-3">Status</th>}
                  <th className="p-3">Instructor</th>
                  <th className="p-3 text-right">Lessons</th>
                  <th className="p-3 text-right">Enrolled</th>
                  <th className="p-3">Created</th>
                  {!isInstructor && <th className="p-3">My progress</th>}
                </tr>
              </thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="p-3">
                      <Link className="text-indigo-600 font-medium hover:underline" to={`/courses/${c.id}`}>{c.title}</Link>
                      <div className="text-xs text-gray-500">{c.category}</div>
                    </td>
                    {isInstructor && <td className="p-3"><StatusBadge value={c.status} /></td>}
                    <td className="p-3">{c.createdBy.name}</td>
                    <td className="p-3 text-right">{c.lessonCount}</td>
                    <td className="p-3 text-right">{c.enrollmentCount}</td>
                    <td className="p-3 text-gray-600">{new Date(c.createdAt).toLocaleDateString("en-IN")}</td>
                    {!isInstructor && (
                      <td className="p-3">
                        {c.myProgress ? <StatusBadge value={c.myProgress} /> : <span className="text-gray-400">Not enrolled</span>}
                      </td>
                    )}
                  </tr>
                ))}
                {data.items.length === 0 && (
                  <tr><td className="p-6 text-center text-gray-500" colSpan={7}>No courses match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <button className={select} disabled={page <= 1} onClick={() => update({ page: page - 1 })}>Previous</button>
            <span className="text-gray-600">Page {data.page} of {Math.max(1, data.totalPages)}</span>
            <button className={select} disabled={page >= data.totalPages} onClick={() => update({ page: page + 1 })}>Next</button>
          </div>
        </>
      )}
    </div>
  );
}