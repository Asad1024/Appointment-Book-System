'use client';

import { ReportsDashboard } from '@/components/admin/reports/ReportsDashboard';
import { useProviderSession } from '@/lib/useProviderSession';
import { Skeleton } from '@/components/ui/skeleton';

export default function ProviderReportsPage() {
  const { providerId, loading } = useProviderSession({ redirectToLogin: false });

  if (loading || !providerId) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    );
  }

  return <ReportsDashboard mode="provider" lockedProviderId={providerId} />;
}
