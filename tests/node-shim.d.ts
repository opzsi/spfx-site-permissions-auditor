// Minimal typings for the Node built-ins used by the tests, so the tests compile
// without @types/node. Delete this file if you prefer the full @types/node.
declare module 'node:test' {
  function test(name: string, fn: () => void | Promise<void>): void;
  export { test };
}
declare module 'node:assert/strict' {
  const assert: {
    (value: unknown, message?: string): void;
    ok(value: unknown, message?: string): void;
    equal(actual: unknown, expected: unknown, message?: string): void;
    deepEqual(actual: unknown, expected: unknown, message?: string): void;
    match(value: string, re: RegExp, message?: string): void;
  };
  export = assert;
}
