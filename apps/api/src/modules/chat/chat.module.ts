import { Body, Controller, Get, Injectable, Module, Param, Post } from '@nestjs/common';
import { CHAT_RETENTION_DAYS, sendMessageSchema, startConversationSchema } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { BadRequest, Conflict, Forbidden, NotFound } from '../../common/errors';
import { ago, days } from '../../common/time';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../notifications/realtime.gateway';
import { RequestsModule, RequestsService } from '../requests/requests.module';

const person = { select: { id: true, name: true, avatarUrl: true } };

/** Private one-to-one text chat about an item or a wanted post. History is deleted 30 days after the deal or post closes. */
@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly notifications: NotificationsService,
    private readonly requests: RequestsService,
  ) {}

  async start(user: AuthUser, input: { listingId?: string; wantedPostId?: string; otherUserId?: string }) {
    let otherId: string;
    if (input.listingId) {
      const l = await this.prisma.listing.findUnique({ where: { id: input.listingId } });
      if (!l || l.hiddenAt || l.status === 'REMOVED') throw NotFound('Item');
      if (l.ownerId === user.id) {
        if (!input.otherUserId) throw BadRequest('PICK_MEMBER', 'Choose who to message');
        const asked = await this.prisma.itemRequest.count({ where: { listingId: l.id, requesterId: input.otherUserId } });
        if (!asked) throw Forbidden('You can only message members who requested this item');
        otherId = input.otherUserId;
      } else otherId = l.ownerId;
    } else if (!input.wantedPostId) {
      // Direct message from a member's profile, not tied to an item or post.
      const other = await this.prisma.user.findUnique({ where: { id: input.otherUserId! }, select: { id: true, status: true } });
      if (!other || other.status !== 'ACTIVE') throw NotFound('Member');
      otherId = other.id;
    } else {
      const p = await this.prisma.wantedPost.findUnique({ where: { id: input.wantedPostId } });
      if (!p || p.hiddenAt || p.status === 'REMOVED') throw NotFound('Wanted post');
      if (p.authorId === user.id) {
        if (!input.otherUserId) throw BadRequest('PICK_MEMBER', 'Choose who to message');
        const commented = await this.prisma.wantedComment.count({ where: { postId: p.id, authorId: input.otherUserId } });
        if (!commented) throw Forbidden('You can only message members who commented on your post');
        otherId = input.otherUserId;
      } else {
        if (p.status !== 'ACTIVE') throw Conflict('POST_CLOSED', 'This post is closed');
        otherId = p.authorId;
      }
    }
    if (otherId === user.id) throw BadRequest('SELF_CHAT', 'You cannot message yourself');
    const [memberAId, memberBId] = [user.id, otherId].sort();
    const where = { memberAId, memberBId, listingId: input.listingId ?? null, wantedPostId: input.wantedPostId ?? null };
    const existing = await this.prisma.conversation.findFirst({ where });
    if (existing) return { id: existing.id };
    const created = await this.prisma.conversation.create({ data: where });
    return { id: created.id };
  }

  private unreadFilter(userId: string, c: { memberAId: string; memberALastReadAt: Date | null; memberBLastReadAt: Date | null }) {
    const lastRead = c.memberAId === userId ? c.memberALastReadAt : c.memberBLastReadAt;
    return { senderId: { not: userId }, ...(lastRead && { createdAt: { gt: lastRead } }) };
  }

  async list(userId: string) {
    const convs = await this.prisma.conversation.findMany({
      where: { OR: [{ memberAId: userId }, { memberBId: userId }] },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        memberA: person,
        memberB: person,
        listing: { select: { id: true, title: true, type: true, images: { take: 1, orderBy: { position: 'asc' }, select: { url: true } } } },
        wantedPost: { select: { id: true, title: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { body: true, createdAt: true, senderId: true, offeredListingId: true } },
      },
    });
    return Promise.all(
      convs.map(async (c) => ({
        id: c.id,
        other: c.memberAId === userId ? c.memberB : c.memberA,
        context: c.listing
          ? { kind: 'LISTING', id: c.listing.id, title: c.listing.title, type: c.listing.type, imageUrl: c.listing.images[0]?.url ?? null }
          : c.wantedPost
            ? { kind: 'WANTED', id: c.wantedPost.id, title: c.wantedPost.title }
            : null,
        lastMessage: c.messages[0] ?? null,
        lastMessageAt: c.lastMessageAt,
        closed: !!c.closedAt,
        chosen: !!c.chosenAt,
        unread: await this.prisma.message.count({ where: { conversationId: c.id, ...this.unreadFilter(userId, c) } }),
      })),
    );
  }

  async unreadTotal(userId: string) {
    const convs = await this.prisma.conversation.findMany({ where: { OR: [{ memberAId: userId }, { memberBId: userId }] } });
    let total = 0;
    for (const c of convs) total += await this.prisma.message.count({ where: { conversationId: c.id, ...this.unreadFilter(userId, c) } });
    return total;
  }

  async participantConversation(userId: string, id: string) {
    const c = await this.prisma.conversation.findUnique({
      where: { id },
      include: {
        memberA: person, memberB: person,
        listing: { select: { id: true, title: true, type: true, price: true, ownerId: true, status: true } },
        wantedPost: { select: { id: true, title: true, authorId: true, status: true } },
      },
    });
    if (!c) throw NotFound('Conversation');
    if (c.memberAId !== userId && c.memberBId !== userId) throw Forbidden('This conversation is private');
    return c;
  }

  async messages(userId: string, id: string) {
    const c = await this.participantConversation(userId, id);
    const messages = await this.prisma.message.findMany({
      where: { conversationId: id },
      orderBy: { createdAt: 'asc' },
      take: 500,
      include: { offeredListing: { select: { id: true, title: true, type: true, price: true, status: true, ownerId: true, images: { take: 1, select: { url: true } } } } },
    });
    await this.markRead(userId, id);
    const { memberA, memberB, ...rest } = c;
    return {
      conversation: { ...rest, other: c.memberAId === userId ? memberB : memberA, me: c.memberAId === userId ? memberA : memberB },
      messages: messages.map((m) => ({ ...m, offeredListing: m.offeredListing ? { ...m.offeredListing, imageUrl: m.offeredListing.images[0]?.url ?? null, images: undefined } : null })),
    };
  }

  async send(user: AuthUser, id: string, input: { body: string; offeredListingId?: string }) {
    const c = await this.participantConversation(user.id, id);
    if (c.closedAt && c.closedAt < ago(days(1))) throw Conflict('CHAT_CLOSED', 'This conversation is closed');
    if (input.offeredListingId) {
      const offered = await this.prisma.listing.findUnique({ where: { id: input.offeredListingId } });
      if (!offered || offered.ownerId !== user.id || offered.hiddenAt || offered.status !== 'PUBLISHED')
        throw BadRequest('BAD_OFFER', 'You can only offer one of your own available items');
    }
    const message = await this.prisma.message.create({
      data: { conversationId: id, senderId: user.id, body: input.body, offeredListingId: input.offeredListingId },
      include: { offeredListing: { select: { id: true, title: true, type: true, price: true, status: true, ownerId: true, images: { take: 1, select: { url: true } } } } },
    });
    await this.prisma.conversation.update({
      where: { id },
      data: { lastMessageAt: new Date(), ...(c.memberAId === user.id ? { memberALastReadAt: new Date() } : { memberBLastReadAt: new Date() }) },
    });
    if (c.wantedPostId) await this.prisma.wantedPost.update({ where: { id: c.wantedPostId }, data: { lastActivityAt: new Date() } });
    const otherId = c.memberAId === user.id ? c.memberBId : c.memberAId;
    const payload = { ...message, offeredListing: message.offeredListing ? { ...message.offeredListing, imageUrl: message.offeredListing.images[0]?.url ?? null, images: undefined } : null };
    this.realtime.toUser(otherId, 'message', payload);
    this.realtime.toUser(user.id, 'message', payload);
    // One unread chat notification per conversation, so members are not flooded.
    const link = `/chats/${id}`;
    const pending = await this.prisma.notification.count({ where: { userId: otherId, link, readAt: null } });
    if (!pending)
      await this.notifications.notify({
        userId: otherId,
        type: 'NEW_MESSAGE',
        title: `New message from ${user.name}`,
        body: input.offeredListingId ? `${user.name} offered you an item.` : input.body.slice(0, 140),
        link,
      });
    return payload;
  }

  async markRead(userId: string, id: string) {
    const c = await this.participantConversation(userId, id);
    await this.prisma.conversation.update({ where: { id }, data: c.memberAId === userId ? { memberALastReadAt: new Date() } : { memberBLastReadAt: new Date() } });
    await this.prisma.notification.updateMany({ where: { userId, link: `/chats/${id}`, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }

  /** Accepting an item offered in chat creates a normal request in that item's queue. */
  async acceptOffer(user: AuthUser, messageId: string) {
    const m = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!m || !m.offeredListingId) throw NotFound('Offer');
    await this.participantConversation(user.id, m.conversationId);
    if (m.senderId === user.id) throw BadRequest('OWN_OFFER', 'You cannot accept your own offer');
    return this.requests.create(user, { listingId: m.offeredListingId, message: 'Accepted your offer in chat' });
  }

  /** Background: delete chat history 30 days after the deal or post closed. */
  async purgeOld() {
    const cutoff = ago(days(CHAT_RETENTION_DAYS));
    const old = await this.prisma.conversation.findMany({
      where: {
        OR: [
          { closedAt: { lt: cutoff } },
          { listing: { status: { in: ['COMPLETED', 'REMOVED'] } }, lastMessageAt: { lt: cutoff } },
        ],
      },
      select: { id: true },
    });
    if (old.length) await this.prisma.conversation.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    return old.length;
  }
}

@Controller('chats')
@Auth()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.chat.list(u.id);
  }
  @Get('unread-count')
  async unread(@CurrentUser() u: AuthUser) {
    return { count: await this.chat.unreadTotal(u.id) };
  }
  @Post()
  @Auth('verified')
  start(@CurrentUser() u: AuthUser, @Body(new ZodPipe(startConversationSchema)) body: { listingId?: string; wantedPostId?: string; otherUserId?: string }) {
    return this.chat.start(u, body);
  }
  @Get(':id')
  messages(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chat.messages(u.id, id);
  }
  @Post(':id/messages')
  @Auth('verified')
  send(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body(new ZodPipe(sendMessageSchema)) body: { body: string; offeredListingId?: string }) {
    return this.chat.send(u, id, body);
  }
  @Post(':id/read')
  read(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.chat.markRead(u.id, id);
  }
  @Post('messages/:messageId/accept-offer')
  @Auth('verified')
  accept(@CurrentUser() u: AuthUser, @Param('messageId') id: string) {
    return this.chat.acceptOffer(u, id);
  }
}

@Module({ imports: [RequestsModule], controllers: [ChatController], providers: [ChatService], exports: [ChatService] })
export class ChatModule {}
