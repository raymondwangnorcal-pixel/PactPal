'use client';

import Link from 'next/link';
import Image from 'next/image';
import { CalendarPlusIcon, ChatIcon, CheckCircleIcon, HomeIcon, UserCircleIcon } from './icons';

export const TABS = [
  { key: 'home', href: '/', label: 'Home', Icon: HomeIcon },
  { key: 'new-pact', href: '/pacts/new', label: 'New Pact', Icon: CalendarPlusIcon },
  { key: 'chat', href: '/chat', label: 'Chat', Icon: ChatIcon },
  { key: 'check-in', href: '/check-in', label: 'Check-in', Icon: CheckCircleIcon },
  { key: 'profile', href: '/profile', label: 'Profile', Icon: UserCircleIcon },
];

/**
 * Shared tab bar. `onNavigate(href, event)` runs before a tab opens; a screen
 * with unsaved work can call event.preventDefault() and ask first.
 */
export default function BottomNav({ active, onNavigate = undefined, iconSources = null, iconFolder = null, demo = false }) {
  return (
    <nav className="bottom-nav" aria-label="Main">
      <ul>
        {TABS.map(({ key, href, label, Icon }) => {
          const isActive = key === active;
          const destination = demo ? `${href}?demo=1` : href;
          const icon = iconSources?.[key] ?? (iconFolder ? `${iconFolder}/${key}.svg` : null);
          return (
            <li key={key}>
              <Link
                href={destination}
                className={isActive ? 'tab is-active' : 'tab'}
                aria-current={isActive ? 'page' : undefined}
                onClick={(event) => {
                  if (isActive) {
                    event.preventDefault();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  onNavigate?.(destination, event);
                }}
              >
                {icon
                  ? <Image src={icon} alt="" width={22} height={22} unoptimized />
                  : <Icon />}
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
