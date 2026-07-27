/**
 * Cria o primeiro usuário (admin) do sistema.
 * Uso: npm run criar-usuario -- "Seu Nome" "seu@email.com" "senha-forte"
 */
import bcrypt from "bcryptjs";
import { UserRole } from "@prisma/client";
import { db } from "../src/lib/db";

async function main() {
  const [name, emailRaw, password] = process.argv.slice(2);

  if (!name || !emailRaw || !password) {
    console.error(
      'Uso: npm run criar-usuario -- "Nome" "email@exemplo.com" "senha"'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("A senha precisa ter pelo menos 8 caracteres.");
    process.exit(1);
  }

  const email = emailRaw.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await db.user.upsert({
    where: { email },
    update: {
      name: name.trim(),
      passwordHash,
      role: UserRole.ADMIN,
    },
    create: {
      name: name.trim(),
      email,
      passwordHash,
      role: UserRole.ADMIN,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  console.log(
    `Usuário criado/atualizado: ${user.name} <${user.email}> (${user.role})`
  );
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
