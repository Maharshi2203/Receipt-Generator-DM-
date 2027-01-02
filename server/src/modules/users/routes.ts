import { Router } from "express";
import type { ClientSession, QueryFilter } from "mongoose";
import { createUserSchema, listUsersSchema, type Page, type UserDto, type UserWithLink } from "@receipt/shared";
import { database, type User } from "../../db/models";
import { conflict, duplicateField, notFound, unauthorised } from "../../lib/errors";
import { escapeRegex, idParam, parse } from "../../lib/http";
import { authenticate, currentUser, requireAdmin } from "../../middleware/authenticate";
import { createActivationLink, resetAccess } from "./activation";

export const toUserDto = (user: User): UserDto => ({
  id: String(user._id),
  name: user.name,
  username: user.username,
  phone: user.phone,
  role: user.role,
  status: user.status,
  createdAt: user.createdAt.toISOString(),
  // Accounts from before these were asked for do not have them.
  title: user.title ?? null,
  relation: user.relation ?? null,
  relativeName: user.relativeName ?? null,
  city: user.city ?? null,
});

/**
 * Admins cannot remove their own access, so the acting admin always remains.
 * Writing to that admin's record makes two admins removing each other conflict,
 * and the second transaction then finds its own admin is no longer active.
 */
async function holdActingAdmin(adminId: string, session: ClientSession): Promise<void> {
  const result = await database().User.updateOne(
    { _id: adminId, status: "ACTIVE", role: "ADMIN" },
    { $set: { updatedAt: new Date() } },
    { session },
  );
  if (result.matchedCount !== 1) throw unauthorised();
}

export const userRoutes = Router();
userRoutes.use(authenticate, requireAdmin);

userRoutes.get("/", async (req, res) => {
  const db = database();
  const { search, status, role, page, pageSize } = parse(listUsersSchema, req.query);
  const filter: QueryFilter<User> = { ...(status && { status }), ...(role && { role }) };
  if (search) {
    const text = { $regex: escapeRegex(search), $options: "i" };
    filter.$or = [{ name: text }, { username: text }];
    const digits = search.replace(/[\s()+-]/g, "");
    if (/^\d+$/.test(digits)) filter.$or.push({ phone: { $regex: digits } });
  }
  const [users, total] = await Promise.all([
    db.User.find(filter)
      .collation({ locale: "en", strength: 2 })
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean(),
    db.User.countDocuments(filter),
  ]);
  const body: Page<UserDto> = { items: users.map(toUserDto), total, page, pageSize };
  res.json(body);
});

userRoutes.post("/", async (req, res) => {
  const db = database();
  const admin = currentUser(req);
  const input = parse(createUserSchema, req.body);
  try {
    const body: UserWithLink = await db.transaction(async (session) => {
      const [user] = await db.User.create([{ ...input, status: "PENDING" }], { session });
      if (!user) throw new Error("User was not created");
      const activation = await createActivationLink(user._id, admin.id, session);
      return { user: toUserDto(user), activation };
    });
    res.status(201).json(body);
  } catch (error) {
    const field = duplicateField(error);
    if (field === "username") throw conflict("Username taken.", { username: "Already taken. Choose another." });
    if (field !== "phone") throw error;
    throw conflict("Someone already uses this phone number.", { phone: "Already in use" });
  }
});

userRoutes.get("/:id", async (req, res) => {
  const user = await database().User.findById(idParam(req.params.id)).lean();
  if (!user) throw notFound();
  res.json(toUserDto(user));
});

userRoutes.post("/:id/activation-link", async (req, res) => {
  const db = database();
  const admin = currentUser(req);
  const id = idParam(req.params.id);
  if (id === admin.id) throw conflict("Ask another admin to reset your own access.");
  if (!(await db.User.exists({ _id: id }))) throw notFound();
  const result = await db.transaction(async (session) => {
    await holdActingAdmin(admin.id, session);
    return resetAccess(id, admin.id, session);
  });
  if (!result) throw conflict("Reactivate this person before sending a new link.");
  const body: UserWithLink = { user: toUserDto(result.user), activation: result.activation };
  res.json(body);
});

userRoutes.post("/:id/deactivate", async (req, res) => {
  const db = database();
  const admin = currentUser(req);
  const id = idParam(req.params.id);
  if (id === admin.id) throw conflict("You cannot deactivate your own account.");
  const user = await db.transaction(async (session) => {
    await holdActingAdmin(admin.id, session);
    // An unopened link must not bring a deactivated account back.
    await db.ActivationToken.updateMany({ userId: id, usedAt: null }, { usedAt: new Date() }, { session });
    return db.User.findByIdAndUpdate(
      id,
      { $set: { status: "INACTIVE" }, $inc: { tokenVersion: 1 } },
      { returnDocument: "after", session },
    ).lean();
  });
  if (!user) throw notFound();
  res.json(toUserDto(user));
});

userRoutes.post("/:id/reactivate", async (req, res) => {
  const db = database();
  const id = idParam(req.params.id);
  const existing = await db.User.findById(id).select("+passwordHash").lean();
  if (!existing) throw notFound();
  const user = await db.User.findOneAndUpdate(
    { _id: id, status: "INACTIVE" },
    { $set: { status: existing.passwordHash ? "ACTIVE" : "PENDING" } },
    { returnDocument: "after" },
  ).lean();
  if (!user) throw conflict("This account is not deactivated.");
  res.json(toUserDto(user));
});
