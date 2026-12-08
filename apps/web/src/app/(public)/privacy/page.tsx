import type { Metadata } from "next";
import { LegalPage } from "@/components/shared/legal-page";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="8 December 2026"
      intro={<p>CareShelf is a student project (CSE495, Group 4) for sharing items between neighbours in Dhaka, Gazipur and Narayanganj. This page explains what we collect, why, who can see it, and how to delete it. We do not sell your data or show ads.</p>}
      sections={[
        {
          heading: "What we collect",
          body: (
            <ul>
              <li><b>Account:</b> your name, email address, area, and a password (stored only as a secure hash).</li>
              <li><b>Sign in with Google:</b> if you choose it, Google shares your name, email address and profile photo with us. We do not get your Google password or access to anything else in your Google account.</li>
              <li><b>Profile (optional):</b> photo, a short bio and a mobile number.</li>
              <li><b>What you post:</b> items, photos, Wanted posts, comments, chat messages, reviews and reports.</li>
              <li><b>Exchanges and payments:</b> requests, handover and loan dates, and payment records (amount, transaction IDs and status). Card or bKash details are entered on SSLCommerz&apos;s own page and never reach CareShelf. Payments currently run in SSLCommerz <b>sandbox</b> mode, so no real money moves.</li>
              <li><b>Technical:</b> a sign-in cookie that keeps you logged in for up to 14 days.</li>
            </ul>
          ),
        },
        {
          heading: "Why we use it",
          body: <p>To run your account, show your listings and posts, run the fair request queue, let members chat and arrange handovers, send verification codes and notifications (in the app and by email), process sandbox payments, prevent misuse, and let Admins review reports.</p>,
        },
        {
          heading: "Who can see what",
          body: (
            <ul>
              <li>Everyone can see your name, photo, area, ratings and what you post publicly.</li>
              <li>Your mobile number and email are shown <b>only</b> to the other member of an approved exchange.</li>
              <li>Chats are private between the two members. An Admin may read a conversation only when it has been reported.</li>
            </ul>
          ),
        },
        {
          heading: "Services we use",
          body: <p>Neon (database, Singapore), Render (server), Vercel (website), Cloudinary (photos), Brevo (email), SSLCommerz sandbox (test payments) and Google (optional sign-in). Each only receives what it needs to do its job.</p>,
        },
        {
          heading: "How long we keep it",
          body: (
            <ul>
              <li>Chat history is deleted 30 days after the deal or Wanted post closes.</li>
              <li>Wanted posts expire after 30 days without activity, and their comments are removed.</li>
              <li>Everything else is kept while your account exists.</li>
            </ul>
          ),
        },
        {
          heading: "Deleting your account",
          body: <p>Go to <b>Profile → Delete account</b>. Your profile, listings and Wanted posts are removed and your name, email, phone and photo are erased. Past exchanges, payments and reviews stay so other members&apos; records remain correct, but they show &ldquo;Deleted member&rdquo;.</p>,
        },
        {
          heading: "Contact",
          body: <p>Questions or concerns? Use <b>Report a problem</b> on any page, and the CareShelf Admin team will reply.</p>,
        },
      ]}
    />
  );
}
