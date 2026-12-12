import { Suspense } from 'react';
import CheckInScreen from '@/components/check-in/CheckInScreen';

export const metadata = { title: 'Check in · PactPal' };

export default function CheckInPage() {
  // useSearchParams (demo options) needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <CheckInScreen />
    </Suspense>
  );
}
