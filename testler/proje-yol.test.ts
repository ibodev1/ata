import { expect, test } from "bun:test";
import { girişYoluHatası, kaynakYoluHatası } from "../kaynak-kodu/proje/yol.ts";

test.each(["kaynak", "kaynak/modüller", "uygulama/kaynak"])(
  "geçerli 'kaynak' yolu kabul edilir: %j",
  (yol) => {
    expect(kaynakYoluHatası(yol)).toBeNull();
  },
);

test.each(["ana.ata", "uygulama/ana.ata"])("geçerli 'giriş' yolu kabul edilir: %j", (yol) => {
  expect(girişYoluHatası(yol)).toBeNull();
});

test.each([
  "",
  "/kaynak",
  "C:/kaynak",
  "C:\\kaynak",
  "\\\\server\\paylasim",
  "https://ornek.invalid/kaynak",
  "..",
  "../kaynak",
  "kaynak/..",
  "kaynak//alt",
])("geçersiz 'kaynak' yolu reddedilir: %j", (yol) => {
  expect(kaynakYoluHatası(yol)).not.toBeNull();
});

test.each([
  "",
  "/ana.ata",
  "C:/ana.ata",
  "C:\\ana.ata",
  "\\\\server\\ana.ata",
  "https://ornek.invalid/ana.ata",
  "..",
  "../ana.ata",
  "ana", // uzantısız: '.ata' zorunlu
  "ana.txt",
])("geçersiz 'giriş' yolu reddedilir: %j", (yol) => {
  expect(girişYoluHatası(yol)).not.toBeNull();
});

test("kontrol karakteri içeren yol reddedilir", () => {
  expect(kaynakYoluHatası("kaynak\u0001/alt")).not.toBeNull();
  expect(girişYoluHatası("ana\u0001.ata")).not.toBeNull();
});
