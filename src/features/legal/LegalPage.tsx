import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/Logo';
import { DETAILS, isDraft, isMissing } from './details';
import css from './legal.module.css';

/** One of the business's details, highlighted while it is still missing. */
export function Detail({ name }: { name: keyof typeof DETAILS }) {
  const value = DETAILS[name];
  if (isMissing(value)) return <mark>{value}</mark>;
  return name === 'email' ? <a href={`mailto:${value}`}>{value}</a> : <>{value}</>;
}

export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · PageZuri`;
    window.scrollTo(0, 0);
    return () => {
      document.title = 'PageZuri';
    };
  }, [title]);

  return (
    <div className={css.page}>
      <header className={css.bar}>
        <Link to="/">
          <Logo size={28} />
          PageZuri
        </Link>
        <nav aria-label="Legal">
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
        </nav>
      </header>
      <main className={css.text}>
        {isDraft && (
          <p className={css.draft} role="note">
            Draft, not yet in force. The highlighted details still need to be filled in.
          </p>
        )}
        <h1>{title}</h1>
        <p className={css.updated}>
          Last updated: <Detail name="updated" />
        </p>
        <p>{intro}</p>
        {children}
      </main>
    </div>
  );
}
