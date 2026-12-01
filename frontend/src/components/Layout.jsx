import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { api } from "../api";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [alertCount, setAlertCount] = useState(0);
  const isInstructor = user.role === "INSTRUCTOR";

  useEffect(() => {
    if (!isInstructor) return;
    let alive = true;
    const load = () =>
      api("/alerts/count")
        .then((d) => alive && setAlertCount(d.count))
        .catch(() => {});
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("alerts-changed", load); // pages fire this after a dismiss
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("alerts-changed", load);
    };
  }, [isInstructor]);

  const link = ({ isActive }) =>
    "px-3 py-2 rounded-md text-sm font-medium " +
    (isActive ? "bg-indigo-100 text-indigo-700" : "text-gray-600 hover:bg-gray-100");

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center gap-2">
          <Link to="/" className="font-semibold text-indigo-700 mr-4">
            Course Delivery
          </Link>

          {isInstructor ? (
            <>
              <NavLink to="/" end className={link}>Dashboard</NavLink>
              <NavLink to="/courses" className={link}>Courses</NavLink>
              <NavLink to="/alerts" className={link}>
                Alerts
                {alertCount > 0 && (
                  <span className="ml-2 rounded-full bg-red-600 text-white text-xs px-2 py-0.5">
                    {alertCount}
                  </span>
                )}
              </NavLink>
            </>
          ) : (
            <>
              <NavLink to="/" end className={link}>My learning</NavLink>
              <NavLink to="/courses" className={link}>Catalogue</NavLink>
            </>
          )}

          <div className="ml-auto flex items-center gap-3 text-sm text-gray-600">
            <span>{user.name} ({user.role.toLowerCase()})</span>
            <button
              onClick={() => { logout(); navigate("/login"); }}
              className="px-3 py-1.5 rounded-md border hover:bg-gray-100"
            >
              Log out
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}