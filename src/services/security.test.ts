import { beforeEach, describe, expect, it, vi } from "vitest";
import { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

const { authMock, findManyMock, findUniqueMock, updateMock, createMock } =
  vi.hoisted(() => ({
    authMock: vi.fn(),
    findManyMock: vi.fn(),
    findUniqueMock: vi.fn(),
    updateMock: vi.fn(),
    createMock: vi.fn(),
  }));

vi.mock("@/lib/auth", () => ({
  auth: authMock,
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findMany: findManyMock,
      findUnique: findUniqueMock,
      update: updateMock,
      create: createMock,
    },
  },
}));

import { GET as listUsersRoute, POST as createUserRoute } from "@/app/api/users/route";
import { PATCH as resetPasswordRoute } from "@/app/api/users/[id]/password/route";
import {
  InvalidPasswordError,
  isAdminRole,
  listUsers,
  updateUserPassword,
} from "@/services/userService";

const SAFE_USER = {
  id: "user-seller-1",
  name: "Ana Vendedora",
  email: "ana@decasa.com",
  role: UserRole.SELLER,
  createdAt: new Date("2026-01-01T12:00:00.000Z"),
  updatedAt: new Date("2026-01-02T12:00:00.000Z"),
};

function sessionFor(role: UserRole, id = "session-user") {
  return {
    user: {
      id,
      name: "Sessão",
      email: "sessao@decasa.com",
      role,
    },
  };
}

describe("RBAC helpers", () => {
  it("recognizes ADMIN as privileged role", () => {
    expect(isAdminRole(UserRole.ADMIN)).toBe(true);
    expect(isAdminRole("ADMIN")).toBe(true);
  });

  it("blocks SELLER and empty roles from admin privileges", () => {
    expect(isAdminRole(UserRole.SELLER)).toBe(false);
    expect(isAdminRole("SELLER")).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);
    expect(isAdminRole("")).toBe(false);
  });
});

describe("API /api/users — list users (admin only)", () => {
  beforeEach(() => {
    authMock.mockReset();
    findManyMock.mockReset();
  });

  it("returns 401 when there is no session", async () => {
    authMock.mockResolvedValue(null);

    const response = await listUsersRoute();
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
    expect(findManyMock).not.toHaveBeenCalled();
  });

  it("returns 403 when SELLER tries to list users", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.SELLER));

    const response = await listUsersRoute();
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
    expect(findManyMock).not.toHaveBeenCalled();
  });

  it("allows ADMIN to list users without password fields", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.ADMIN, "admin-1"));
    findManyMock.mockResolvedValue([SAFE_USER]);

    const response = await listUsersRoute();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Array.isArray(body)).toBe(true);
    expect(body[0]).toMatchObject({
      id: SAFE_USER.id,
      email: SAFE_USER.email,
      role: UserRole.SELLER,
    });
    expect(body[0]).not.toHaveProperty("passwordHash");
    expect(body[0]).not.toHaveProperty("password");
    expect(findManyMock).toHaveBeenCalledTimes(1);
  });
});

describe("API /api/users — create user (admin only)", () => {
  beforeEach(() => {
    authMock.mockReset();
    findUniqueMock.mockReset();
    createMock.mockReset();
  });

  function postRequest(body: unknown) {
    return new NextRequest("http://localhost/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  const validBody = {
    name: "Bruno Vendedor",
    email: "bruno@decasa.com",
    password: "senha-forte",
    role: "SELLER",
  };

  it("returns 403 when SELLER tries to create a user", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.SELLER));

    const response = await createUserRoute(postRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
    expect(createMock).not.toHaveBeenCalled();
  });

  it("allows ADMIN to create a seller without exposing password hash", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.ADMIN, "admin-1"));
    findUniqueMock.mockResolvedValue(null);
    createMock.mockResolvedValue({
      ...SAFE_USER,
      id: "user-new",
      name: validBody.name,
      email: validBody.email,
    });

    const response = await createUserRoute(postRequest(validBody));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      name: validBody.name,
      email: validBody.email,
      role: UserRole.SELLER,
    });
    expect(body).not.toHaveProperty("passwordHash");
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock.mock.calls[0][0].data.passwordHash).toEqual(
      expect.any(String)
    );
    expect(createMock.mock.calls[0][0].data.role).toBe(UserRole.SELLER);
  });
});

describe("API /api/users/[id]/password — reset password (admin only)", () => {
  beforeEach(() => {
    authMock.mockReset();
    findUniqueMock.mockReset();
    updateMock.mockReset();
  });

  function patchRequest(body: unknown) {
    return new NextRequest("http://localhost/api/users/user-seller-1/password", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  const context = { params: { id: "user-seller-1" } };

  it("returns 401 when there is no session", async () => {
    authMock.mockResolvedValue(null);

    const response = await resetPasswordRoute(
      patchRequest({ password: "senha-segura" }),
      context
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ error: "Unauthorized" });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("returns 403 when SELLER tries to reset another user's password", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.SELLER, "seller-attacker"));

    const response = await resetPasswordRoute(
      patchRequest({ password: "senha-segura" }),
      context
    );
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({ error: "Forbidden" });
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("allows ADMIN to reset a password and never returns the hash", async () => {
    authMock.mockResolvedValue(sessionFor(UserRole.ADMIN, "admin-1"));
    findUniqueMock.mockResolvedValue({ id: "user-seller-1" });
    updateMock.mockResolvedValue(SAFE_USER);

    const response = await resetPasswordRoute(
      patchRequest({ password: "nova-senha-forte" }),
      context
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      id: SAFE_USER.id,
      email: SAFE_USER.email,
      role: UserRole.SELLER,
    });
    expect(body).not.toHaveProperty("passwordHash");
    expect(body).not.toHaveProperty("password");
    expect(updateMock).toHaveBeenCalledTimes(1);

    const updateArg = updateMock.mock.calls[0][0];
    expect(updateArg.data.passwordHash).toEqual(expect.any(String));
    expect(updateArg.data.passwordHash).not.toBe("nova-senha-forte");
    expect(updateArg.select).not.toHaveProperty("passwordHash");
  });
});

describe("userService — password hashing and safe projections", () => {
  beforeEach(() => {
    findManyMock.mockReset();
    findUniqueMock.mockReset();
    updateMock.mockReset();
  });

  it("listUsers queries only safe fields (no passwordHash)", async () => {
    findManyMock.mockResolvedValue([SAFE_USER]);

    const users = await listUsers();

    expect(users).toEqual([SAFE_USER]);
    expect(findManyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          id: true,
          name: true,
          email: true,
          role: true,
        }),
      })
    );

    const select = findManyMock.mock.calls[0][0].select as Record<
      string,
      boolean
    >;
    expect(select.passwordHash).toBeUndefined();
  });

  it("updateUserPassword stores a bcrypt hash, not the plain password", async () => {
    findUniqueMock.mockResolvedValue({ id: "user-seller-1" });
    updateMock.mockImplementation(async ({ data }) => ({
      ...SAFE_USER,
      // simulate DB having hash internally — API select omits it
      _internalHash: data.passwordHash,
    }));

    const plain = "senha-super-secreta";
    const result = await updateUserPassword("user-seller-1", plain);

    expect(updateMock).toHaveBeenCalledTimes(1);
    const storedHash = updateMock.mock.calls[0][0].data.passwordHash as string;

    expect(storedHash).not.toBe(plain);
    expect(storedHash.startsWith("$2")).toBe(true);
    expect(await bcrypt.compare(plain, storedHash)).toBe(true);
    expect(result).not.toHaveProperty("passwordHash");
    expect(result).not.toHaveProperty("password");
  });

  it("rejects short passwords before writing to the database", async () => {
    await expect(updateUserPassword("user-seller-1", "curta")).rejects.toBeInstanceOf(
      InvalidPasswordError
    );
    expect(findUniqueMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});
