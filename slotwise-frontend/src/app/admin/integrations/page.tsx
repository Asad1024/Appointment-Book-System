'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageTransition } from '@/components/motion/PageTransition';
import { MessagingSettings } from '@/components/admin/MessagingSettings';
import { GoogleCalendarConnect } from '@/components/provider/GoogleCalendarConnect';
import { OutlookCalendarConnect } from '@/components/provider/OutlookCalendarConnect';
import { Skeleton } from '@/components/ui/skeleton';
import { useStaffSession } from '@/lib/useStaffSession';

export default function AdminIntegrationsPage() {
  const router = useRouter();
  const { loading: sessionLoading, isOrgAdmin } = useStaffSession();

  useEffect(() => {
    if (!sessionLoading && !isOrgAdmin) {
      router.replace('/admin/dashboard');
    }
  }, [sessionLoading, isOrgAdmin, router]);

  if (sessionLoading || !isOrgAdmin) {
    return (
      <PageTransition>
        <div className="-mx-4 -mt-4 sm:-mx-8 sm:-mt-8">
          <div className="mb-4 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 sm:px-5 lg:px-6">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="mt-2 h-4 w-72" />
          </div>
          <div className="space-y-4 px-4 pb-6 sm:px-5 lg:px-6">
            <Skeleton className="h-40 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <div className="-mx-4 -mt-4 sm:-mx-8 sm:-mt-8">
        <div className="mb-4 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          <div className="px-4 py-3 sm:px-5 lg:px-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              Integrations
            </h1>
            <p className="mt-1 text-sm text-text-secondary">
              Connect your calendars and messaging tools.
            </p>
          </div>
        </div>

        <div className="space-y-8 px-4 pb-6 sm:px-5 lg:px-6">
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-text-primary">My calendars</h2>
              <p className="mt-0.5 text-sm text-text-secondary">
                Connect Google Calendar and Microsoft Outlook to see your personal events on the admin
                dashboard.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <GoogleCalendarConnect />
              <OutlookCalendarConnect />
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold text-text-primary">Messaging</h2>
              <p className="mt-0.5 text-sm text-text-secondary">
                Connect tools by category to send emails and messages from your own accounts.
              </p>
            </div>
            <MessagingSettings />
          </section>
        </div>
      </div>
    </PageTransition>
  );
}
