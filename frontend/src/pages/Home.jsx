import { useAuth } from "../auth";

export default function Home() {
  const { user } = useAuth();
  return (
    <div>
      <h1 className="text-2xl font-semibold">Welcome, {user.name}</h1>
      <p className="text-gray-600 mt-1">Signed in as {user.role.toLowerCase()}.</p>
    </div>
  );
}