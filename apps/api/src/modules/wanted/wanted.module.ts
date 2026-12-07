import { Body, Controller, Delete, Get, Injectable, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { WANTED_INACTIVITY_DAYS, createCommentSchema, createWantedSchema, updateWantedSchema, wantedQuerySchema } from '@careshelf/contracts';
import type { CreateWantedInput } from '@careshelf/contracts';
import type { Prisma } from '@careshelf/database';
import { z } from 'zod';
import { Auth, AuthUser, CurrentUser, OptionalAuth } from '../../common/auth';
import { Conflict, Forbidden, NotFound } from '../../common/errors';
import { ago, days } from '../../common/time';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

type WantedQuery = z.infer<typeof wantedQuerySchema>;

/** A wanted post closes when fulfilled, removed, or inactive for 30 days; its comments go with it. */
@Injectable()
export class WantedService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  private activeWhere(): Prisma.WantedPostWhereInput {
    return { status: 'ACTIVE', hiddenAt: null, lastActivityAt: { gt: ago(days(WANTED_INACTIVITY_DAYS)) }, author: { status: 'ACTIVE' } };
  }

  async search(q: WantedQuery) {
    const where: Prisma.WantedPostWhereInput = {
      ...this.activeWhere(),
      ...(q.category && { category: q.category }),
      ...(q.area && { area: q.area }),
      ...(q.desiredType && { desiredType: q.desiredType }),
      ...(q.q && { OR: [{ title: { contains: q.q, mode: 'insensitive' } }, { description: { contains: q.q, mode: 'insensitive' } }] }),
    };
    const [items, total] = await Promise.all([
      this.prisma.wantedPost.findMany({
        where,
        orderBy: { lastActivityAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { author: { select: { id: true, name: true, avatarUrl: true } }, _count: { select: { comments: { where: { hiddenAt: null } } } } },
      }),
      this.prisma.wantedPost.count({ where }),
    ]);
    return { items: items.map(({ _count, ...p }) => ({ ...p, commentCount: _count.comments })), total, page: q.page, pageSize: q.pageSize };
  }

  async detail(id: string, viewer?: AuthUser) {
    const post = await this.prisma.wantedPost.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, name: true, avatarUrl: true, area: true, status: true } },
        comments: {
          where: viewer?.role === 'ADMIN' ? {} : { hiddenAt: null },
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, name: true, avatarUrl: true } } },
        },
      },
    });
    const isAuthor = viewer?.id === post?.authorId;
    if (!post || ((post.hiddenAt || post.status === 'REMOVED' || post.author.status === 'SUSPENDED') && !isAuthor && viewer?.role !== 'ADMIN')) throw NotFound('Wanted post');
    const expired = post.status === 'ACTIVE' && post.lastActivityAt < ago(days(WANTED_INACTIVITY_DAYS));
    let responders: unknown[] = [];
    if (isAuthor) {
      const convs = await this.prisma.conversation.findMany({
        where: { wantedPostId: id },
        orderBy: { lastMessageAt: 'desc' },
        include: {
          memberA: { select: { id: true, name: true, avatarUrl: true } },
          memberB: { select: { id: true, name: true, avatarUrl: true } },
          messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, createdAt: true } },
        },
      });
      responders = convs.map((c) => ({
        conversationId: c.id,
        chosen: !!c.chosenAt,
        member: c.memberAId === post.authorId ? c.memberB : c.memberA,
        lastMessage: c.messages[0] ?? null,
      }));
    }
    const { status, ...rest } = post;
    return { ...rest, status: expired ? 'EXPIRED' : status, hidden: !!post.hiddenAt, isAuthor, responders };
  }

  mine(userId: string) {
    return this.prisma.wantedPost.findMany({
      where: { authorId: userId, status: { not: 'REMOVED' } },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { comments: true, conversations: true } } },
    });
  }

  async create(userId: string, input: CreateWantedInput) {
    const p = await this.prisma.wantedPost.create({ data: { ...input, authorId: userId } });
    return { id: p.id };
  }

  private async owned(id: string, userId: string) {
    const p = await this.prisma.wantedPost.findUnique({ where: { id } });
    if (!p || p.status === 'REMOVED') throw NotFound('Wanted post');
    if (p.authorId !== userId) throw Forbidden('Only the author can change this post');
    return p;
  }

  async update(id: string, userId: string, input: Partial<CreateWantedInput>) {
    const p = await this.owned(id, userId);
    if (p.status !== 'ACTIVE') throw Conflict('POST_CLOSED', 'This post is closed');
    await this.prisma.wantedPost.update({ where: { id }, data: { ...input, lastActivityAt: new Date() } });
    return { ok: true };
  }

  /** Closes the post as fulfilled; if a chat is chosen, the other responders are told the post is closed. */
  async fulfil(id: string, userId: string, conversationId?: string) {
    const p = await this.owned(id, userId);
    if (p.status !== 'ACTIVE') throw Conflict('POST_CLOSED', 'This post is already closed');
    const convs = await this.prisma.conversation.findMany({ where: { wantedPostId: id } });
    if (conversationId && !convs.some((c) => c.id === conversationId)) throw NotFound('Conversation');
    await this.prisma.$transaction([
      this.prisma.wantedPost.update({ where: { id }, data: { status: 'FULFILLED', closedAt: new Date() } }),
      this.prisma.wantedComment.deleteMany({ where: { postId: id } }),
      this.prisma.conversation.updateMany({ where: { wantedPostId: id }, data: { closedAt: new Date() } }),
      ...(conversationId ? [this.prisma.conversation.update({ where: { id: conversationId }, data: { chosenAt: new Date() } })] : []),
    ]);
    await this.notifications.notifyMany(
      convs
        .filter((c) => c.id !== conversationId)
        .map((c) => ({
          userId: c.memberAId === userId ? c.memberBId : c.memberAId,
          type: 'WANTED_CLOSED',
          title: `"${p.title}" has been fulfilled`,
          body: 'The poster found what they needed. Thank you for offering to help!',
          link: `/wanted/${id}`,
        })),
    );
    return { ok: true };
  }

  async remove(id: string, userId: string) {
    await this.owned(id, userId);
    await this.prisma.$transaction([
      this.prisma.wantedPost.update({ where: { id }, data: { status: 'REMOVED', closedAt: new Date() } }),
      this.prisma.wantedComment.deleteMany({ where: { postId: id } }),
      this.prisma.conversation.updateMany({ where: { wantedPostId: id }, data: { closedAt: new Date() } }),
    ]);
    return { ok: true };
  }

  async comment(postId: string, user: AuthUser, body: string) {
    const p = await this.prisma.wantedPost.findUnique({ where: { id: postId } });
    if (!p || p.hiddenAt || p.status !== 'ACTIVE' || p.lastActivityAt < ago(days(WANTED_INACTIVITY_DAYS))) throw NotFound('Active wanted post');
    const c = await this.prisma.wantedComment.create({ data: { postId, authorId: user.id, body } });
    await this.prisma.wantedPost.update({ where: { id: postId }, data: { lastActivityAt: new Date() } });
    if (p.authorId !== user.id)
      await this.notifications.notify({ userId: p.authorId, type: 'NEW_COMMENT', title: `${user.name} commented on "${p.title}"`, body: body.slice(0, 140), link: `/wanted/${postId}` });
    return c;
  }

  async deleteComment(id: string, userId: string) {
    const c = await this.prisma.wantedComment.findUnique({ where: { id }, include: { post: { select: { authorId: true } } } });
    if (!c) throw NotFound('Comment');
    if (c.authorId !== userId && c.post.authorId !== userId) throw Forbidden('You can only delete your own comments');
    await this.prisma.wantedComment.delete({ where: { id } });
    return { ok: true };
  }

  /** Background: mark inactive posts expired and remove their comments. */
  async expireInactive() {
    const stale = await this.prisma.wantedPost.findMany({ where: { status: 'ACTIVE', lastActivityAt: { lt: ago(days(WANTED_INACTIVITY_DAYS)) } }, select: { id: true } });
    for (const s of stale) {
      await this.prisma.$transaction([
        this.prisma.wantedPost.update({ where: { id: s.id }, data: { status: 'EXPIRED', closedAt: new Date() } }),
        this.prisma.wantedComment.deleteMany({ where: { postId: s.id } }),
        this.prisma.conversation.updateMany({ where: { wantedPostId: s.id, closedAt: null }, data: { closedAt: new Date() } }),
      ]);
    }
    return stale.length;
  }
}

@Controller('wanted')
export class WantedController {
  constructor(private readonly wanted: WantedService) {}

  @Get()
  search(@Query(new ZodPipe(wantedQuerySchema)) q: WantedQuery) {
    return this.wanted.search(q);
  }
  @Get('mine')
  @Auth()
  mine(@CurrentUser() u: AuthUser) {
    return this.wanted.mine(u.id);
  }
  @Get(':id')
  @OptionalAuth()
  detail(@Param('id') id: string, @CurrentUser() u?: AuthUser) {
    return this.wanted.detail(id, u);
  }
  @Post()
  @Auth('verified')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createWantedSchema)) body: CreateWantedInput) {
    return this.wanted.create(u.id, body);
  }
  @Patch(':id')
  @Auth('verified')
  update(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(updateWantedSchema)) body: Partial<CreateWantedInput>) {
    return this.wanted.update(id, u.id, body);
  }
  @Post(':id/fulfil')
  @Auth('verified')
  fulfil(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(z.object({ conversationId: z.string().optional() }))) body: { conversationId?: string }) {
    return this.wanted.fulfil(id, u.id, body.conversationId);
  }
  @Delete(':id')
  @Auth()
  remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.wanted.remove(id, u.id);
  }
  @Post(':id/comments')
  @Auth('verified')
  comment(@Param('id') id: string, @CurrentUser() u: AuthUser, @Body(new ZodPipe(createCommentSchema)) body: { body: string }) {
    return this.wanted.comment(id, u, body.body);
  }
  @Delete('comments/:commentId')
  @Auth()
  deleteComment(@Param('commentId') id: string, @CurrentUser() u: AuthUser) {
    return this.wanted.deleteComment(id, u.id);
  }
}

@Module({ controllers: [WantedController], providers: [WantedService], exports: [WantedService] })
export class WantedModule {}
