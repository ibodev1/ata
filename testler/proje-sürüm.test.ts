import { expect, test } from "bun:test";
import { semVerAyrıştır } from "../kaynak-kodu/proje/sürüm.ts";

test.each([
  { ham: "0.3.0", major: 0, minor: 3, patch: 0, önSürüm: [], yapı: [] },
  { ham: "1.2.3", major: 1, minor: 2, patch: 3, önSürüm: [], yapı: [] },
  { ham: "0.3.0-beta.1", major: 0, minor: 3, patch: 0, önSürüm: ["beta", "1"], yapı: [] },
  { ham: "1.2.3-alpha", major: 1, minor: 2, patch: 3, önSürüm: ["alpha"], yapı: [] },
  { ham: "1.2.3+build.1", major: 1, minor: 2, patch: 3, önSürüm: [], yapı: ["build", "1"] },
  {
    ham: "1.2.3-beta.1+build.7",
    major: 1,
    minor: 2,
    patch: 3,
    önSürüm: ["beta", "1"],
    yapı: ["build", "7"],
  },
])("geçerli SemVer ayrıştırılır: %j", ({ ham, major, minor, patch, önSürüm, yapı }) => {
  expect(semVerAyrıştır(ham)).toEqual({ major, minor, patch, önSürüm, yapı, ham });
});

test.each([
  "1",
  "1.2",
  "1.2.3.4",
  "01.2.3",
  "1.02.3",
  "1.2.03",
  "1.2.3-",
  "1.2.3+",
  "1.2.3-alpha..1",
  "1.2.3-01",
])("geçersiz SemVer reddedilir: %j", (ham) => {
  expect(semVerAyrıştır(ham)).toBeNull();
});
