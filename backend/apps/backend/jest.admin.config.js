module.exports = {
  testEnvironment: "jsdom",
  testMatch: ["**/src/admin/**/__tests__/**/*.admin.spec.tsx"],
  moduleFileExtensions: ["js", "ts", "tsx", "json"],
  modulePathIgnorePatterns: ["dist/", "<rootDir>/.medusa/"],
  setupFilesAfterEnv: ["<rootDir>/src/admin/test-setup.ts"],
  transform: {
    "^.+\\.[jt]sx?$": ["@swc/jest", {
      jsc: { parser: { syntax: "typescript", tsx: true }, transform: { react: { runtime: "automatic" } } },
    }],
  },
}
