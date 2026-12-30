import { useState } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuthStore } from "@/stores/authStore";

const forgotSchema = z.object({
  email: z.string().email("Enter a valid email address."),
});

type ForgotValues = z.infer<typeof forgotSchema>;

export function ForgotPasswordPage() {
  const sendPasswordReset = useAuthStore((s) => s.sendPasswordReset);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
  });

  const onSubmit = async (values: ForgotValues) => {
    setFormError(null);
    try {
      await sendPasswordReset(values.email);
      setSentTo(values.email);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not send reset email.");
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we will send you a secure reset link."
      footer={
        <Link to="/login" className="font-medium text-[var(--primary)] hover:underline">
          Back to Sign in
        </Link>
      }
    >
      {sentTo ? (
        <div className="py-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--primary)]">
            <MailCheck className="h-6 w-6" />
          </div>
          <p className="mt-4 text-sm font-medium text-[var(--fg)]">Reset link sent</p>
          <p className="mt-1.5 text-xs text-[var(--muted-fg)]">
            If an account exists for <strong className="text-[var(--fg)]">{sentTo}</strong>, you
            will receive password reset instructions shortly.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError && (
            <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 px-3.5 py-2.5 text-xs text-[var(--destructive)]">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@university.edu"
              {...register("email")}
            />
            {errors.email && <p className="text-xs text-[var(--destructive)]">{errors.email.message}</p>}
          </div>

          <Button type="submit" className="w-full" isLoading={isSubmitting} disabled={!isSupabaseConfigured}>
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
