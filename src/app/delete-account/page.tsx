import type { Metadata } from "next";
import LegalPage from "@/components/legal/legal-page";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = { title: "Delete your account | LifeOS" };

export default function DeleteAccountPage() {
  const subject = encodeURIComponent("Delete my LifeOS account");
  return (
    <LegalPage title="Delete your LifeOS account">
      <p>You can delete your LifeOS account and all of its data at any time.</p>

      <h2>In the app (instant)</h2>
      <ul>
        <li>Sign in to LifeOS on the website or the app.</li>
        <li>Open <strong>Settings</strong> and scroll to <strong>Delete account</strong>.</li>
        <li>Type <strong>DELETE</strong> and press <strong>Delete my account</strong>.</li>
      </ul>

      <h2>By email</h2>
      <p>
        If you cannot sign in, email <a href={`mailto:${CONTACT_EMAIL}?subject=${subject}`}>{CONTACT_EMAIL}</a> from the address you
        signed up with. Your account will be deleted within 7 days and you will get a reply when it is done.
      </p>

      <h2>What is deleted</h2>
      <p>
        Everything: your account, email and username, tasks, calendar events, money entries and budgets, goals, job applications,
        Nova conversations and every uploaded document. Nothing is kept afterwards, apart from our providers’ routine backups,
        which are overwritten on their normal schedule.
      </p>
    </LegalPage>
  );
}
