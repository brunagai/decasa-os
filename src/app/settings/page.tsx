"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import packageJson from "../../../package.json";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador",
  SELLER: "Vendedor",
};

const TIME_ZONE = "America/Sao_Paulo";

type SafeUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export default function SettingsPage() {
  const { data: session, status } = useSession();
  const loading = status === "loading";
  const authenticated = status === "authenticated" && !!session?.user;

  const role = session?.user?.role;
  const roleLabel = role ? ROLE_LABELS[role] ?? role : "—";
  const isAdmin = role === "ADMIN";

  const [users, setUsers] = useState<SafeUser[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [passwordDrafts, setPasswordDrafts] = useState<Record<string, string>>(
    {}
  );
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<"ADMIN" | "SELLER">("SELLER");
  const [creatingUser, setCreatingUser] = useState(false);
  const [createUserMessage, setCreateUserMessage] = useState<string | null>(
    null
  );
  const [createUserError, setCreateUserError] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [deleteUserError, setDeleteUserError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;

    setUsersLoading(true);
    setUsersError(null);

    try {
      const response = await fetch("/api/users");
      if (!response.ok) {
        throw new Error("Não foi possível carregar os usuários.");
      }
      const data: unknown = await response.json();
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida da lista de usuários.");
      }
      setUsers(data as SafeUser[]);
    } catch (err) {
      setUsersError(
        err instanceof Error ? err.message : "Erro ao carregar usuários."
      );
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (authenticated && isAdmin) {
      void loadUsers();
    }
  }, [authenticated, isAdmin, loadUsers]);

  async function handleCreateUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateUserMessage(null);
    setCreateUserError(null);

    if (newUserPassword.trim().length < 8) {
      setCreateUserError("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    setCreatingUser(true);
    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword.trim(),
          role: newUserRole,
        }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível cadastrar o usuário.");
      }

      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserRole("SELLER");
      setCreateUserMessage("Usuário cadastrado com sucesso.");
      await loadUsers();
    } catch (err) {
      setCreateUserError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao cadastrar usuário."
      );
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleDeleteUser(userId: string, userName: string) {
    const confirmed = window.confirm(
      `Apagar o usuário "${userName}"? Esta ação não pode ser desfeita.`
    );
    if (!confirmed) return;

    setDeletingUserId(userId);
    setDeleteUserError(null);
    setPasswordMessage(null);
    setPasswordError(null);

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível apagar o usuário.");
      }
      setPasswordMessage("Usuário apagado com sucesso.");
      await loadUsers();
    } catch (err) {
      setDeleteUserError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao apagar o usuário."
      );
    } finally {
      setDeletingUserId(null);
    }
  }

  async function handleResetPassword(
    event: FormEvent<HTMLFormElement>,
    userId: string
  ) {
    event.preventDefault();
    const password = (passwordDrafts[userId] ?? "").trim();
    setPasswordMessage(null);
    setPasswordError(null);

    if (password.length < 8) {
      setPasswordError("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    setSavingUserId(userId);

    try {
      const response = await fetch(`/api/users/${userId}/password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error || "Não foi possível redefinir a senha.");
      }

      setPasswordDrafts((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      setPasswordMessage("Senha atualizada com sucesso.");
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao redefinir a senha."
      );
    } finally {
      setSavingUserId(null);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Configurações
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Perfil da sessão ativa e informações gerais do sistema.
        </p>
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Carregando sessão...
        </div>
      )}

      {!loading && !authenticated && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <p className="text-sm font-medium text-amber-800">
            Sessão indisponível. Faça login novamente para ver o perfil.
          </p>
        </div>
      )}

      {!loading && authenticated && (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Perfil
            </h2>
            <dl className="mt-4 space-y-3">
              <div>
                <dt className="text-xs font-medium text-slate-500">Nome</dt>
                <dd className="mt-0.5 text-base font-medium text-slate-900">
                  {session.user.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">E-mail</dt>
                <dd className="mt-0.5 text-base text-slate-800">
                  {session.user.email ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Cargo</dt>
                <dd className="mt-0.5">
                  <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-sm font-medium text-slate-800">
                    {roleLabel}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Sistema
            </h2>
            <dl className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Versão do DeCasa OS
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {packageJson.version}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  Fuso horário
                </dt>
                <dd className="mt-0.5 text-sm font-medium text-slate-900">
                  {TIME_ZONE}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">
                  Status da sessão
                </dt>
                <dd className="mt-0.5">
                  <span className="inline-flex items-center gap-2 rounded-md bg-emerald-50 px-2 py-0.5 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Ativa
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          {isAdmin ? (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Usuários e senhas
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Cadastre novos usuários (administrador ou vendedor) e redefina
                senhas. A senha precisa ter pelo menos 8 caracteres.
              </p>

              <form
                onSubmit={(event) => void handleCreateUser(event)}
                className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4"
              >
                <h3 className="text-sm font-semibold text-slate-800">
                  Novo usuário
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-user-name"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Nome
                    </label>
                    <input
                      id="new-user-name"
                      value={newUserName}
                      onChange={(e) => setNewUserName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-user-email"
                      className="block text-xs font-medium text-slate-600"
                    >
                      E-mail
                    </label>
                    <input
                      id="new-user-email"
                      type="email"
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-user-password"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Senha inicial
                    </label>
                    <input
                      id="new-user-password"
                      type="password"
                      autoComplete="new-password"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                      placeholder="Mínimo 8 caracteres"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-user-role"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Papel
                    </label>
                    <select
                      id="new-user-role"
                      value={newUserRole}
                      onChange={(e) =>
                        setNewUserRole(e.target.value as "ADMIN" | "SELLER")
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                    >
                      <option value="SELLER">Vendedor</option>
                      <option value="ADMIN">Administrador</option>
                    </select>
                  </div>
                </div>
                {createUserMessage && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {createUserMessage}
                  </p>
                )}
                {createUserError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {createUserError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {creatingUser ? "Cadastrando..." : "Cadastrar usuário"}
                </button>
              </form>

              {usersLoading && (
                <p className="mt-4 text-sm text-slate-500">
                  Carregando usuários...
                </p>
              )}

              {usersError && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <p>{usersError}</p>
                  <button
                    type="button"
                    onClick={() => void loadUsers()}
                    className="mt-2 font-medium underline"
                  >
                    Tentar de novo
                  </button>
                </div>
              )}

              {passwordMessage && (
                <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                  {passwordMessage}
                </p>
              )}

              {passwordError && (
                <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {passwordError}
                </p>
              )}

              {deleteUserError && (
                <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {deleteUserError}
                </p>
              )}

              {!usersLoading && !usersError && (
                <ul className="mt-4 space-y-4">
                  {users.map((user) => (
                    <li
                      key={user.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900">
                            {user.name}
                          </p>
                          <p className="text-sm text-slate-600">{user.email}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                            {ROLE_LABELS[user.role] ?? user.role}
                          </span>
                          {session?.user?.id !== user.id && (
                            <button
                              type="button"
                              disabled={deletingUserId === user.id}
                              onClick={() =>
                                void handleDeleteUser(user.id, user.name)
                              }
                              className="rounded-md border border-rose-300 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                            >
                              {deletingUserId === user.id
                                ? "Apagando..."
                                : "Apagar"}
                            </button>
                          )}
                        </div>
                      </div>

                      <form
                        onSubmit={(event) =>
                          void handleResetPassword(event, user.id)
                        }
                        className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
                      >
                        <div className="flex-1">
                          <label
                            htmlFor={`password-${user.id}`}
                            className="block text-xs font-medium text-slate-600"
                          >
                            Nova senha
                          </label>
                          <input
                            id={`password-${user.id}`}
                            type="password"
                            autoComplete="new-password"
                            value={passwordDrafts[user.id] ?? ""}
                            onChange={(e) =>
                              setPasswordDrafts((prev) => ({
                                ...prev,
                                [user.id]: e.target.value,
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-slate-400"
                            placeholder="Mínimo 8 caracteres"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingUserId === user.id}
                          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {savingUserId === user.id
                            ? "Salvando..."
                            : "Redefinir senha"}
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Sessão
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Encerre o acesso neste dispositivo. Você precisará entrar novamente
              para usar o DeCasa OS.
            </p>
            <button
              type="button"
              onClick={() => void signOut({ callbackUrl: "/login" })}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Sair da conta
            </button>
          </section>
        </>
      )}
    </div>
  );
}
