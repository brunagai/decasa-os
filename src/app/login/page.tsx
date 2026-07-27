import { Suspense } from "react";
import LoginForm from "./LoginForm";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[70vh] max-w-md items-center justify-center text-sm text-slate-500">
          Carregando...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
