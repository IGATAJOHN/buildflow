import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/AuthProvider';
import { Logo } from '../../components/Logo';
import { PageLoading } from '../../components/PageLoading';
import { readIdea, saveIdea } from '../../lib/idea';
import { EXAMPLES, type Example } from './examples';
import css from './landing.module.css';

const STEPS = [
  ['Describe it', 'Say what your business does and what the site should have, the way you’d tell a friend.'],
  ['Ask for changes', 'Want different colours, another page or new prices? Type it. Every version is kept, so you can go back.'],
  ['Publish', 'Your site goes live at its own pagezuri.com address. Share the link anywhere.'],
];

const QUESTIONS = [
  ['Do I need to know how to code?', 'No. You write ordinary sentences and PageZuri writes the code.'],
  ['What is a credit?', 'One finished message to the builder uses one credit. If a message fails, it’s free. Previewing, publishing and going back to an earlier version are free too.'],
  ['When do free credits come back?', 'At 1am Nigerian time. You can use them on 5 days each month, then they start again on the 1st. Unused free credits don’t carry over.'],
  ['Can I use my own domain name?', 'Not yet. For now your site gets an address on pagezuri.com.'],
  ['How do I pay?', 'In naira, through Paystack. Packs start at ₦10,000, the credits don’t expire, and there is no subscription.'],
];

export function LandingPage() {
  const { status } = useAuth();
  if (status === 'loading') return <PageLoading fullScreen />;
  if (status === 'signed-in') return <Navigate to="/sites" replace />;
  return <Landing />;
}

function Landing() {
  const navigate = useNavigate();
  const [example, setExample] = useState(EXAMPLES[0]);
  const [changed, setChanged] = useState(false);
  const [idea, setIdea] = useState(readIdea);

  useEffect(() => {
    document.title = 'PageZuri: describe your business, get a website';
    return () => {
      document.title = 'PageZuri';
    };
  }, []);

  const start = (event: FormEvent) => {
    event.preventDefault();
    saveIdea(idea);
    navigate('/create-account');
  };
  const pick = (next: Example) => {
    setExample(next);
    setChanged(false);
  };

  return (
    <div className={css.page}>
      <header className={css.header}>
        <Link to="/" className={css.brand}>
          <Logo />
          PageZuri
        </Link>
        <nav className={css.nav} aria-label="Main">
          <a href="#how" className={css.navExtra}>How it works</a>
          <a href="#pricing" className={css.navExtra}>Pricing</a>
          <Link to="/login">Sign in</Link>
        </nav>
      </header>

      <main>
        <section className={css.hero}>
          <div className={css.pitch}>
            <h1>
              Describe your business. <span>Get a website.</span>
            </h1>
            <p className={css.lead}>Tell PageZuri what you need in plain words. It builds the site while you watch, and changes it when you ask.</p>
            <form className={css.composer} onSubmit={start}>
              <label htmlFor="idea">What would you like to build?</label>
              <textarea
                id="idea"
                rows={3}
                maxLength={4000}
                placeholder="A website for my cleaning business, with prices and a WhatsApp button"
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
              />
              <button type="submit" className={css.primary}>Build my website</button>
            </form>
            <p className={css.note}>5 free credits a day, on 5 days each month. No card needed.</p>
          </div>

          <div className={css.demo}>
            <div className={css.tabs} role="group" aria-label="Example websites">
              <span>Examples</span>
              {EXAMPLES.map((item) => (
                <button key={item.id} type="button" aria-pressed={item === example} onClick={() => pick(item)}>
                  {item.tab}
                </button>
              ))}
            </div>
            <p className={css.bubble}>{example.prompt}</p>
            <MiniSite example={example} changed={changed} />
            <button type="button" className={css.bubbleButton} aria-pressed={changed} onClick={() => setChanged(!changed)}>
              {changed ? 'Go back to the first version' : example.change}
            </button>
          </div>
        </section>

        <section id="how" className={css.section}>
          <h2>From a sentence to a live site</h2>
          <ol className={css.steps}>
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="pricing" className={css.pricing}>
          <div>
            <h2>Start free. Top up when you need to.</h2>
            <p>Get 5 free credits a day, on up to 5 days each month. When you want to build more, credit packs start at ₦10,000. No monthly fee.</p>
          </div>
          <Link to="/create-account" className={css.primary}>Create a free account</Link>
        </section>

        <section className={css.section}>
          <h2>Good to know</h2>
          <dl className={css.questions}>
            {QUESTIONS.map(([question, answer]) => (
              <div key={question}>
                <dt>{question}</dt>
                <dd>{answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className={css.footer}>
        <span>© {new Date().getFullYear()} PageZuri</span>
        <nav className={css.nav} aria-label="Legal">
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/login">Sign in</Link>
        </nav>
      </footer>
    </div>
  );
}

/** A drawing of a finished site. Decorative: the request above it says what it shows. */
function MiniSite({ example, changed }: { example: Example; changed: boolean }) {
  const { site } = example;
  return (
    <div className={css.browser} aria-hidden="true">
      <div className={css.address}>pagezuri.com/s/{site.name.toLowerCase().replace(/[^a-z]+/g, '-')}</div>
      <div key={example.id} className={css.site} data-site={example.id} data-changed={changed}>
        <div className={css.siteTop}>
          <strong>{site.name}</strong>
          <span>{site.menu.join('   ')}</span>
        </div>
        <div className={css.siteHero}>
          <p className={css.siteTitle}>{site.headline}</p>
          <p>{site.intro}</p>
          <span className={css.siteAction}>{site.action}</span>
        </div>
        <div className={css.siteItems}>
          {site.items.map(([name, price]) => (
            <div key={name}>
              <span>{name}</span>
              <b>{price}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
