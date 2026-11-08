import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/support/global-setup.ts"],
    // A ordem importa: setup-env define o ambiente antes de setup-hooks carregar o Prisma.
    setupFiles: ["tests/support/setup-env.ts", "tests/support/setup-hooks.ts"],
    // Os testes de integração compartilham um único banco: um arquivo por vez.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/server.ts", "src/scripts/**"],
      reporter: ["text-summary", "text", "lcov"],
      thresholds: {
        "src/lib/**/*.ts": { statements: 80, branches: 80, functions: 80, lines: 80 },
        "src/services/analise-social.service.ts": { statements: 80, branches: 80, functions: 80, lines: 80 },
      },
    },
  },
})
