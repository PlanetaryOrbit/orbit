"use client";

import { IconLoader2, IconSend } from "@tabler/icons-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { toast } from "react-hot-toast";

import { inputClass, labelClass } from "./fieldStyles";
import MailboxSettings from "./MailboxSettings";

export interface EmailSettingsHandle {
  save: () => Promise<boolean>;
  isSaving: () => boolean;
}

interface EmailSettingsProps {
  triggerToast?: typeof toast;
  onLockedChange?: (locked: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

type EmailConfigResponse = {
  success: boolean;
  envFallback?: boolean;
  envProvider?: string;
  envManaged?: boolean;
  provider?: string;
  from?: string;
  postboundKey?: string;
  smtpHost?: string;
  smtpPort?: string;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  userDomain?: string;
  webhookSecret?: string;
  envMailboxDomain?: boolean;
  envMailboxWebhookSecret?: boolean;
  activeProvider?: string;
  activeSource?: string;
  error?: string;
};

const EmailSettings = forwardRef<EmailSettingsHandle, EmailSettingsProps>(
  ({ triggerToast = toast, onDirtyChange, onLockedChange }, ref) => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);

    const [envFallback, setEnvFallback] = useState(false);
    const [envProvider, setEnvProvider] = useState("");
    const [envManaged, setEnvManaged] = useState(false);
    const [envMailboxDomain, setEnvMailboxDomain] = useState(false);
    const [envMailboxWebhookSecret, setEnvMailboxWebhookSecret] = useState(false);
    const [provider, setProvider] = useState("");
    const [from, setFrom] = useState("");
    const [postboundKey, setPostboundKey] = useState("");
    const [smtpHost, setSmtpHost] = useState("");
    const [smtpPort, setSmtpPort] = useState("");
    const [smtpSecure, setSmtpSecure] = useState(false);
    const [smtpUser, setSmtpUser] = useState("");
    const [smtpPass, setSmtpPass] = useState("");
    const [userDomain, setUserDomain] = useState("");
    const [webhookSecret, setWebhookSecret] = useState("");
    const [testTo, setTestTo] = useState("");

    // Snapshot of last-saved values, used for dirty detection.
    const savedRef = useRef({
      provider: "",
      from: "",
      postboundKey: "",
      smtpHost: "",
      smtpPort: "",
      smtpSecure: false,
      smtpUser: "",
      smtpPass: "",
      userDomain: "",
      webhookSecret: "",
    });

    const computeDirty = useCallback(
      () =>
        provider !== savedRef.current.provider ||
        from !== savedRef.current.from ||
        postboundKey !== savedRef.current.postboundKey ||
        smtpHost !== savedRef.current.smtpHost ||
        smtpPort !== savedRef.current.smtpPort ||
        smtpSecure !== savedRef.current.smtpSecure ||
        smtpUser !== savedRef.current.smtpUser ||
        smtpPass !== savedRef.current.smtpPass ||
        userDomain !== savedRef.current.userDomain ||
        webhookSecret !== savedRef.current.webhookSecret,
      [
        provider,
        from,
        postboundKey,
        smtpHost,
        smtpPort,
        smtpSecure,
        smtpUser,
        smtpPass,
        userDomain,
        webhookSecret,
      ],
    );

    // Notify parent of dirty-state changes.
    useEffect(() => {
      onDirtyChange?.(computeDirty());
    }, [computeDirty, onDirtyChange]);

    const applyConfig = (data: EmailConfigResponse) => {
      setEnvFallback(Boolean(data.envFallback));
      setEnvProvider(data.envProvider ?? "");
      setEnvManaged(Boolean(data.envManaged));
      setEnvMailboxDomain(Boolean(data.envMailboxDomain));
      setEnvMailboxWebhookSecret(Boolean(data.envMailboxWebhookSecret));
      setProvider(data.provider ?? "");
      setFrom(data.from ?? "");
      setPostboundKey(data.postboundKey ?? "");
      setSmtpHost(data.smtpHost ?? "");
      setSmtpPort(data.smtpPort ?? "");
      setSmtpSecure(Boolean(data.smtpSecure));
      setSmtpUser(data.smtpUser ?? "");
      setSmtpPass(data.smtpPass ?? "");
      setUserDomain(data.userDomain ?? "");
      setWebhookSecret(data.webhookSecret ?? "");
      savedRef.current = {
        provider: data.provider ?? "",
        from: data.from ?? "",
        postboundKey: data.postboundKey ?? "",
        smtpHost: data.smtpHost ?? "",
        smtpPort: data.smtpPort ?? "",
        smtpSecure: Boolean(data.smtpSecure),
        smtpUser: data.smtpUser ?? "",
        smtpPass: data.smtpPass ?? "",
        userDomain: data.userDomain ?? "",
        webhookSecret: data.webhookSecret ?? "",
      };
    };

    const load = useCallback(async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/admin/email-config");
        const data = (await response.json()) as EmailConfigResponse;
        if (!response.ok)
          throw new Error(data.error || "Failed to load email settings");
        console.log(data);
        applyConfig(data);
      } catch (error) {
        triggerToast.error(
          error instanceof Error
            ? error.message
            : "Failed to load email settings",
        );
      } finally {
        setLoading(false);
      }
    }, [triggerToast]);

    useEffect(() => {
      void load();
    }, [load]);

    useEffect(() => {
      onLockedChange?.(envManaged && envMailboxDomain && envMailboxWebhookSecret);
    }, [envManaged, envMailboxDomain, envMailboxWebhookSecret, onLockedChange]);

    const save = useCallback(async (): Promise<boolean> => {
      if (envManaged && envMailboxDomain && envMailboxWebhookSecret) return true;
      setSaving(true);
      try {
        const response = await fetch("/api/admin/email-config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            envManaged
              ? { userDomain, webhookSecret, mailboxOnly: true }
              : {
                  provider,
                  from,
                  postboundKey,
                  smtpHost,
                  smtpPort,
                  smtpSecure,
                  smtpUser,
                  smtpPass,
                  userDomain,
                  webhookSecret,
                },
          ),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to save");
        triggerToast.success("Email settings saved");
        await load();
        return true;
      } catch (error) {
        triggerToast.error(
          error instanceof Error ? error.message : "Failed to save",
        );
        return false;
      } finally {
        setSaving(false);
      }
    }, [
      envManaged,
      envMailboxDomain,
      envMailboxWebhookSecret,
      provider,
      from,
      postboundKey,
      smtpHost,
      smtpPort,
      smtpSecure,
      smtpUser,
      smtpPass,
      userDomain,
      webhookSecret,
      load,
      triggerToast,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        save,
        isSaving: () => saving,
      }),
      [save, saving],
    );

    const handleTest = async () => {
      setTesting(true);
      try {
        const response = await fetch("/api/admin/email-test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ to: testTo.trim() || undefined }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Test failed");
        triggerToast.success(`Test email sent via ${data.provider}`);
      } catch (error) {
        triggerToast.error(
          error instanceof Error ? error.message : "Test failed",
        );
      } finally {
        setTesting(false);
      }
    };

    const savedKey = postboundKey === "••••••••";
    const savedPass = smtpPass === "••••••••";
    const locked = loading || envManaged;

    return (
      <div className="space-y-5">
        {envManaged ? (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
            <p className="text-sm font-semibold text-primary">
              🔒 Using Environment Variables
            </p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Email delivery is configured via environment variables. Remove
              them to manage email here.
            </p>
          </div>
        ) : envFallback ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            No provider is saved here yet, so mail is currently falling back to
            environment variables{envProvider ? ` (${envProvider})` : ""}.
            Saving a provider below overrides that fallback.
          </div>
        ) : null}

        <div>
          <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
            Email delivery
          </h4>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Send password resets, sign-in alerts, leave-of-absence updates and
            rank changes from your own domain.
          </p>
        </div>

        <div>
          <label className={labelClass}>Provider</label>
          <select
            value={provider}
            onChange={(event) => setProvider(event.target.value)}
            disabled={locked}
            className={inputClass}
          >
            <option value="">Disabled</option>
            <option value="postbound">Postbound</option>
            <option value="smtp">SMTP</option>
          </select>
          {!provider ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              No mail will be delivered. In development, messages are printed to
              the server console instead.
            </p>
          ) : null}
        </div>

        {provider ? (
          <div>
            <label className={labelClass}>Sender address</label>
            <input
              type="text"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              placeholder="Orbit <no-reply@your-domain.com>"
              disabled={locked}
              className={inputClass}
            />
            <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              The domain must be verified with your provider.
            </p>
          </div>
        ) : null}

        {provider === "postbound" ? (
          <div>
            <label className={labelClass}>Postbound API key</label>
            <input
              type="password"
              value={postboundKey}
              onChange={(event) => setPostboundKey(event.target.value)}
              autoComplete="off"
              placeholder={savedKey ? "Saved — type to replace" : "pb_…"}
              disabled={locked}
              className={inputClass}
            />
            {savedKey ? (
              <p className="mt-1.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                A key is stored. Leave it as-is to keep it, or type a new one to
                rotate.
              </p>
            ) : null}
          </div>
        ) : null}

        {provider === "smtp" ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>SMTP host</label>
                <input
                  type="text"
                  value={smtpHost}
                  onChange={(event) => setSmtpHost(event.target.value)}
                  placeholder="smtp.example.com"
                  disabled={locked}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Port</label>
                <input
                  type="number"
                  value={smtpPort}
                  onChange={(event) => setSmtpPort(event.target.value)}
                  placeholder="587"
                  disabled={locked}
                  className={inputClass}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={smtpSecure}
                onChange={(event) => setSmtpSecure(event.target.checked)}
                disabled={locked}
                className="h-4 w-4 rounded border-zinc-300 text-primary focus:ring-primary/40 dark:border-zinc-600"
              />
              Use TLS on connect (port 465)
            </label>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className={labelClass}>Username</label>
                <input
                  type="text"
                  value={smtpUser}
                  onChange={(event) => setSmtpUser(event.target.value)}
                  autoComplete="off"
                  placeholder="Optional"
                  disabled={locked}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Password</label>
                <input
                  type="password"
                  value={smtpPass}
                  onChange={(event) => setSmtpPass(event.target.value)}
                  autoComplete="off"
                  placeholder={
                    savedPass ? "Saved — type to replace" : "Optional"
                  }
                  disabled={locked}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        ) : null}

        {provider === "postbound" ||
        (envManaged && envProvider === "postbound") ? (
          <MailboxSettings
            domain={userDomain}
            webhookSecret={webhookSecret}
            domainDisabled={loading || envMailboxDomain}
            webhookSecretDisabled={loading || envMailboxWebhookSecret}
            onDomainChange={setUserDomain}
            onWebhookSecretChange={setWebhookSecret}
          />
        ) : null}

        {!envManaged ? (
          <div className="border-t border-zinc-100 pt-4 dark:border-zinc-800">
            <label className={labelClass}>Send a test email</label>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={testTo}
                onChange={(event) => setTestTo(event.target.value)}
                placeholder="Defaults to your account email"
                disabled={locked || testing}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={locked || testing}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:border-primary/40 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-primary/50"
              >
                {testing ? (
                  <IconLoader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <IconSend className="h-4 w-4" stroke={1.5} />
                )}
                Test
              </button>
            </div>
          </div>
        ) : null}
      </div>
    );
  },
);

EmailSettings.displayName = "EmailSettings";

export default EmailSettings;
