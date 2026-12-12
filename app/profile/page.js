import { Suspense } from 'react';
import ProfileScreen, { ProfileShell } from '@/components/profile/ProfileScreen';
import '../dashboard.css';

export const metadata = { title: 'Profile · PactPal' };

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfileShell loading />}>
      <ProfileScreen />
    </Suspense>
  );
}
