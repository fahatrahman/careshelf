import { Body, Controller, Injectable, Module, Post } from '@nestjs/common';
import { createReviewSchema } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { Conflict, Forbidden, NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

/** A review is allowed only after a completed exchange, once per reviewer per exchange. */
@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService) {}

  async create(user: AuthUser, input: { exchangeId: string; rating: number; comment?: string }) {
    const e = await this.prisma.exchange.findUnique({ where: { id: input.exchangeId }, include: { listing: { select: { title: true } } } });
    if (!e) throw NotFound('Exchange');
    if (e.giverId !== user.id && e.receiverId !== user.id) throw Forbidden('Only people in this exchange can review it');
    if (e.status !== 'COMPLETED') throw Conflict('NOT_COMPLETED', 'You can review once the exchange is completed');
    const subjectId = e.giverId === user.id ? e.receiverId : e.giverId;
    const exists = await this.prisma.review.findUnique({ where: { exchangeId_authorId: { exchangeId: e.id, authorId: user.id } } });
    if (exists) throw Conflict('ALREADY_REVIEWED', 'You already reviewed this exchange');
    const review = await this.prisma.review.create({ data: { exchangeId: e.id, authorId: user.id, subjectId, rating: input.rating, comment: input.comment } });
    await this.notifications.notify({ userId: subjectId, type: 'NEW_REVIEW', title: `${user.name} rated you ${input.rating}★`, body: `For "${e.listing.title}".`, link: `/members/${subjectId}` });
    return review;
  }
}

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}
  @Post()
  @Auth('verified')
  create(@CurrentUser() u: AuthUser, @Body(new ZodPipe(createReviewSchema)) body: { exchangeId: string; rating: number; comment?: string }) {
    return this.reviews.create(u, body);
  }
}

@Module({ controllers: [ReviewsController], providers: [ReviewsService] })
export class ReviewsModule {}
