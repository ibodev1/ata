import { expect, test } from "bun:test";
import { dirname, resolve } from "node:path";

interface Workflow {
  on: Record<string, unknown> | string[];
  permissions: { contents: string };
  jobs: Record<
    string,
    {
      "runs-on": string;
      needs?: string | string[];
      "timeout-minutes"?: number;
      "continue-on-error"?: boolean;
      outputs?: Record<string, string>;
      strategy?: {
        "fail-fast": boolean;
        matrix: { include: { runner: string; asset: string }[] };
      };
      if?: string;
      permissions?: { contents: string };
      steps: { uses?: string; run?: string; shell?: string; with?: Record<string, unknown> }[];
    }
  >;
}

const kök = resolve(import.meta.dir, "..");
const bash =
  process.platform === "win32"
    ? resolve(dirname(dirname(Bun.which("git")!)), "bin/bash.exe")
    : "bash";
const release = Bun.YAML.parse(
  await Bun.file(resolve(kök, ".github/workflows/yayın.yml")).text(),
) as Workflow;

test.each([
  { önSürüm: "true", sürüm: "0.1.0-rc.3", beklenen: true },
  { önSürüm: "false", sürüm: "0.1.0", beklenen: false },
])("yayın workflow komutu RC/final ayrımını korur: %j", ({ önSürüm, sürüm, beklenen }) => {
  const komut = release.jobs.publish!.steps.at(-1)!.run!;
  // Dış gh sınırı taklit edilir; YAML'daki gerçek shell komutu çalışır. Yayın yapılmaz.
  const sonuç = Bun.spawnSync([bash, "-c", `gh() { printf '%s\\n' "$@"; };\n${komut}`], {
    cwd: kök,
    env: { ...process.env, PRERELEASE: önSürüm, VERSION: sürüm, RELEASE_TAG: `v${sürüm}` },
  });
  expect(sonuç.exitCode, sonuç.stderr.toString()).toBe(0);
  const args = sonuç.stdout.toString().trim().split(/\r?\n/);
  expect(args.slice(0, 3)).toEqual(["release", "create", `v${sürüm}`]);
  expect(args).toContain("--verify-tag");
  expect(args.includes("--prerelease")).toBe(beklenen);
  expect(args.includes("--latest=false")).toBe(beklenen);
  expect(args.includes("--latest")).toBe(!beklenen);
  expect(args[args.indexOf("--title") + 1]).toBe(`Ata Dil ${sürüm}`);
  expect(args[args.indexOf("--notes-file") + 1]).toBe(`belgeler/sürümler/${sürüm}.md`);
});

test("CI/release YAML kalite ve en düşük izin sözleşmesini korur", async () => {
  const ci = Bun.YAML.parse(
    await Bun.file(resolve(kök, ".github/workflows/kalite-kapısı.yml")).text(),
  ) as Workflow;
  expect(ci.on).toEqual(["push", "pull_request"]);
  expect(ci.jobs.check!["runs-on"]).toBe("ubuntu-24.04");
  expect(ci.jobs["windows-installer"]!["runs-on"]).toBe("windows-latest");
  expect(ci.permissions.contents).toBe("read");
  expect(release.on).toEqual({ workflow_dispatch: null, push: { tags: ["v*"] } });
  expect(release.permissions.contents).toBe("read");
  expect(release.jobs.publish!.permissions!.contents).toBe("write");
  expect(release.jobs.publish!.if).toBe(
    "github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')",
  );

  // AOT çapraz derleme yapamadığından, dört hedef dört ayrı native runner'da derlenir.
  const derlemeIşleri = [
    ["derle-windows-x64", "windows-latest"],
    ["derle-linux-x64", "ubuntu-24.04"],
    ["derle-darwin-x64", "macos-15-intel"],
    ["derle-darwin-arm64", "macos-15"],
  ] as const;
  for (const [ad, runner] of derlemeIşleri) {
    const job = release.jobs[ad]!;
    expect(job).toBeDefined();
    expect(job["runs-on"]).toBe(runner);
    expect(job.needs).toBe("check");
    const adımlar = job.steps.map((step) => step.run).filter(Boolean);
    expect(adımlar).toContain("bun ci");
    expect(adımlar).toContain("bun run release:build");
    expect(adımlar).toContain("bun run betikler/ikili-denetim.ts --release");
    const yükleme = job.steps.find((step) => step.uses?.startsWith("actions/upload-artifact@"))!;
    expect(yükleme.with).toEqual({
      name: `ata-${ad.replace("derle-", "")}-aot`,
      path: "dağıtım/yayın/*",
      "if-no-files-found": "error",
    });
  }

  const build = release.jobs.build!;
  expect(build["runs-on"]).toBe("ubuntu-24.04");
  expect(build.needs).toEqual([
    "check",
    "derle-windows-x64",
    "derle-linux-x64",
    "derle-darwin-x64",
    "derle-darwin-arm64",
  ]);
  const buildAdımları = build.steps.map((step) => step.run).filter(Boolean);
  expect(buildAdımları).toContain("bun ci");
  expect(buildAdımları).toContain("bun run release:paketle");
  expect(buildAdımları).toContain("bun run test:installer");
  const indirmeler = build.steps.filter((step) =>
    step.uses?.startsWith("actions/download-artifact@"),
  );
  expect(indirmeler).toHaveLength(4);
  expect(indirmeler.map((step) => step.with?.name)).toEqual([
    "ata-windows-x64-aot",
    "ata-linux-x64-aot",
    "ata-darwin-x64-aot",
    "ata-darwin-arm64-aot",
  ]);
  for (const indirme of indirmeler) expect(indirme.with?.path).toBe("dağıtım/yayın");
  const buildYükleme = build.steps.at(-1)!;
  expect(buildYükleme.uses).toMatch(/^actions\/upload-artifact@/);
  expect(buildYükleme.with).toEqual({
    name: "ata-${{ needs.check.outputs.version }}-release-candidate",
    path: "dağıtım/yayın/*",
    "if-no-files-found": "error",
  });

  const unix = release.jobs["verify-unix"]!;
  expect(unix).toBeDefined();
  expect(unix.strategy).toEqual({
    "fail-fast": false,
    matrix: {
      include: [
        { runner: "ubuntu-24.04", asset: "ata-linux-x64" },
        { runner: "macos-15-intel", asset: "ata-darwin-x64" },
        { runner: "macos-15", asset: "ata-darwin-arm64" },
      ],
    },
  });
  const platformlar = [
    [
      "verify-unix",
      "${{ matrix.runner }}",
      "bash",
      'sh betikler/yayın-platform-denetim.sh "$ASSET" "$VERSION"',
    ],
    ["verify-windows-x64", "windows-latest", "pwsh", "yayın-platform-denetim.ps1"],
  ] as const;
  expect(Object.keys(release.jobs)).toEqual([
    "check",
    "derle-windows-x64",
    "derle-linux-x64",
    "derle-darwin-x64",
    "derle-darwin-arm64",
    "build",
    "verify-unix",
    "verify-windows-x64",
    "publish",
  ]);
  expect(release.jobs.publish!.needs).toEqual(["build", "verify-unix", "verify-windows-x64"]);
  for (const [ad, runner, shell, komut] of platformlar) {
    const job = release.jobs[ad]!;
    expect(job).toBeDefined();
    expect(job["runs-on"]).toBe(runner);
    expect(job.needs).toBe("build");
    expect(job.if).toBeUndefined();
    expect(job["continue-on-error"]).toBeUndefined();
    expect(job["timeout-minutes"]).toBe(15);
    expect(job.permissions?.contents ?? release.permissions.contents).toBe("read");
    const indirme = job.steps.find((step) => step.uses?.startsWith("actions/download-artifact@"))!;
    expect(indirme.with).toEqual({
      name: "ata-${{ needs.build.outputs.version }}-release-candidate",
      path: "dağıtım/yayın",
    });
    expect(job.steps.some((step) => step.uses?.startsWith("oven-sh/setup-bun@"))).toBe(false);
    const smoke = job.steps.at(-1)! as { run: string; shell: string };
    expect(smoke.shell).toBe(shell);
    expect(smoke.run).toContain(komut);
    expect(smoke.run).not.toMatch(/\bbun\b|release:prepare|\bbuild\b/);
  }
  for (const workflow of [ci, release]) {
    for (const job of Object.values(workflow.jobs)) {
      for (const step of job.steps) {
        if (step.uses)
          expect(step.uses).toMatch(
            /^(actions\/(?:checkout|upload-artifact|download-artifact)|oven-sh\/setup-bun)@[a-f0-9]{40}$/,
          );
        if (step.uses?.startsWith("oven-sh/setup-bun@"))
          expect(step.with?.["bun-version"]).toBe("1.5.0");
      }
    }
  }
  const kaliteAdımları = release.jobs.check!.steps.map((step) => step.run).filter(Boolean);
  expect(kaliteAdımları).toContain("bun ci");
  expect(kaliteAdımları).toContain("bun run check");
});
