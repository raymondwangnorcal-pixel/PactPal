import { Suspense } from 'react';
import CreatePactScreen from '@/components/create-pact/CreatePactScreen';

export const metadata = { title: 'Create a Pact · PactPal' };

export default function CreatePactPage() {
  // useSearchParams (demo options) needs a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <CreatePactScreen />
    </Suspense>
  );
}
