import { useAuth } from "../auth";
import InstructorDashboard from "./InstructorDashboard";
import LearnerHome from "./LearnerHome";

export default function Home() {
  const { user } = useAuth();
  return user.role === "INSTRUCTOR" ? <InstructorDashboard /> : <LearnerHome />;
}