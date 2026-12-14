'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, Link2, Send, Unlink } from 'lucide-react';
import { FaWhatsapp } from 'react-icons/fa6';
import { toast } from 'sonner';
import { apiAuth, ensureCsrf } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody } from '@/components/ui/Card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { PhoneInput } from '@/components/ui/PhoneInput';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { isValidPhoneValue } from '@/lib/phone';
import { cn } from '@/lib/utils';

type MessagingStatus = {
  resend: {
    connected: boolean;
    fromEmail: string | null;
    fromName: string | null;
    apiKeyLast4: string | null;
    connectedAt: string | null;
    fallback: string;
  };
  whatsapp: {
    connected: boolean;
    status?: 'connected' | 'disconnected' | 'paused' | 'errored';
    accountId: string | null;
    displayPhone: string | null;
    connectedAt: string | null;
    canReconnect?: boolean;
    platformReady: boolean;
  };
};

type ResendDomain = {
  id: string;
  name: string;
  status: string;
  verified: boolean;
  region: string | null;
};

type ResendStep = 0 | 1 | 2;

const RESEND_STEPS = ['API key', 'Domains', 'Configuration'] as const;

function ConnectionBadge({
  connected,
  status,
}: {
  connected: boolean;
  status?: 'connected' | 'disconnected' | 'paused' | 'errored';
}) {
  if (connected || status === 'connected') {
    return (
      <Badge variant="success" className="normal-case">
        Connected
      </Badge>
    );
  }
  if (status === 'paused') {
    return (
      <Badge variant="warning" className="normal-case">
        Paused
      </Badge>
    );
  }
  if (status === 'errored') {
    return (
      <Badge variant="danger" className="normal-case">
        Error
      </Badge>
    );
  }
  return (
    <Badge variant="default" className="normal-case">
      Disconnected
    </Badge>
  );
}

function ResendLogo({ className }: { className?: string }) {
  return (
    <span className={`relative inline-flex ${className ?? 'h-6 w-6'}`}>
      <img
        src="/integrations/resend-icon-black.svg"
        alt="Resend"
        className="h-full w-full object-contain dark:hidden"
      />
      <img
        src="/integrations/resend-icon-white.svg"
        alt=""
        className="hidden h-full w-full object-contain dark:block"
        aria-hidden
      />
    </span>
  );
}

function ResendStepIndicator({ current }: { current: ResendStep }) {
  return (
    <nav aria-label="Resend connect progress" className="mb-5">
      <ol className="flex items-start">
        {RESEND_STEPS.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={label} className="relative flex flex-1 flex-col items-center">
              {i > 0 ? (
                <div
                  className={cn(
                    'absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 rounded-full',
                    i <= current ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-700',
                  )}
                  aria-hidden
                />
              ) : null}
              <div
                className={cn(
                  'relative z-10 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-semibold',
                  active && 'border-brand-600 bg-brand-600 text-white',
                  done && !active && 'border-brand-600 bg-brand-600 text-white',
                  !done &&
                    !active &&
                    'border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500',
                )}
                aria-current={active ? 'step' : undefined}
              >
                {done ? <Check className="h-4 w-4" strokeWidth={2.5} /> : i + 1}
              </div>
              <span
                className={cn(
                  'mt-2 text-center text-[11px] font-medium sm:text-xs',
                  active
                    ? 'text-text-primary'
                    : done
                      ? 'text-text-secondary'
                      : 'text-text-muted',
                )}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function domainStatusLabel(status: string) {
  switch (status) {
    case 'verified':
      return 'Verified';
    case 'partially_verified':
      return 'Partially verified';
    case 'pending':
      return 'Pending';
    case 'not_started':
      return 'Not started';
    case 'failed':
      return 'Failed';
    case 'temporary_failure':
      return 'Temporary failure';
    default:
      return status.replace(/_/g, ' ');
  }
}

function IntegrationTile({
  tone,
  connected,
  logo,
  title,
  description,
  badge,
  footnote,
  action,
  onTest,
}: {
  tone: 'resend' | 'whatsapp';
  connected: boolean;
  logo: ReactNode;
  title: string;
  description: string;
  badge: ReactNode;
  footnote?: ReactNode;
  action: ReactNode;
  onTest?: () => void;
}) {
  const isResend = tone === 'resend';

  return (
    <Card className="border-slate-200 dark:border-slate-800">
      <CardBody className="flex h-full flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div
            className={cn(
              'flex h-12 w-12 items-center justify-center rounded-xl border',
              isResend
                ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                : 'border-[#25D366]/25 bg-[#25D366]/10',
            )}
          >
            {logo}
          </div>
          <div className="flex items-center gap-1.5">
            {badge}
            {connected && onTest ? (
              <button
                type="button"
                onClick={onTest}
                title="Send test"
                aria-label="Send test"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-slate-100 hover:text-text-primary dark:hover:bg-slate-800"
              >
                <Send className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-lg font-semibold text-text-primary">{title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">{description}</p>
          {footnote ? <div className="mt-2">{footnote}</div> : null}
        </div>
        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">{action}</div>
      </CardBody>
    </Card>
  );
}

export function MessagingSettings() {
  const [status, setStatus] = useState<MessagingStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [resendModalOpen, setResendModalOpen] = useState(false);
  const [resendStep, setResendStep] = useState<ResendStep>(0);
  const [apiKey, setApiKey] = useState('');
  const [domains, setDomains] = useState<ResendDomain[]>([]);
  const [selectedDomainId, setSelectedDomainId] = useState<string | null>(null);
  const [fromLocalPart, setFromLocalPart] = useState('bookings');
  const [fromName, setFromName] = useState('');
  const [verifyingResend, setVerifyingResend] = useState(false);
  const [savingResend, setSavingResend] = useState(false);
  const [disconnectingResend, setDisconnectingResend] = useState(false);
  const [connectingWhatsApp, setConnectingWhatsApp] = useState(false);
  const [disconnectingWhatsApp, setDisconnectingWhatsApp] = useState(false);
  const [testEmailOpen, setTestEmailOpen] = useState(false);
  const [testWhatsAppOpen, setTestWhatsAppOpen] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [testEmailSubject, setTestEmailSubject] = useState('Slotwise test email');
  const [testEmailMessage, setTestEmailMessage] = useState(
    'This is a test email from your Slotwise Resend integration. If you received this, email sending is working.',
  );
  const [testWhatsAppTo, setTestWhatsAppTo] = useState<string | undefined>();
  const [testWhatsAppMessage, setTestWhatsAppMessage] = useState(
    'This is a test message from your Slotwise WhatsApp integration. If you received this, messaging is working.',
  );
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [sendingTestWhatsApp, setSendingTestWhatsApp] = useState(false);

  const selectedDomain = useMemo(
    () => domains.find((d) => d.id === selectedDomainId) ?? null,
    [domains, selectedDomainId],
  );
  const verifiedDomains = useMemo(() => domains.filter((d) => d.verified), [domains]);
  const fromEmail = selectedDomain
    ? `${fromLocalPart.trim().toLowerCase()}@${selectedDomain.name}`
    : '';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setStatus(await apiAuth<MessagingStatus>('/settings/messaging'));
    } catch {
      setStatus(null);
      toast.error('Could not load messaging settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('whatsapp');
    if (result === 'connected') {
      toast.success('WhatsApp connected');
      void load();
    } else if (result === 'error') {
      toast.error('Could not connect WhatsApp. Try again.');
    }
    if (result) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [load]);

  function resetResendWizard() {
    setResendStep(0);
    setApiKey('');
    setDomains([]);
    setSelectedDomainId(null);
    setFromLocalPart('bookings');
    setFromName('');
  }

  function openResendModal() {
    resetResendWizard();
    setResendModalOpen(true);
  }

  function handleResendModalChange(open: boolean) {
    setResendModalOpen(open);
    if (!open) resetResendWizard();
  }

  async function verifyApiKey() {
    setVerifyingResend(true);
    try {
      await ensureCsrf();
      const result = await apiAuth<{
        valid: boolean;
        domains: ResendDomain[];
        verifiedDomains: ResendDomain[];
      }>('/settings/messaging/resend/verify', {
        method: 'POST',
        body: JSON.stringify({ apiKey }),
      });
      setDomains(result.domains);
      const firstVerified = result.verifiedDomains[0] ?? null;
      setSelectedDomainId(firstVerified?.id ?? null);
      setResendStep(1);
      if (result.verifiedDomains.length === 0) {
        toast.message('API key verified', {
          description: 'No verified domains yet. Verify a domain in Resend, then continue.',
        });
      } else {
        toast.success('API key verified');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not verify Resend API key');
    } finally {
      setVerifyingResend(false);
    }
  }

  async function connectResend() {
    if (!selectedDomain || !fromLocalPart.trim()) return;
    setSavingResend(true);
    try {
      await ensureCsrf();
      const next = await apiAuth<MessagingStatus>('/settings/messaging/resend', {
        method: 'PUT',
        body: JSON.stringify({
          apiKey,
          fromEmail,
          fromName: fromName.trim() || null,
        }),
      });
      setStatus(next);
      setResendModalOpen(false);
      resetResendWizard();
      toast.success('Resend connected');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not connect Resend');
    } finally {
      setSavingResend(false);
    }
  }

  async function disconnectResend() {
    setDisconnectingResend(true);
    try {
      await ensureCsrf();
      setStatus(await apiAuth<MessagingStatus>('/settings/messaging/resend', { method: 'DELETE' }));
      toast.success('Resend disconnected — emails will use platform SMTP');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Disconnect failed');
    } finally {
      setDisconnectingResend(false);
    }
  }

  async function connectWhatsApp() {
    setConnectingWhatsApp(true);
    try {
      await ensureCsrf();
      const { url } = await apiAuth<{ url: string }>('/settings/messaging/whatsapp/connect', {
        method: 'POST',
      });
      window.location.href = url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not start WhatsApp connection');
      setConnectingWhatsApp(false);
    }
  }

  async function disconnectWhatsApp() {
    setDisconnectingWhatsApp(true);
    try {
      await ensureCsrf();
      setStatus(
        await apiAuth<MessagingStatus>('/settings/messaging/whatsapp', { method: 'DELETE' }),
      );
      toast.success('WhatsApp disconnected');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Disconnect failed');
    } finally {
      setDisconnectingWhatsApp(false);
    }
  }

  function openTestEmailModal() {
    setTestEmailTo('');
    setTestEmailSubject('Slotwise test email');
    setTestEmailMessage(
      'This is a test email from your Slotwise Resend integration. If you received this, email sending is working.',
    );
    setTestEmailOpen(true);
  }

  function openTestWhatsAppModal() {
    setTestWhatsAppTo(undefined);
    setTestWhatsAppMessage(
      'This is a test message from your Slotwise WhatsApp integration. If you received this, messaging is working.',
    );
    setTestWhatsAppOpen(true);
  }

  async function sendTestEmail() {
    setSendingTestEmail(true);
    try {
      await ensureCsrf();
      await apiAuth('/settings/messaging/resend/test', {
        method: 'POST',
        body: JSON.stringify({
          to: testEmailTo,
          subject: testEmailSubject,
          message: testEmailMessage,
        }),
      });
      setTestEmailOpen(false);
      toast.success('Test email sent');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send test email');
    } finally {
      setSendingTestEmail(false);
    }
  }

  async function sendTestWhatsApp() {
    if (!isValidPhoneValue(testWhatsAppTo)) {
      toast.error('Enter a valid phone number');
      return;
    }
    setSendingTestWhatsApp(true);
    try {
      await ensureCsrf();
      await apiAuth('/settings/messaging/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify({
          to: testWhatsAppTo,
          message: testWhatsAppMessage,
        }),
      });
      setTestWhatsAppOpen(false);
      toast.success('Test WhatsApp message sent');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not send test message');
    } finally {
      setSendingTestWhatsApp(false);
    }
  }

  if (loading && !status) {
    return (
      <div className="space-y-8">
        <div className="space-y-3">
          <Skeleton className="h-4 w-20" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-52 w-full rounded-2xl" />
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Skeleton className="h-52 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const resendConnected = Boolean(status?.resend.connected);
  const whatsappConnected = Boolean(status?.whatsapp.connected);
  const whatsappStatus = status?.whatsapp.status;
  const whatsappCanReconnect = Boolean(status?.whatsapp.canReconnect);

  function whatsappDescription() {
    if (whatsappConnected) {
      return 'WhatsApp is connected. Appointment and waitlist messages send from this account.';
    }
    if (whatsappStatus === 'paused') {
      return 'This WhatsApp account is paused on Unipile. Messages will not send until it is active again.';
    }
    if (whatsappStatus === 'errored') {
      return 'Unipile reported an error with this WhatsApp account. Try reconnecting.';
    }
    if (whatsappCanReconnect) {
      return 'This WhatsApp account was disconnected on Unipile. Reconnect to resume sending.';
    }
    return 'WhatsApp messages will not send until you link an account.';
  }

  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">
          Email
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <IntegrationTile
            tone="resend"
            connected={resendConnected}
            logo={<ResendLogo className="h-6 w-6" />}
            title="Resend"
            description={
              resendConnected
                ? `Sending from ${status?.resend.fromEmail}.`
                : status?.resend.fallback ??
                  'Connect Resend to send org emails from your domain.'
            }
            badge={<ConnectionBadge connected={resendConnected} />}
            onTest={resendConnected ? openTestEmailModal : undefined}
            action={
              resendConnected ? (
                <Button
                  variant="danger"
                  size="sm"
                  className="w-full"
                  loading={disconnectingResend}
                  onClick={() => void disconnectResend()}
                >
                  <Unlink className="mr-2 h-4 w-4" />
                  Disconnect
                </Button>
              ) : (
                <Button size="sm" className="w-full" onClick={openResendModal}>
                  <Link2 className="mr-2 h-4 w-4" />
                  Connect Resend
                </Button>
              )
            }
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">
          Messaging
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <IntegrationTile
            tone="whatsapp"
            connected={whatsappConnected}
            logo={<FaWhatsapp className="h-6 w-6 text-[#25D366]" aria-hidden />}
            title="WhatsApp"
            description={whatsappDescription()}
            badge={
              <ConnectionBadge connected={whatsappConnected} status={whatsappStatus} />
            }
            onTest={whatsappConnected ? openTestWhatsAppModal : undefined}
            footnote={
              !status?.whatsapp.platformReady && !whatsappConnected ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Platform Unipile credentials are missing — ask your platform admin to set
                  UNIPILE_API_KEY and UNIPILE_API_URL.
                </p>
              ) : null
            }
            action={
              whatsappConnected ? (
                <Button
                  variant="danger"
                  size="sm"
                  className="w-full"
                  loading={disconnectingWhatsApp}
                  onClick={() => void disconnectWhatsApp()}
                >
                  <Unlink className="mr-2 h-4 w-4" />
                  Disconnect
                </Button>
              ) : (
                <Button
                  size="sm"
                  className="w-full"
                  loading={connectingWhatsApp}
                  disabled={!status?.whatsapp.platformReady}
                  onClick={() => void connectWhatsApp()}
                >
                  <Link2 className="mr-2 h-4 w-4" />
                  {whatsappCanReconnect ? 'Reconnect WhatsApp' : 'Connect WhatsApp'}
                </Button>
              )
            }
          />
        </div>
      </section>

      <Dialog open={resendModalOpen} onOpenChange={handleResendModalChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <div className="mb-1 flex items-center gap-3 pr-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900">
                <ResendLogo className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle>Connect Resend</DialogTitle>
                <DialogDescription>
                  {resendStep === 0
                    ? 'Enter your Resend API key to verify the connection.'
                    : resendStep === 1
                      ? 'Choose a verified domain to send from.'
                      : 'Set the from address and display name.'}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <ResendStepIndicator current={resendStep} />

          {resendStep === 0 ? (
            <div className="space-y-2 py-1">
              <Label htmlFor="resend-api-key">API key</Label>
              <Input
                id="resend-api-key"
                type="password"
                autoComplete="off"
                placeholder="re_..."
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && apiKey.trim()) void verifyApiKey();
                }}
              />
              <p className="text-xs text-text-muted">
                Create an API key in the Resend dashboard, then paste it here.
              </p>
            </div>
          ) : null}

          {resendStep === 1 ? (
            <div className="space-y-3 py-1">
              {domains.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-text-secondary dark:border-slate-700 dark:bg-slate-900/50">
                  No domains found on this Resend account. Add and verify a domain in Resend, then
                  go back and verify again.
                </div>
              ) : (
                <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {domains.map((domain) => {
                    const selected = domain.id === selectedDomainId;
                    return (
                      <li key={domain.id}>
                        <button
                          type="button"
                          disabled={!domain.verified}
                          onClick={() => setSelectedDomainId(domain.id)}
                          className={cn(
                            'flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition-colors',
                            domain.verified
                              ? selected
                                ? 'border-brand-500 bg-brand-50 dark:border-brand-500 dark:bg-brand-950/40'
                                : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900'
                              : 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60 dark:border-slate-800 dark:bg-slate-950',
                          )}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-text-primary">{domain.name}</p>
                            <p className="mt-0.5 text-xs text-text-muted">
                              {domain.region ? `${domain.region} · ` : ''}
                              {domainStatusLabel(domain.status)}
                            </p>
                          </div>
                          <Badge
                            variant={domain.verified ? 'success' : 'default'}
                            className="shrink-0 normal-case"
                          >
                            {domain.verified ? 'Verified' : domainStatusLabel(domain.status)}
                          </Badge>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {verifiedDomains.length === 0 && domains.length > 0 ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Verify at least one domain in Resend before continuing.
                </p>
              ) : null}
            </div>
          ) : null}

          {resendStep === 2 && selectedDomain ? (
            <div className="grid gap-4 py-1">
              <div className="space-y-2">
                <Label htmlFor="resend-from-local">From email</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="resend-from-local"
                    placeholder="bookings"
                    value={fromLocalPart}
                    onChange={(e) => setFromLocalPart(e.target.value.replace(/[@\s]/g, ''))}
                    className="min-w-0 flex-1"
                  />
                  <span className="shrink-0 text-sm text-text-secondary">
                    @{selectedDomain.name}
                  </span>
                </div>
                <p className="text-xs text-text-muted">
                  Emails will send as <span className="font-medium text-text-primary">{fromEmail}</span>
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="resend-from-name">From name (optional)</Label>
                <Input
                  id="resend-from-name"
                  placeholder="Your clinic"
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <DialogFooter className="gap-2 sm:justify-between">
            <div>
              {resendStep > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => setResendStep((s) => (s === 0 ? 0 : ((s - 1) as ResendStep)))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Back
                </Button>
              ) : (
                <Button variant="outline" onClick={() => handleResendModalChange(false)}>
                  Cancel
                </Button>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              {resendStep === 0 ? (
                <Button
                  loading={verifyingResend}
                  disabled={!apiKey.trim()}
                  onClick={() => void verifyApiKey()}
                >
                  Verify & continue
                </Button>
              ) : null}
              {resendStep === 1 ? (
                <Button
                  disabled={!selectedDomain}
                  onClick={() => setResendStep(2)}
                >
                  Continue
                </Button>
              ) : null}
              {resendStep === 2 ? (
                <Button
                  loading={savingResend}
                  disabled={!fromLocalPart.trim() || !selectedDomain}
                  onClick={() => void connectResend()}
                >
                  <Link2 className="mr-2 h-4 w-4" />
                  Connect
                </Button>
              ) : null}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={testEmailOpen} onOpenChange={setTestEmailOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-1 flex items-center gap-3 pr-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-900">
                <ResendLogo className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle>Send test email</DialogTitle>
                <DialogDescription>
                  Compose a message to verify your Resend connection.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="grid gap-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="test-email-to">To</Label>
              <Input
                id="test-email-to"
                type="email"
                placeholder="you@example.com"
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="test-email-subject">Subject</Label>
              <Input
                id="test-email-subject"
                value={testEmailSubject}
                onChange={(e) => setTestEmailSubject(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="test-email-message">Message</Label>
              <Textarea
                id="test-email-message"
                rows={4}
                value={testEmailMessage}
                onChange={(e) => setTestEmailMessage(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestEmailOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={sendingTestEmail}
              disabled={!testEmailTo.trim().includes('@') || !testEmailMessage.trim()}
              onClick={() => void sendTestEmail()}
            >
              <Send className="mr-2 h-4 w-4" />
              Send test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={testWhatsAppOpen} onOpenChange={setTestWhatsAppOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mb-1 flex items-center gap-3 pr-6">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#25D366]/25 bg-[#25D366]/10">
                <FaWhatsapp className="h-5 w-5 text-[#25D366]" aria-hidden />
              </div>
              <div>
                <DialogTitle>Send test WhatsApp</DialogTitle>
                <DialogDescription>
                  Compose a message to verify your WhatsApp connection.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <div className="grid gap-4 py-1">
            <div className="space-y-2">
              <Label htmlFor="test-whatsapp-to">To</Label>
              <PhoneInput
                id="test-whatsapp-to"
                value={testWhatsAppTo}
                onChange={setTestWhatsAppTo}
                placeholder="Recipient phone number"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="test-whatsapp-message">Message</Label>
              <Textarea
                id="test-whatsapp-message"
                rows={4}
                value={testWhatsAppMessage}
                onChange={(e) => setTestWhatsAppMessage(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestWhatsAppOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={sendingTestWhatsApp}
              disabled={!isValidPhoneValue(testWhatsAppTo) || !testWhatsAppMessage.trim()}
              onClick={() => void sendTestWhatsApp()}
            >
              <Send className="mr-2 h-4 w-4" />
              Send test
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
