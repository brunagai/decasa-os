import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { db } from "@/lib/db";

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserNotFoundError extends Error {
  constructor(userId: string) {
    super(`User not found: ${userId}`);
    this.name = "UserNotFoundError";
  }
}

export class InvalidPasswordError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPasswordError";
  }
}

export class EmailAlreadyExistsError extends Error {
  constructor(email: string) {
    super(`E-mail já cadastrado: ${email}`);
    this.name = "EmailAlreadyExistsError";
  }
}

export class InvalidUserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidUserInputError";
  }
}

export async function listUsers() {
  return db.user.findMany({
    select: safeUserSelect,
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}

export async function createUser(input: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}) {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const password = input.password.trim();

  if (!name) {
    throw new InvalidUserInputError("Nome obrigatório");
  }
  if (!email) {
    throw new InvalidUserInputError("E-mail obrigatório");
  }
  if (password.length < 8) {
    throw new InvalidPasswordError(
      "password must have at least 8 characters"
    );
  }
  if (input.role !== UserRole.ADMIN && input.role !== UserRole.SELLER) {
    throw new InvalidUserInputError("Papel inválido");
  }

  const existing = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existing) {
    throw new EmailAlreadyExistsError(email);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  return db.user.create({
    data: {
      name,
      email,
      passwordHash,
      role: input.role,
    },
    select: safeUserSelect,
  });
}

export async function updateUserPassword(userId: string, password: string) {
  const id = userId.trim();
  if (!id) {
    throw new UserNotFoundError(userId);
  }

  const trimmed = password.trim();
  if (trimmed.length < 8) {
    throw new InvalidPasswordError(
      "password must have at least 8 characters"
    );
  }

  const existing = await db.user.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw new UserNotFoundError(id);
  }

  const passwordHash = await bcrypt.hash(trimmed, 12);

  return db.user.update({
    where: { id },
    data: { passwordHash },
    select: safeUserSelect,
  });
}

export function isAdminRole(role: string | undefined | null): boolean {
  return role === UserRole.ADMIN;
}
