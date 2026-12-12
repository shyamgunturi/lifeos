import type { Metadata } from "next";
import LegalPage from "@/components/legal/legal-page";
import { CONTACT_EMAIL, DEVELOPER_NAME, POLICY_UPDATED } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy policy | LifeOS" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated={POLICY_UPDATED}>
      <p>
        LifeOS is a personal organiser built and run by {DEVELOPER_NAME}, an individual developer in the United Kingdom.
        This policy explains what LifeOS stores, why, who helps run it, and how you can delete everything.
        Contact: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <h2>What LifeOS stores</h2>
      <ul>
        <li><strong>Account details:</strong> your email address, username and a securely hashed password.</li>
        <li><strong>What you add:</strong> tasks, calendar events, income and spending entries, budgets, goals and milestones, job applications, documents you upload, and your conversations with Nova.</li>
        <li><strong>Usage:</strong> your plan, and a daily count of Nova messages, used only to apply your plan&apos;s limits.</li>
        <li><strong>On your device only:</strong> your settings (accessibility, voice and sign-in preference) and, in the public demo, the sample data you change.</li>
      </ul>
      <p>LifeOS has no adverts, no tracking or analytics tools, and never sells or shares your data for marketing.</p>

      <h2>Why it is used</h2>
      <p>Only to run the app for you: show your information, keep it in sync across your devices, and let Nova answer questions and suggest changes. The legal basis is providing the service you asked for (contract) under UK GDPR.</p>

      <h2>Who helps run LifeOS</h2>
      <ul>
        <li><strong>Supabase</strong> stores your account, data and documents. Every table is locked so only you can read or change your own rows, and documents sit in a private storage area.</li>
        <li><strong>Vercel</strong> hosts the website and app.</li>
        <li><strong>Google (Gemini API)</strong> powers Nova. When you use Nova, your message and the parts of your LifeOS data needed to answer it are sent to Google. If you use Gemini voice recognition, your recorded audio is sent to Google to be turned into text. Google may use content sent through its free API tier to improve its products, so avoid sharing anything with Nova you would not want processed this way.</li>
        <li><strong>Your browser:</strong> if you choose browser voice recognition, your browser (for example Chrome) may send your voice to its own speech service.</li>
      </ul>
      <p>Some of these providers may process data outside the UK, under their own safeguards for international transfers.</p>

      <h2>How long it is kept</h2>
      <p>Your data stays until you delete it or delete your account. Deleting your account removes your account, every record and every uploaded document straight away. Backups held by our providers are overwritten on their normal schedule.</p>

      <h2>Security</h2>
      <p>All traffic is encrypted (HTTPS). The Gemini key stays on the server and never reaches your device. Nova can only propose changes, and nothing is saved until you confirm it.</p>

      <h2>Your rights</h2>
      <p>You can see, correct, export or delete your data, object to how it is used, and complain to the UK Information Commissioner’s Office (ico.org.uk). To ask for any of these, email <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</p>

      <h2>Deleting your account</h2>
      <p>Open LifeOS, go to <strong>Settings → Delete account</strong>. If you cannot sign in, see <a href="/delete-account">how to delete your account</a>.</p>

      <h2>Children</h2>
      <p>LifeOS is not meant for children under 13, and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top will change too, and important changes will be shown in the app.</p>
    </LegalPage>
  );
}
