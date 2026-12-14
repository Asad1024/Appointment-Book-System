'use client';

import { ProviderBookAppointmentHeadingButton } from '@/components/appointments/ProviderBookAppointmentHeadingButton';
import { PageTransition } from '@/components/motion/PageTransition';
import { GoogleCalendarConnect } from '@/components/provider/GoogleCalendarConnect';
import { OutlookCalendarConnect } from '@/components/provider/OutlookCalendarConnect';

export default function ProviderIntegrationsPage() {
  return (
    <PageTransition>
      <div className="-mx-4 -mt-4 sm:-mx-8 sm:-mt-8">
        <div className="mb-4 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-6">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                Integrations
              </h1>
              <p className="mt-1 text-sm text-text-secondary">
                Connect external tools to keep your schedule in sync
              </p>
            </div>
            <ProviderBookAppointmentHeadingButton />
          </div>
        </div>

        <div className="space-y-4 px-4 pb-6 sm:px-5 lg:px-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <GoogleCalendarConnect />
            <OutlookCalendarConnect />
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
