import { expect, test } from "bun:test";
import { derlemeHedefi } from "../betikler/derle.ts";

test("yerel platform doğru hedefi döner", () => {
  expect(derlemeHedefi([], "win32", "x64")).toMatchObject({
    ad: "windows-x64",
    hedef: "bun-windows-x64",
    dosya: "ata.exe",
    asset: "ata-windows-x64.exe",
  });
  expect(derlemeHedefi([], "linux", "x64")).toMatchObject({ ad: "linux-x64", dosya: "ata" });
  expect(derlemeHedefi([], "darwin", "x64")).toMatchObject({ ad: "darwin-x64" });
  expect(derlemeHedefi([], "darwin", "arm64")).toMatchObject({ ad: "darwin-arm64" });
});

test("--target yerel platformla eşleşince yalnızca doğrulama yapar", () => {
  expect(derlemeHedefi(["--target", "windows-x64"], "win32", "x64")).toMatchObject({
    ad: "windows-x64",
  });
  expect(derlemeHedefi(["--", "--target", "linux-x64"], "linux", "x64")).toMatchObject({
    ad: "linux-x64",
  });
});

test("--target yerel platformla eşleşmeyince AOT çapraz derleme denemez; reddeder", () => {
  expect(() => derlemeHedefi(["--target", "linux-x64"], "win32", "x64")).toThrow(/eşleşmiyor/);
  expect(() => derlemeHedefi(["--target", "darwin-arm64"], "darwin", "x64")).toThrow(/eşleşmiyor/);
});

test.each([
  { args: ["--target", "../../dışarı"] },
  { args: ["--target"] },
  { args: ["--all"] },
  { args: ["--target", "linux-x64", "fazla"] },
])("geçersiz build argümanını reddeder: %j", ({ args }) => {
  expect(() => derlemeHedefi(args, "win32", "x64")).toThrow();
});

test("desteklenmeyen yerel platformu reddeder", () => {
  expect(() => derlemeHedefi([], "freebsd", "x64")).toThrow(/çapraz derleme yapamaz/);
});
