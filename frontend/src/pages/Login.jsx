import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Login({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const isRegister = mode === "register";
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (isRegister) await register(form.name, form.email, form.password);
      else await login(form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-md border border-gray-300 px-3 py-2 text-sm";

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-white rounded-xl border p-6 space-y-4">
        <h1 className="text-xl font-semibold">
          {isRegister ? "Create a learner account" : "Sign in"}
        </h1>

        {isRegister && (
          <input className={input} placeholder="Name" value={form.name} onChange={set("name")} required />
        )}
        <input className={input} type="email" placeholder="Email" value={form.email} onChange={set("email")} required />
        <input className={input} type="password" placeholder="Password" value={form.password} onChange={set("password")} required />

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          disabled={busy}
          className="w-full rounded-md bg-indigo-600 text-white py-2 text-sm font-medium disabled:opacity-60"
        >
          {busy ? "Please wait..." : isRegister ? "Sign up" : "Sign in"}
        </button>

        <p className="text-sm text-gray-600 text-center">
          {isRegister ? (
            <>Already have an account? <Link className="text-indigo-600" to="/login">Sign in</Link></>
          ) : (
            <>New learner? <Link className="text-indigo-600" to="/register">Create an account</Link></>
          )}
        </p>
      </form>
    </div>
  );
}