import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui/States";

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={<Compass className="size-5" />}
      title="Page not found"
      message="The page you are looking for does not exist."
      action={
        <Link to="/" className="text-sm font-medium text-accent hover:underline">
          Back to overview
        </Link>
      }
    />
  );
}
