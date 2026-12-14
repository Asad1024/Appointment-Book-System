'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Link2, Unlink } from 'lucide-react';
import { PiMicrosoftOutlookLogoFill } from 'react-icons/pi';
import { toast } from 'sonner';
import { apiAuth } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

type Status = {
  connected: boolean;
  calendarType: string | null;
  connectedAt: string | null;
};

export function OutlookCalendarConnect() {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await apiAuth<Status>('/integrations/microsoft/status'));
    } catch {
      setStatus({ connected: false, calendarType: null, connectedAt: null });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('ms_calendar');
    if (result === 'connected') {
      toast.success('Microsoft Outlook connected');
      void load();
    } else if (result === 'error') {
      toast.error('Could not connect Microsoft Outlook. Try again.');
    }
    if (result) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [load]);

  async function connect() {
    try {
      const { url } = await apiAuth<{ url: string }>('/integrations/microsoft/connect');
      window.location.href = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start Microsoft Outlook connect');
    }
  }

  async function disconnect() {
    setDisconnecting(true);
    try {
      await apiAuth('/integrations/microsoft/disconnect', { method: 'DELETE' });
      toast.success('Microsoft Outlook disconnected');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Disconnect failed');
    } finally {
      setDisconnecting(false);
    }
  }

  const connected = Boolean(status?.connected);

  return (
    <Card
      className={cn(
        'h-full overflow-hidden border-teal-200/80 dark:border-teal-900/50',
        connected && 'ring-1 ring-teal-200/70 dark:ring-teal-900/40',
      )}
    >
      <CardBody className="flex h-full flex-col p-5 sm:p-6">
        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white p-2.5 shadow-sm ring-1 ring-teal-200 dark:bg-slate-900 dark:ring-teal-900/50">
          <PiMicrosoftOutlookLogoFill className="h-8 w-8 text-[#0078D4]" aria-hidden />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <p className="font-semibold text-text-primary">Microsoft Outlook</p>
          {loading ? null : connected ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Connected
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Not connected
            </span>
          )}
        </div>

        <p className="mt-2 flex-1 text-sm text-text-secondary">
          {loading
            ? 'Checking connection…'
            : connected
              ? 'Slotwise bookings sync to Microsoft Outlook, and Outlook events appear on your calendar.'
              : 'Connect Microsoft Outlook (Microsoft 365) to sync bookings both ways.'}
        </p>

        <div className="mt-5">
          {loading ? null : connected ? (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              loading={disconnecting}
              onClick={() => void disconnect()}
            >
              <Unlink className="mr-2 h-4 w-4" />
              Disconnect
            </Button>
          ) : (
            <Button
              size="sm"
              className="w-full bg-[#0078D4] hover:bg-[#106EBE]"
              onClick={() => void connect()}
            >
              <Link2 className="mr-2 h-4 w-4" />
              Connect Microsoft Outlook
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
