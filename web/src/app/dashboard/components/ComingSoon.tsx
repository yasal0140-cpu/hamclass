'use client';

import fa from '../../../locales/fa';
import { EmptyState } from '../../../components/StatusStates';

type ComingSoonProps = {
  section: string;
};

export default function ComingSoon({ section }: ComingSoonProps) {
  return (
    <main className="min-h-screen bg-background p-4">
      <div className="mx-auto max-w-md text-center">
        <EmptyState
          title={fa.comingSoon}
          description={fa.dashboardEmptyDescription}
        />
      </div>
    </main>
  );
}
