import { expect, it } from "vitest";
import { parseMembers, replaceMembers } from "../src/db/members";
import { organisation } from "./helpers";

const list = "\uFEFFNo,Name,City\r\n7,श्री  मोहन गुप्ता ( रवि गुप्ता ),नगर एक\r\n,श्री मति गीता वर्मा,नगर दो\r\n,सुश्री रीना वर्मा,\r\n,श्रीधर वर्मा,नगर एक\r\n,,\r\n";

it("reads names, titles and cities from the list", () => {
  expect(parseMembers(list)).toEqual([
    { name: "मोहन गुप्ता ( रवि गुप्ता )", title: "SHRIMAN", city: "नगर एक" },
    { name: "गीता वर्मा", title: "SHRIMATI", city: "नगर दो" },
    { name: "रीना वर्मा", title: null, city: null },
    { name: "श्रीधर वर्मा", title: null, city: "नगर एक" },
  ]);
  expect(() => parseMembers("No,Name,City\n1,श्री मोहन, गुप्ता,नगर")).toThrow("Line 2");
});

it("gives admins the list, and replaces it only with a full one", async () => {
  const { admin } = await organisation();
  await replaceMembers(parseMembers(list));
  await replaceMembers(parseMembers(list));
  const { body } = await admin.get("/members").expect(200);
  expect(body.map((m: { name: string }) => m.name)).toEqual(["गीता वर्मा", "मोहन गुप्ता ( रवि गुप्ता )", "रीना वर्मा", "श्रीधर वर्मा"]);
  expect(body[0]).toEqual({ id: expect.any(String), name: "गीता वर्मा", title: "SHRIMATI", city: "नगर दो" });
  await expect(replaceMembers([])).rejects.toThrow("empty");
  expect((await admin.get("/members")).body).toHaveLength(4);
});
