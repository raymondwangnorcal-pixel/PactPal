import { Suspense } from 'react';
import HomeScreen, { HomeShell } from '@/components/home/HomeScreen';
import './dashboard.css';

export const metadata = { title: 'Home · PactPal' };

export default function HomePage() {
  return (
    <Suspense fallback={<HomeShell loading />}>
      <HomeScreen />
    </Suspense>
  );
}
