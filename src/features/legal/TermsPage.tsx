import { Link } from 'react-router-dom';
import { Detail, LegalPage } from './LegalPage';

export function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      intro={
        <>
          PageZuri is run by <Detail name="business" /> (<Detail name="registration" />), of <Detail name="address" />. These terms are the agreement
          between you and us when you use PageZuri. By creating an account, you accept them.
        </>
      }
    >
      <h2>1. Your account</h2>
      <p>You must be at least 18 and give accurate details. Keep your password private. You are responsible for what happens in your account, so tell us quickly if you think someone else has used it.</p>
      <p>If you use PageZuri for a business, you confirm that you are allowed to accept these terms for it.</p>

      <h2>2. What PageZuri does</h2>
      <p>You describe a website in a chat, and PageZuri uses artificial intelligence to write it. You can preview it, ask for changes, go back to earlier versions and publish it at a pagezuri.com address. You can also link a site to a GitHub repository.</p>
      <p><strong>Check your site before you publish it.</strong> AI makes mistakes. It can write something wrong, leave something out or produce a design similar to someone else’s. You are responsible for what you publish, including prices, contact details and claims about your business.</p>

      <h2>3. Free credits</h2>
      <p>Each finished message to the builder uses one credit. A message that fails doesn’t use one. Previewing, publishing and restoring versions are free.</p>
      <p>The current free allowance is shown on your Credits page. Free credits have no cash value, don’t carry over and can’t be moved to another account. We may change or stop the free allowance, and we limit how much free use PageZuri allows in total each day. Opening several accounts to get more free credits isn’t allowed.</p>

      <h2>4. Buying credits</h2>
      <p>Prices are in naira and shown before you pay. Paystack handles the payment. It is a one-time payment, not a subscription, and we never see your card details. Credits are added once Paystack confirms the payment.</p>
      <p>Bought credits don’t expire while your account is open. Price changes don’t affect credits you already have.</p>

      <h2>5. Refunds</h2>
      <ul>
        <li><strong>Changed your mind:</strong> ask within <Detail name="refundDays" /> of paying. We refund the credits you haven’t used, less any payment fee we can’t recover.</li>
        <li><strong>Our mistake:</strong> if you were charged twice, charged the wrong amount or didn’t receive your credits, we put it right or refund you in full.</li>
        <li><strong>PageZuri doesn’t work as described:</strong> tell us. If we can’t fix it in a reasonable time, we refund the credits affected.</li>
      </ul>
      <p>To ask for a refund, email <Detail name="email" /> from your account’s address with the date and amount. Refunds go back to the way you paid. Nothing here takes away your rights under the Federal Competition and Consumer Protection Act.</p>

      <h2>6. Your content</h2>
      <p>What you type and the websites made for you are yours, as far as the law allows AI-written work to be owned. You give us permission to store, process and display them only so we can run PageZuri for you, including sending them to the companies named in our <Link to="/privacy">privacy policy</Link>.</p>
      <p>Only add text, images and logos that you have the right to use.</p>

      <h2>7. What isn’t allowed</h2>
      <p>Don’t use PageZuri to:</p>
      <ul>
        <li>break the law, or run scams or phishing</li>
        <li>pretend to be another person or organisation</li>
        <li>collect passwords, card details or other sensitive information</li>
        <li>publish content that is hateful, threatening, sexually exploitative or harmful to children</li>
        <li>use someone’s personal information, photo or work without the right to</li>
        <li>spread malware, attack or overload our systems, or get around our limits</li>
      </ul>
      <p>To report a site made with PageZuri, email <Detail name="email" /> with its address.</p>

      <h2>8. Suspending or closing accounts</h2>
      <p>You can stop using PageZuri at any time, and ask us to delete your account by email.</p>
      <p>We may take down a site or suspend an account that breaks these terms or puts others at risk. Where we can, we’ll tell you why first and give you a chance to respond. If we close PageZuri, we’ll give you reasonable notice and refund bought credits you haven’t used.</p>

      <h2>9. Availability</h2>
      <p>We work to keep PageZuri running, but can’t promise it will never be interrupted or lose data. Keep your own copy of anything important. Some features depend on other companies, such as GitHub and Paystack, whose own terms apply when you use them.</p>

      <h2>10. Our responsibility to you</h2>
      <p>We aren’t responsible for losses we couldn’t reasonably have foreseen, or for lost profit or business. Otherwise, the most we will owe you in total is what you paid us in the 12 months before the problem.</p>
      <p>These limits don’t apply to fraud, to harm caused by gross negligence, or to anything the law doesn’t let us limit.</p>

      <h2>11. Changes to these terms</h2>
      <p>If we make an important change, we’ll tell you by email or in PageZuri at least 14 days before it applies. If you don’t agree, you can close your account before then and ask for a refund of bought credits you haven’t used.</p>

      <h2>12. Law and disputes</h2>
      <p>Nigerian law applies to these terms. Please contact us first, so we can try to settle any problem. If we can’t, either of us may go to the Nigerian courts, and you may complain to the Federal Competition and Consumer Protection Commission.</p>

      <h2>13. Contact</h2>
      <p><Detail name="business" />, <Detail name="address" />. Email: <Detail name="email" />.</p>
    </LegalPage>
  );
}
