"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center p-4 font-sans">
        <div className="max-w-md rounded-xl border p-6 space-y-4">
          <h1 className="text-xl font-bold">Unexpected application error</h1>
          <p className="text-sm text-gray-600">
            Something went wrong while rendering this page. Please try again.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-lg border px-3 py-1.5 text-sm font-medium"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
