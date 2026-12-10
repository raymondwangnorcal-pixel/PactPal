import Link from 'next/link';
import BottomNav from './BottomNav';

/** Stand-in for screens other teammates own. Replace the page that uses it. */
export default function PlaceholderScreen({ title, tab, owner }) {
  return (
    <div className="screen">
      <header className="screen-header">
        <h1 className="screen-title">{title}</h1>
      </header>
      <main className="card state-card">
        <h2 className="card-title">{title} isn&apos;t built here yet</h2>
        <p className="helper">{owner} owns this screen. This page is a placeholder so the tab bar works.</p>
        <Link className="button button-primary" href="/pacts/new">Create a Pact</Link>
      </main>
      <BottomNav active={tab} />
    </div>
  );
}
