/* Demo data for local development and the supervisor demonstration.
   Test accounts (local/demo only — never real credentials):
     Admin:   admin@careshelf.test  / Admin1234
     Members: rahim@careshelf.test, nadia@careshelf.test, karim@careshelf.test, tania@careshelf.test / Demo1234 */
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createPrismaClient } from './index';
import { hashPassword } from './password';

config({ path: resolve(__dirname, '../../../.env') });
const prisma = createPrismaClient();

// Product photos from Unsplash (free licence) for the demo listings.
const PHOTO: Record<string, string> = {
  books1: '1495446815901-a7297e633e8d',
  books2: '1512820790803-83ca734da794',
  stroller: '1515488042361-ee00e0ddd4e4',
  storybooks: '1503676260728-1c00da094a0b',
  table: '1518455027359-f3f8164ba6bd',
  calculator: '1564939558297-fc396f18e5c7',
  ricecooker: '1544233726-9f1d2b27be8b',
  bicycle: '1485965120184-e220f721d03e',
  bike2: '1532298229144-0ec0c57515c7',
  chair: '1580480055273-228ff5388ef8',
  drill: '1504148455328-c376907d081c',
  wheelchair: '1631815589968-fdb09a223b1e',
  camera: '1502920917128-1aa500764cbd',
  tent: '1504280390367-361c6d9f38f4',
};
const img = (key: string) => `https://images.unsplash.com/photo-${PHOTO[key]}?auto=format&fit=crop&w=900&h=700&q=75`;
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000);

/** Older demo databases used random picsum.photos scenery; swap those for the matching product photo. */
async function refreshDemoPhotos() {
  let n = 0;
  for (const key of Object.keys(PHOTO)) {
    const r = await prisma.listingImage.updateMany({ where: { url: { startsWith: `https://picsum.photos/seed/${key}/` } }, data: { url: img(key) } });
    n += r.count;
  }
  if (n) console.log(`Updated ${n} demo listing photos.`);
}

async function main() {
  // On the hosted server the seed runs at every start with --if-empty: it only fills a brand-new database
  // and never touches one that already has members (apart from swapping old placeholder demo photos).
  if (process.argv.includes('--if-empty') && (await prisma.user.count()) > 0) {
    await refreshDemoPhotos();
    console.log('Database already has data; skipping demo seed.');
    return;
  }
  console.log('Clearing old data…');
  await prisma.$transaction([
    prisma.auditLog.deleteMany(),
    prisma.report.deleteMany(),
    prisma.review.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.message.deleteMany(),
    prisma.conversation.deleteMany(),
    prisma.wantedComment.deleteMany(),
    prisma.wantedPost.deleteMany(),
    prisma.payment.deleteMany(),
    prisma.loan.deleteMany(),
    prisma.exchange.deleteMany(),
    prisma.itemRequest.deleteMany(),
    prisma.listingImage.deleteMany(),
    prisma.listing.deleteMany(),
    prisma.emailToken.deleteMany(),
    prisma.session.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const adminPw = await hashPassword('Admin1234');
  const memberPw = await hashPassword('Demo1234');
  const verified = new Date();

  const admin = await prisma.user.create({
    data: { email: 'admin@careshelf.test', passwordHash: adminPw, name: 'CareShelf Admin', area: 'DHAKA', role: 'ADMIN', emailVerifiedAt: verified },
  });
  const [rahim, nadia, karim, tania] = await Promise.all([
    prisma.user.create({ data: { email: 'rahim@careshelf.test', passwordHash: memberPw, name: 'Rahim Ahmed', area: 'DHAKA', emailVerifiedAt: verified, phone: '01711000001', bio: 'Student at NSU. Decluttering my room, happy to help.' } }),
    prisma.user.create({ data: { email: 'nadia@careshelf.test', passwordHash: memberPw, name: 'Nadia Islam', area: 'GAZIPUR', emailVerifiedAt: verified, phone: '01811000002', bio: 'Mother of two, giving away outgrown kids stuff.' } }),
    prisma.user.create({ data: { email: 'karim@careshelf.test', passwordHash: memberPw, name: 'Karim Hossain', area: 'NARAYANGANJ', emailVerifiedAt: verified, phone: '01911000003', bio: 'DIY enthusiast. My tools are yours to borrow.' } }),
    prisma.user.create({ data: { email: 'tania@careshelf.test', passwordHash: memberPw, name: 'Tania Rahman', area: 'DHAKA', emailVerifiedAt: verified, phone: '01611000004', bio: 'Book lover and teacher.' } }),
  ]);

  type L = Parameters<typeof prisma.listing.create>[0]['data'];
  const listings: (Omit<L, 'owner' | 'images'> & { ownerId: string; imgs: string[]; age: number })[] = [
    { ownerId: rahim.id, type: 'FREE', title: 'HSC Physics & Chemistry book set', description: 'Complete set of HSC science textbooks with my notes in the margins. Great condition, just a little highlighting.', category: 'BOOKS', condition: 'GOOD', area: 'DHAKA', imgs: ['books1', 'books2'], age: 1 },
    { ownerId: nadia.id, type: 'FREE', title: 'Baby stroller (foldable)', description: 'Lightweight foldable stroller, used for one child. Wheels and brakes work perfectly. Pickup from Tongi.', category: 'BABY_KIDS', condition: 'GOOD', area: 'GAZIPUR', imgs: ['stroller'], age: 2 },
    { ownerId: tania.id, type: 'FREE', title: 'Children story books (15 books)', description: 'Bangla and English picture books for ages 4–8. Perfect for a small reading corner.', category: 'BOOKS', condition: 'LIKE_NEW', area: 'DHAKA', imgs: ['storybooks'], age: 3 },
    { ownerId: karim.id, type: 'FREE', title: 'Wooden study table', description: 'Solid wood table, 4ft x 2ft. Some scratches on the top but very sturdy. You need to arrange transport.', category: 'FURNITURE', condition: 'FAIR', area: 'NARAYANGANJ', imgs: ['table'], age: 5 },
    { ownerId: rahim.id, type: 'PAID', title: 'Casio scientific calculator fx-991EX', description: 'Barely used scientific calculator, all functions working, comes with cover.', category: 'ELECTRONICS', condition: 'LIKE_NEW', area: 'DHAKA', price: 1200, imgs: ['calculator'], age: 1 },
    { ownerId: nadia.id, type: 'PAID', title: 'Rice cooker 1.8L', description: 'Works perfectly, upgrading to a bigger one. Includes measuring cup and spoon.', category: 'KITCHEN', condition: 'GOOD', area: 'GAZIPUR', price: 1500, imgs: ['ricecooker'], age: 4 },
    { ownerId: karim.id, type: 'PAID', title: 'Mountain bicycle 26"', description: 'Gear cycle in good shape, recently serviced. New tyres last month.', category: 'SPORTS', condition: 'GOOD', area: 'NARAYANGANJ', price: 9500, imgs: ['bicycle', 'bike2'], age: 2 },
    { ownerId: tania.id, type: 'PAID', title: 'Office chair with lumbar support', description: 'Ergonomic mesh chair, adjustable height. Selling because I moved.', category: 'FURNITURE', condition: 'LIKE_NEW', area: 'DHAKA', price: 4500, imgs: ['chair'], age: 6 },
    { ownerId: karim.id, type: 'BORROW', title: 'Bosch power drill', description: 'Cordless drill with two batteries and a bit set. Please return it charged.', category: 'TOOLS', condition: 'GOOD', area: 'NARAYANGANJ', maxBorrowDays: 7, returnTerms: 'Return charged and clean, with all bits.', imgs: ['drill'], age: 1 },
    { ownerId: nadia.id, type: 'BORROW', title: 'Wheelchair (foldable)', description: 'Foldable wheelchair for someone recovering after surgery. Free to borrow for a few weeks.', category: 'MEDICAL', condition: 'GOOD', area: 'GAZIPUR', maxBorrowDays: 30, returnTerms: 'Please return clean and let me know if anything breaks.', imgs: ['wheelchair'], age: 3 },
    { ownerId: tania.id, type: 'BORROW', title: 'Canon DSLR camera', description: 'Canon 1500D with kit lens for events or photography class. Handle with care.', category: 'ELECTRONICS', condition: 'GOOD', area: 'DHAKA', maxBorrowDays: 5, returnTerms: 'Return with battery charged and memory card empty.', imgs: ['camera'], age: 2 },
    { ownerId: rahim.id, type: 'BORROW', title: 'Camping tent (4 person)', description: 'Waterproof dome tent, easy to set up. Perfect for a weekend trip.', category: 'SPORTS', condition: 'LIKE_NEW', area: 'DHAKA', maxBorrowDays: 10, returnTerms: 'Dry it before packing.', imgs: ['tent'], age: 7 },
  ];

  for (const l of listings) {
    const { imgs, age, ownerId, ...data } = l;
    await prisma.listing.create({
      data: {
        ...data,
        owner: { connect: { id: ownerId } },
        createdAt: daysAgo(age),
        images: { create: imgs.map((s, i) => ({ url: img(s), position: i })) },
      },
    });
  }

  const wanted = [
    { authorId: tania.id, title: 'Looking for a used laptop for a student', description: 'A bright student in my class needs any working laptop for online classes. Free or low price please.', category: 'ELECTRONICS' as const, area: 'DHAKA' as const, desiredType: 'ANY' as const },
    { authorId: rahim.id, title: 'Need a cricket bat for the weekend', description: 'Our para team needs one more bat for a Friday match. Happy to borrow and return on Saturday.', category: 'SPORTS' as const, area: 'DHAKA' as const, desiredType: 'BORROW' as const },
    { authorId: karim.id, title: 'Wanted: baby cot', description: 'Expecting our first child next month. Looking for a cot in decent condition.', category: 'BABY_KIDS' as const, area: 'NARAYANGANJ' as const, desiredType: 'FREE' as const },
  ];
  for (const [i, w] of wanted.entries()) {
    const post = await prisma.wantedPost.create({ data: { ...w, createdAt: daysAgo(i + 1), lastActivityAt: daysAgo(i) } });
    if (i === 0) {
      await prisma.wantedComment.create({ data: { postId: post.id, authorId: karim.id, body: 'I have an old Dell laptop that still works. Let me check the battery.' } });
      await prisma.wantedComment.create({ data: { postId: post.id, authorId: nadia.id, body: 'My brother might sell his for cheap, I will ask him.' } });
    }
  }

  await prisma.auditLog.create({ data: { actorId: admin.id, action: 'SEED', targetType: 'SYSTEM', targetId: 'seed', details: { note: 'Demo data loaded' } } });
  console.log('Seed complete: 1 admin, 4 members, %d listings, %d wanted posts.', listings.length, wanted.length);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
