import type { Metadata } from "next";
import { LegalPage } from "@/components/shared/legal-page";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      updated="8 December 2026"
      intro={<p>CareShelf is a free student project (CSE495, Group 4) that helps neighbours give, sell, lend and ask for items. By creating an account you agree to these simple rules.</p>}
      sections={[
        {
          heading: "Your account",
          body: <p>Use your real name and an email you own, and keep your password private. You must verify your email before sharing or requesting items. One person, one account.</p>,
        },
        {
          heading: "Sharing fairly",
          body: (
            <ul>
              <li>Requests form a first-come, first-served queue. The item is offered to one person at a time for 24 hours.</li>
              <li>Givers confirm Free and Borrow items; for Paid items, the buyer&apos;s payment confirms.</li>
              <li>Both people confirm the handover (and the return, for loans). If only one side confirms, it completes automatically after 3 days unless a problem is reported.</li>
              <li>Return borrowed items on time and in the condition you received them.</li>
            </ul>
          ),
        },
        {
          heading: "What is not allowed",
          body: (
            <ul>
              <li>Illegal, dangerous, stolen or counterfeit items, weapons, drugs, alcohol, or prescription medicine.</li>
              <li>Harassment, hate, scams, spam, or misleading listings.</li>
              <li>Sharing someone else&apos;s contact details without permission.</li>
            </ul>
          ),
        },
        {
          heading: "Payments",
          body: <p>Paid items use bKash through the SSLCommerz <b>sandbox</b> (test mode). No real money is charged or transferred. CareShelf takes no fees.</p>,
        },
        {
          heading: "Moderation",
          body: <p>Admins may hide listings, posts or comments, resolve disputed exchanges, and suspend accounts that break these rules. You can report anything using <b>Report a problem</b>.</p>,
        },
        {
          heading: "Meeting safely",
          body: <p>Meet in a public place, check the item before confirming, and never share passwords or one-time codes. CareShelf connects neighbours but is not a party to the exchange and cannot guarantee items or members.</p>,
        },
        {
          heading: "Leaving",
          body: <p>You can delete your account at any time from your profile. See the <a href="/privacy" className="font-medium text-primary underline">privacy policy</a> for what happens to your data.</p>,
        },
      ]}
    />
  );
}
