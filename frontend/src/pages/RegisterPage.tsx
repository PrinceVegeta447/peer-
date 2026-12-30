import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";

import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuthStore } from "@/stores/authStore";

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Please enter your full name."),
    email: z.string().email("Enter a valid email address."),
    password: z.string().min(8, "Password must be at least 8 characters."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const navigate = useNavigate();
  const { signUp, signInWithGoogle } = useAuthStore();
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterFormValues) => {
    setFormError(null);
    try {
      const { needsEmailVerification } = await signUp({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
      });

      if (needsEmailVerification) {
        setVerificationEmail(values.email);
        toast.success("Account created! Check your inbox to verify your email.");
      } else {
        toast.success("Account created! Let's complete your profile.");
        navigate("/onboarding", { replace: true });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to create account.");
    }
  };

  const handleGoogle = async () => {
    setFormError(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  };

  if (verificationEmail) {
    return (
      <AuthShell
        title="Verify your email"
        subtitle="One quick step before we build your learning profile."
      >
        <div className="py-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--primary)]">
            <MailCheck className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[var(--fg)]">Check your inbox</h2>
          <p className="mt-2 text-sm text-[var(--muted-fg)]">
            We sent a confirmation link to{" "}
            <span className="font-medium text-[var(--fg)]">{verificationEmail}</span>. Once
            verified, you will be redirected to onboarding.
          </p>
          <Link to="/login" className="mt-6 block">
            <Button variant="outline" className="w-full">
              Back to Sign in
            </Button>
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Join students exchanging skills and learning together."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-[var(--primary)] hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {formError && (
          <div className="rounded-lg border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 px-3.5 py-2.5 text-xs text-[var(--destructive)]">
            {formError}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input id="fullName" placeholder="Priya Sharma" {...register("fullName")} />
          {errors.fullName && (
            <p className="text-xs text-[var(--destructive)]">{errors.fullName.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@university.edu"
            {...register("email")}
          />
          {errors.email && <p className="text-xs text-[var(--destructive)]">{errors.email.message}</p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            {...register("password")}
          />
          {errors.password && (
            <p className="text-xs text-[var(--destructive)]">{errors.password.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-[var(--destructive)]">{errors.confirmPassword.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" isLoading={isSubmitting} disabled={!isSupabaseConfigured}>
          Create Account
        </Button>

        <div className="relative my-4 flex items-center">
          <div className="flex-1 border-t border-[var(--border)]" />
          <span className="px-3 text-xs text-[var(--muted-fg)]">or</span>
          <div className="flex-1 border-t border-[var(--border)]" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          isLoading={googleLoading}
          disabled={!isSupabaseConfigured}
          onClick={handleGoogle}
        >
          Sign up with Google
        </Button>
      </form>
    </AuthShell>
  );
}
