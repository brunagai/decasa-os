"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 shadow-sm">
      <h2 className="text-base font-semibold text-red-900">
        Algo deu errado
      </h2>
      <p className="mt-2 text-sm text-red-800">
        Não foi possível carregar esta página. Tente novamente.
      </p>
      {process.env.NODE_ENV === "development" && error?.message && (
        <p className="mt-3 rounded-md bg-white/70 px-3 py-2 font-mono text-xs text-red-700">
          {error.message}
        </p>
      )}
      <button
        type="button"
        onClick={() => reset()}
        className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
      >
        Tentar de novo
      </button>
    </div>
  );
}
