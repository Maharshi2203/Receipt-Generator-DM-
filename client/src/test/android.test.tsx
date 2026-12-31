import { Capacitor } from "@capacitor/core";
import { beforeEach, expect, it, vi } from "vitest";
import { canShareFile, downloadFile, shareFile } from "../lib/share";

const writeFile = vi.hoisted(() => vi.fn());
const rmdir = vi.hoisted(() => vi.fn());
const share = vi.hoisted(() => vi.fn());
vi.mock("@capacitor/filesystem", () => ({
  Directory: { Cache: "CACHE", Documents: "DOCUMENTS" },
  Filesystem: { writeFile, rmdir },
}));
vi.mock("@capacitor/share", () => ({ Share: { share } }));

const file = new File(["pdf"], "Receipt-0007.pdf", { type: "application/pdf" });

beforeEach(() => {
  vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
  writeFile.mockReset().mockResolvedValue({ uri: "file:///cache/shared/Receipt-0007.pdf" });
  rmdir.mockReset().mockResolvedValue(undefined);
  share.mockReset().mockResolvedValue({});
});

it("saves a download in the phone's Documents folder", async () => {
  expect(await downloadFile(file)).toBe("Documents");
  expect(writeFile).toHaveBeenCalledWith({ path: "Receipt-0007.pdf", data: btoa("pdf"), directory: "DOCUMENTS" });
});

it("uses another name when Android refuses to replace the file", async () => {
  writeFile.mockRejectedValueOnce(new Error("EACCES"));
  await downloadFile(file);
  expect(writeFile.mock.calls[1]![0].path).toMatch(/^Receipt-0007-\d+\.pdf$/);
});

it("falls back to a plain name when the phone refuses a Hindi one", async () => {
  writeFile.mockRejectedValueOnce(new Error("EINVAL")).mockRejectedValueOnce(new Error("EINVAL"));
  expect(await downloadFile(new File(["pdf"], "receipts-सागवाड़ा.pdf"))).toBe("Documents");
  expect(writeFile.mock.calls[2]![0].path).toMatch(/^receipts-\d+\.pdf$/);
});

it("shares the file through the phone, after removing the last one", async () => {
  expect(canShareFile(file)).toBe(true);
  expect(await shareFile(file)).toBe("shared");
  expect(rmdir).toHaveBeenCalledWith({ path: "shared", directory: "CACHE", recursive: true });
  expect(share).toHaveBeenCalledWith({ files: ["file:///cache/shared/Receipt-0007.pdf"] });
});

it("tells a closed share menu from a failure", async () => {
  share.mockRejectedValueOnce(new Error("Share canceled"));
  expect(await shareFile(file)).toBe("closed");
  share.mockRejectedValueOnce(new Error("No space left"));
  expect(await shareFile(file)).toBe("failed");
});
