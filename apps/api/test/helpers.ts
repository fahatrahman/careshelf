import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/exception.filter';
import { requestIdMiddleware } from '../src/common/request-id.middleware';
import { PrismaService } from '../src/database/prisma.service';

export type Res<T = any> = { status: number; body: T; location: string | null };

/** A browser-like client: keeps cookies between calls (the session cookie and the short Google sign-in cookies). */
export class Client {
  readonly jar = new Map<string, string>();
  constructor(private readonly base: string) {}

  /** The Cookie header this client sends. Setting it replaces every cookie. */
  get cookie() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ');
  }
  set cookie(header: string) {
    this.jar.clear();
    for (const part of header.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k) this.jar.set(k, v.join('='));
    }
  }

  async call<T = any>(method: string, path: string, json?: unknown): Promise<Res<T>> {
    const res = await fetch(this.base + path, {
      method,
      headers: { ...(json !== undefined && { 'Content-Type': 'application/json' }), ...(this.cookie && { Cookie: this.cookie }) },
      body: json !== undefined ? JSON.stringify(json) : undefined,
      redirect: 'manual',
    });
    for (const set of res.headers.getSetCookie()) {
      const [pair, ...attrs] = set.split(';');
      const [k, ...v] = pair.split('=');
      const value = v.join('=');
      const expired = attrs.some((a) => /expires=thu, 01 jan 1970/i.test(a.trim()) || /^max-age=0$/i.test(a.trim()));
      if (!value || expired) this.jar.delete(k);
      else this.jar.set(k, value);
    }
    const text = await res.text();
    let body: any = text;
    try { body = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, body, location: res.headers.get('location') };
  }
  get = <T = any>(path: string) => this.call<T>('GET', path);
  post = <T = any>(path: string, json: unknown = {}) => this.call<T>('POST', path, json);
  patch = <T = any>(path: string, json: unknown = {}) => this.call<T>('PATCH', path, json);
  del = <T = any>(path: string) => this.call<T>('DELETE', path);
}

export type Member = Client & { id: string; name: string; email: string; password: string };

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  base: string;
  client(): Client;
  /** Signs up a new member and, unless told otherwise, verifies their email with the code. */
  member(opts?: { verified?: boolean; name?: string }): Promise<Member>;
  /** Creates a listing owned by `owner`. */
  listing(owner: Member, type: 'FREE' | 'PAID' | 'BORROW', extra?: Record<string, unknown>): Promise<string>;
  close(): Promise<void>;
}

const unique = () => randomBytes(4).toString('hex');

/** Starts the real API (same setup as `main.ts`) on a random port. */
export async function startApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.use(requestIdMiddleware);
  app.use(cookieParser());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(0);
  const { port } = app.getHttpServer().address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  const prisma = app.get(PrismaService);

  const t: TestApp = {
    app,
    prisma,
    base,
    client: () => new Client(base),
    async member(opts = {}) {
      const c = new Client(base) as Member;
      const id = unique();
      c.name = opts.name ?? `Member ${id}`;
      c.email = `m${id}@test.careshelf`;
      c.password = `Passw0rd${id}`;
      const r = await c.post('/auth/sign-up', { name: c.name, email: c.email, password: c.password, area: 'DHAKA' });
      if (r.status !== 201) throw new Error(`sign-up failed: ${JSON.stringify(r.body)}`);
      c.id = r.body.user.id;
      if (opts.verified !== false) {
        const v = await c.post('/auth/verify-email', { code: r.body.devCode });
        if (v.status !== 200) throw new Error(`verify failed: ${JSON.stringify(v.body)}`);
      }
      return c;
    },
    async listing(owner, type, extra = {}) {
      const r = await owner.post('/listings', {
        type,
        title: `${type} test item ${unique()}`,
        description: 'A test item used by the automated tests.',
        category: 'BOOKS',
        condition: 'GOOD',
        area: 'DHAKA',
        imageUrls: ['/api/uploads/test.jpg'],
        ...(type === 'PAID' && { price: 500 }),
        ...(type === 'BORROW' && { maxBorrowDays: 7 }),
        ...extra,
      });
      if (r.status !== 201) throw new Error(`listing failed: ${JSON.stringify(r.body)}`);
      return r.body.id;
    },
    close: () => app.close(),
  };
  return t;
}

/** Moves a timestamp into the past, to test 24-hour and 3-day rules without waiting. */
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
