/*
 * Only what the tests use. Adding Node's own types would let app code use Node features that
 * phones do not have, without a type error.
 */
declare module 'node:sqlite' {
  export type SQLInputValue = null | number | bigint | string | Uint8Array;
  type Row = Record<string, unknown>;
  type Statement = {
    run(...params: SQLInputValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    all(...params: SQLInputValue[]): Row[];
    get(...params: SQLInputValue[]): Row | undefined;
    columns(): unknown[];
    setReturnArrays(on: boolean): void;
  };
  export class DatabaseSync {
    constructor(path: string);
    exec(sql: string): void;
    prepare(sql: string): Statement;
    close(): void;
    readonly isTransaction: boolean;
  }
}
declare module 'node:fs' {
  export function mkdtempSync(prefix: string): string;
  export function readdirSync(path: string): string[];
  export function rmSync(path: string, options?: { force?: boolean; recursive?: boolean }): void;
  export function renameSync(from: string, to: string): void;
  export function existsSync(path: string): boolean;
  export function readFileSync(path: string): Uint8Array;
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function writeFileSync(path: string, data: string | Uint8Array): void;
}
declare module 'node:os' {
  export function tmpdir(): string;
}
declare module 'node:crypto' {
  type Hash = { update(data: Uint8Array): Hash; digest(): Uint8Array };
  type Cipher = {
    setAAD(data: Uint8Array): void;
    update(data: Uint8Array): Uint8Array;
    final(): Uint8Array;
    getAuthTag(): Uint8Array;
    setAuthTag(tag: Uint8Array): void;
  };
  export function createHash(name: string): Hash;
  export function randomBytes(size: number): Uint8Array;
  export function pbkdf2Sync(
    secret: Uint8Array,
    salt: Uint8Array,
    iterations: number,
    size: number,
    hash: string,
  ): Uint8Array;
  export function createCipheriv(name: string, key: Uint8Array, iv: Uint8Array): Cipher;
  export function createDecipheriv(name: string, key: Uint8Array, iv: Uint8Array): Cipher;
}
declare const process: { env: Record<string, string | undefined> };
