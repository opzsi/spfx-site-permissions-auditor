// Minimal typings for the Node built-ins used by the tests, so the tests compile
// without @types/node (the build sandbox has no registry access). Replace with @types/node if preferred.
declare module 'node:test' {
  function test(name: string, fn: () => void | Promise<void>): void;
  export { test };
}
declare module 'node:assert/strict' {
  const assert: {
    (value: unknown, message?: string): void;
    ok(value: unknown, message?: string): void;
    equal(actual: unknown, expected: unknown, message?: string): void;
    notEqual(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    match(value: string, re: RegExp, message?: string): void;
    doesNotMatch(value: string, re: RegExp, message?: string): void;
    throws(fn: () => unknown, expected?: unknown, message?: string): void;
    rejects(p: Promise<unknown> | (() => Promise<unknown>), expected?: unknown, message?: string): Promise<void>;
  };
  export = assert;
}
