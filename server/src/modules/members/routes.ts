import { Router } from "express";
import type { MemberDto } from "@receipt/shared";
import { database } from "../../db/models";
import { authenticate, requireAdmin } from "../../middleware/authenticate";

export const memberRoutes = Router();
memberRoutes.use(authenticate, requireAdmin);

memberRoutes.get("/", async (_req, res) => {
  const members = await database().Member.find().lean();
  const order = new Intl.Collator("hi");
  res.json(
    members
      .map(({ _id, name, title, city }): MemberDto => ({ id: String(_id), name, title, city }))
      .sort((a, b) => order.compare(a.name, b.name)),
  );
});
