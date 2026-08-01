import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "./db";

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: number;
}

/** Shape safe to send to the client. */
export interface PublicUser {
  id: string;
  email: string;
  name: string;
}

export function toPublicUser(u: UserRecord): PublicUser {
  return { id: u.id, email: u.email, name: u.name };
}

export function findUserByEmail(email: string): UserRecord | null {
  const row = getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email.trim()) as UserRecord | undefined;
  return row ?? null;
}

export function findUserById(id: string): UserRecord | null {
  const row = getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | UserRecord
    | undefined;
  return row ?? null;
}

export function createUser(name: string, email: string, passwordHash: string): UserRecord {
  const user: UserRecord = {
    id: `u_${randomUUID()}`,
    email: email.trim(),
    name: name.trim(),
    password_hash: passwordHash,
    created_at: Date.now(),
  };
  getDb()
    .prepare(
      "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)"
    )
    .run(user.id, user.email, user.name, user.password_hash, user.created_at);
  return user;
}
