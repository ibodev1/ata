import { expect, test } from "bun:test";
import {
  EN_DÜŞÜK_MAJÖR,
  EN_DÜŞÜK_MİNÖR,
  gitSürümünüAyrıştır,
  gitYetenekleriniDoğrula,
  _önbelleğiSıfırla,
} from "../kaynak-kodu/proje/git-sürüm.ts";
import { gitMevcut } from "./git-yardımcı.ts";

test("Git mevcut olmalı (CI ortamı); bu dosyadaki diğer testler bu bayrağa göre atlanır", () => {
  expect(gitMevcut).toBe(true);
});

test.each([
  { ham: "git version 2.56.1", majör: 2, minör: 56, yama: 1 },
  { ham: "git version 2.56.1.windows.2", majör: 2, minör: 56, yama: 1 },
  { ham: "git version 2.39.3 (Apple Git-146)", majör: 2, minör: 39, yama: 3 },
  { ham: "git version 2.34", majör: 2, minör: 34, yama: 0 },
])(
  "Git sürüm metni platform ekiyle birlikte doğru ayrıştırılır: %j",
  ({ ham, majör, minör, yama }) => {
    expect(gitSürümünüAyrıştır(ham)).toEqual({ majör, minör, yama });
  },
);

test("tanınmayan sürüm metni null döner", () => {
  expect(gitSürümünüAyrıştır("tamamen geçersiz")).toBeNull();
});

test.skipIf(!gitMevcut)(
  "gerçek sistem Git'i minimum sürümü karşılar ve önbelleğe alınır",
  async () => {
    _önbelleğiSıfırla();
    const yetenekler = await gitYetenekleriniDoğrula();
    expect(yetenekler.majör).toBeGreaterThanOrEqual(EN_DÜŞÜK_MAJÖR);
    if (yetenekler.majör === EN_DÜŞÜK_MAJÖR)
      expect(yetenekler.minör).toBeGreaterThanOrEqual(EN_DÜŞÜK_MİNÖR);
    expect(yetenekler.çalıştırılabilirYol.length).toBeGreaterThan(0);
    // İkinci çağrı önbellekten dönmeli (aynı nesne referansı).
    const ikinci = await gitYetenekleriniDoğrula();
    expect(ikinci).toBe(yetenekler);
  },
);
