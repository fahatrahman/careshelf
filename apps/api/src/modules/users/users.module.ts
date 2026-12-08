import { Body, Controller, Get, Injectable, Module, Param, Patch } from '@nestjs/common';
import { updateProfileSchema } from '@careshelf/contracts';
import type { UpdateProfileInput } from '@careshelf/contracts';
import { Auth, AuthUser, CurrentUser } from '../../common/auth';
import { NotFound } from '../../common/errors';
import { ZodPipe } from '../../common/zod.pipe';
import { PrismaService } from '../../database/prisma.service';
import { publicSelf } from '../authentication/authentication.module';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async rating(userId: string) {
    const agg = await this.prisma.review.aggregate({ where: { subjectId: userId }, _avg: { rating: true }, _count: true });
    return { average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : null, count: agg._count };
  }

  async publicProfile(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, area: true, bio: true, avatarUrl: true, createdAt: true, status: true },
    });
    if (!user || user.status === 'SUSPENDED') throw NotFound('Member');
    const [rating, completed, reviews, exchanges] = await Promise.all([
      this.rating(id),
      this.prisma.exchange.count({ where: { status: 'COMPLETED', OR: [{ giverId: id }, { receiverId: id }] } }),
      this.prisma.review.findMany({
        where: { subjectId: id },
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { author: { select: { id: true, name: true, avatarUrl: true } }, exchange: { select: { type: true, listing: { select: { title: true } } } } },
      }),
      this.prisma.exchange.findMany({
        where: { status: 'COMPLETED', OR: [{ giverId: id }, { receiverId: id }] },
        orderBy: { completedAt: 'desc' },
        take: 50,
        select: {
          id: true,
          type: true,
          agreedPrice: true,
          completedAt: true,
          giverId: true,
          giver: { select: { id: true, name: true, avatarUrl: true } },
          receiver: { select: { id: true, name: true, avatarUrl: true } },
          listing: { select: { id: true, title: true, price: true, images: { orderBy: { position: 'asc' }, take: 1, select: { url: true } } } },
          reviews: { where: { subjectId: id }, select: { rating: true, comment: true } },
        },
      }),
    ]);
    // Completed exchanges from this member's side: sold/bought, gave/received, lent/borrowed,
    // with the rating the other member gave them for that exchange (if any).
    const history = exchanges.map((e) => {
      const role = e.giverId === id ? 'GIVER' : 'RECEIVER';
      return {
        id: e.id,
        type: e.type,
        role,
        completedAt: e.completedAt,
        price: e.type === 'PAID' ? (e.agreedPrice ?? e.listing.price) : null,
        listing: { id: e.listing.id, title: e.listing.title, imageUrl: e.listing.images[0]?.url ?? null },
        otherMember: role === 'GIVER' ? e.receiver : e.giver,
        review: e.reviews[0] ?? null,
      };
    });
    const { status, ...rest } = user;
    return { ...rest, rating, completedExchanges: completed, reviews, history };
  }
}

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService, private readonly prisma: PrismaService) {}

  @Get('me/profile')
  @Auth()
  async myProfile(@CurrentUser() u: AuthUser) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    return { ...publicSelf(user), bio: user.bio, phone: user.phone, createdAt: user.createdAt, rating: await this.users.rating(u.id), hasPassword: !!user.passwordHash, googleLinked: !!user.googleId };
  }

  @Patch('me/profile')
  @Auth()
  async update(@CurrentUser() u: AuthUser, @Body(new ZodPipe(updateProfileSchema)) body: UpdateProfileInput) {
    const user = await this.prisma.user.update({ where: { id: u.id }, data: { ...body, phone: body.phone === '' ? null : body.phone } });
    return { ...publicSelf(user), bio: user.bio, phone: user.phone };
  }

  @Get(':id')
  profile(@Param('id') id: string) {
    return this.users.publicProfile(id);
  }
}

@Module({ controllers: [UsersController], providers: [UsersService], exports: [UsersService] })
export class UsersModule {}
