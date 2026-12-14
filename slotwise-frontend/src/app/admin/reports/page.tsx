'use client';

import { ReportsDashboard } from '@/components/admin/reports/ReportsDashboard';
import { useAdminLocation } from '@/lib/admin-location-context';

export default function AdminReportsPage() {
  const { locationId } = useAdminLocation();
  return <ReportsDashboard mode="admin" locationId={locationId} />;
}
