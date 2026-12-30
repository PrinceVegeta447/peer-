import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-semibold text-[var(--primary)]">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--fg)]">Page not found</h1>
      <p className="mt-2 text-sm text-[var(--muted-fg)]">
        The page you are looking for doesn’t exist or may have moved.
      </p>
      <Link to="/" className="mt-6">
        <Button variant="outline">
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Button>
      </Link>
    </div>
  );
}
