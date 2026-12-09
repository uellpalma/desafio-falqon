import type {
  AcceptInvitationInput,
  Invitation,
  InvitationCreated,
  InvitationInput,
  InvitationPreview,
} from "@reseerve/shared";
import { and, desc, eq, isNull } from "drizzle-orm";
import { invitations, users } from "../db/schema";
import { DomainError } from "../lib/errors";
import { hashPassword } from "../lib/password";
import { createSession } from "../lib/session";
import { generateToken, hashToken } from "../lib/tokens";
import type { AuthUser, DbExecutor, ServiceDeps } from "../types";

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type InvitationRow = typeof invitations.$inferSelect;

const isOpen = and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt));

function toInvitation(row: InvitationRow, now: Date): Invitation {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    status: row.expiresAt.getTime() > now.getTime() ? "pending" : "expired",
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

const inviteInvalid = () =>
  new DomainError("INVITE_INVALID", 410, "Este convite expirou ou não é mais válido.");

async function assertEmailFree(db: DbExecutor, email: string) {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing) {
    throw new DomainError("EMAIL_ALREADY_REGISTERED", 409, "Já existe uma conta com este e-mail.");
  }
}

/** Revoga o convite aberto do e-mail (se houver) e cria um novo: no máximo um aberto por e-mail. */
async function issueInvitation(
  db: DbExecutor,
  now: Date,
  data: { email: string; name: string; role: InvitationRow["role"]; invitedBy: string },
): Promise<InvitationCreated> {
  await db
    .update(invitations)
    .set({ revokedAt: now })
    .where(and(eq(invitations.email, data.email), isOpen));

  const token = generateToken();
  const [row] = await db
    .insert(invitations)
    .values({
      ...data,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + INVITE_TTL_MS),
    })
    .returning();
  if (!row) throw new Error("Falha ao criar convite");

  return { ...toInvitation(row, now), token };
}

export async function createInvitation(
  { db, clock }: ServiceDeps,
  input: InvitationInput,
  invitedBy: AuthUser,
): Promise<InvitationCreated> {
  await assertEmailFree(db, input.email);
  return db.transaction((tx) =>
    issueInvitation(tx, clock(), { ...input, invitedBy: invitedBy.id }),
  );
}

export async function listOpenInvitations({ db, clock }: ServiceDeps): Promise<Invitation[]> {
  const now = clock();
  const rows = await db
    .select()
    .from(invitations)
    .where(isOpen)
    .orderBy(desc(invitations.createdAt));
  return rows.map((row) => toInvitation(row, now));
}

async function getOpenInvitation(db: DbExecutor, id: string): Promise<InvitationRow> {
  const [row] = await db
    .select()
    .from(invitations)
    .where(and(eq(invitations.id, id), isOpen));
  if (!row) throw new DomainError("NOT_FOUND", 404, "Convite não encontrado.");
  return row;
}

/** EC-10: reenviar gera novo token e invalida o anterior. */
export async function resendInvitation(
  { db, clock }: ServiceDeps,
  id: string,
  invitedBy: AuthUser,
): Promise<InvitationCreated> {
  return db.transaction(async (tx) => {
    const current = await getOpenInvitation(tx, id);
    await assertEmailFree(tx, current.email);
    return issueInvitation(tx, clock(), {
      email: current.email,
      name: current.name,
      role: current.role,
      invitedBy: invitedBy.id,
    });
  });
}

export async function revokeInvitation({ db, clock }: ServiceDeps, id: string): Promise<void> {
  await getOpenInvitation(db, id);
  await db
    .update(invitations)
    .set({ revokedAt: clock() })
    .where(and(eq(invitations.id, id), isOpen));
}

function assertUsable(row: InvitationRow | undefined, now: Date): asserts row is InvitationRow {
  if (!row || row.acceptedAt || row.revokedAt || row.expiresAt.getTime() <= now.getTime()) {
    throw inviteInvalid();
  }
}

export async function previewInvitation(
  { db, clock }: ServiceDeps,
  token: string,
): Promise<InvitationPreview> {
  const [row] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, hashToken(token)));
  assertUsable(row, clock());
  return { email: row.email, name: row.name };
}

/** Cria a conta e já abre a sessão. `FOR UPDATE` garante uso único mesmo com aceites simultâneos. */
export async function acceptInvitation(
  { db, clock }: ServiceDeps,
  token: string,
  input: AcceptInvitationInput,
): Promise<{ user: AuthUser; session: { token: string; expiresAt: Date } }> {
  const passwordHash = await hashPassword(input.password);
  const now = clock();

  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, hashToken(token)))
      .for("update");
    assertUsable(row, now);
    await assertEmailFree(tx, row.email);

    const [created] = await tx
      .insert(users)
      .values({ name: row.name, email: row.email, role: row.role, passwordHash })
      .returning({ id: users.id, name: users.name, email: users.email, role: users.role });
    if (!created) throw new Error("Falha ao criar usuário");

    await tx.update(invitations).set({ acceptedAt: now }).where(eq(invitations.id, row.id));
    const session = await createSession(tx, now, created.id);

    return { user: created, session };
  });
}
