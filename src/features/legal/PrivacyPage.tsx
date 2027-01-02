import { Detail, LegalPage } from './LegalPage';
import css from './legal.module.css';

const USES = [
  ['Name, email and password', 'To create your account, sign you in and contact you about it. Your password is stored only in scrambled form.', 'Our agreement with you'],
  ['Your chat messages, sites and their earlier versions', 'To build, save and publish your websites.', 'Our agreement with you'],
  ['How many requests you make, when, and their size', 'To count credits, prevent abuse and control costs.', 'Our agreement with you, and our legitimate interest in running PageZuri safely'],
  ['Purchases: pack, amount, date and payment reference', 'To give you credits, handle refunds and keep accounts.', 'Our agreement with you, and our legal duties'],
  ['GitHub username and the repositories you allow (only if you connect GitHub)', 'To link a site, create a repository when you ask for one, and keep them in sync. We don’t store your GitHub password or access tokens.', 'Our agreement with you'],
  ['Technical records such as IP address, browser and time of visit', 'To deliver pages, fix faults and keep PageZuri secure. Our hosting companies collect these.', 'Our legitimate interest in security'],
  ['Your choice about email updates', 'To send product news if you want it.', 'Your consent'],
];

const COMPANIES = [
  ['Supabase', 'Stores accounts, sites and purchases. Our database is in Ireland.'],
  ['Vercel', 'Delivers the PageZuri website and published sites.'],
  ['Anthropic', 'Provides the AI. It receives your recent messages and your site’s files, not your name, email or payment details unless you type them there.'],
  ['Paystack', 'Takes payments. It receives your email and the amount, and collects your card or bank details itself.'],
  ['Resend', 'Sends account emails. It receives your email address and the message.'],
  ['GitHub', 'Receives your site’s files, only if you link a repository.'],
  ['Google Fonts', 'Supplies lettering for PageZuri and many published sites. It receives the visitor’s IP address and browser details.'],
];

export function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <>
          This explains what PageZuri does with personal information. <Detail name="business" />, of <Detail name="address" />, is responsible for it
          under the Nigeria Data Protection Act 2023. Questions and requests: <Detail name="email" />.
        </>
      }
    >
      <h2>What we collect and why</h2>
      <div className={css.table}>
        <table>
          <thead>
            <tr><th>Information</th><th>What we use it for</th><th>Legal basis</th></tr>
          </thead>
          <tbody>
            {USES.map(([what, why, basis]) => (
              <tr key={what}><td>{what}</td><td>{why}</td><td>{basis}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>We don’t sell personal information, show adverts or use advertising trackers. Without your email and password we can’t give you an account; the rest depends on which features you use.</p>

      <h2>Be careful what you type</h2>
      <p>Your messages are sent to an AI service, and anything on a published site is public. Don’t include passwords, card numbers, health details or other people’s private information.</p>

      <h2>Who we share it with</h2>
      <p>These companies help us run PageZuri:</p>
      <ul>
        {COMPANIES.map(([name, role]) => (
          <li key={name}><strong>{name}:</strong> {role}</li>
        ))}
      </ul>
      <p>We may also share information when the law requires it, to protect people from harm or fraud, or with a new owner if PageZuri is sold. We would tell you about a sale.</p>

      <h2>Information sent outside Nigeria</h2>
      <p>Most of these companies store or handle information in other countries, including Ireland and the United States. We send it there because we need to in order to provide PageZuri to you, and we rely on the data protection commitments in our agreements with them. Email us to ask for more about these safeguards.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li><strong>Account, sites and messages:</strong> until you ask us to delete your account.</li>
        <li><strong>Purchase records:</strong> for as long as tax and accounting law requires, even after an account is deleted. They are then no longer linked to your account.</li>
        <li><strong>Technical records and backups:</strong> for a limited time set by our hosting companies.</li>
      </ul>
      <p>Files already sent to your GitHub repository stay there until you delete them.</p>

      <h2>What’s stored in your browser</h2>
      <p>PageZuri uses your browser’s storage to keep you signed in and to remember your light or dark setting, the last site you opened and an idea you typed before signing up. None of it is used for advertising. You can clear it in your browser settings, which will sign you out.</p>

      <h2>Your rights</h2>
      <p>You can ask us to:</p>
      <ul>
        <li>tell you what we hold about you and give you a copy, including in a form you can take elsewhere</li>
        <li>correct it or delete it</li>
        <li>limit or stop how we use it</li>
      </ul>
      <p>You can turn off product emails at any time on your Account page. For anything else, email <Detail name="email" /> from your account’s address. We’ll answer within 30 days, and it’s free unless a request is clearly excessive.</p>
      <p>If you’re unhappy with our answer, you can complain to the Nigeria Data Protection Commission at <a href="https://ndpc.gov.ng">ndpc.gov.ng</a>.</p>

      <h2>Keeping it safe</h2>
      <p>Connections are encrypted, each account can only open its own sites, and only our servers can change payment and credit records. No system is perfectly secure. If a breach is likely to put you at high risk, we’ll tell you and the Commission as the law requires.</p>

      <h2>Visitors to sites made with PageZuri</h2>
      <p>If you visit a site someone built here, its owner decides what it says and how it uses anything you send them, so contact them about it. We deliver the page and handle the technical records described above.</p>

      <h2>Children</h2>
      <p>PageZuri is for people aged 18 and over. If you think a child has given us information, tell us and we’ll delete it.</p>

      <h2>Changes</h2>
      <p>We’ll update the date at the top when this policy changes, and tell you by email or in PageZuri about important changes before they apply.</p>
    </LegalPage>
  );
}
