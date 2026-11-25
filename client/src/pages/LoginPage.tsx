import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { loginInputSchema, type LoginInput } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { AuthLayout } from '../features/auth/AuthLayout';
import { useAuth } from '../features/auth/useAuth';
import { ApiError } from '../lib/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginInputSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const from = (location.state as { from?: string } | null)?.from;
  const redirectTo = from ?? '/account';

  async function onSubmit(values: LoginInput) {
    setServerError(null);

    try {
      await login(values);
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'Could not sign in. Please try again.',
      );
    }
  }

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title={
        <>
          Good to see
          <br />
          you <span className="italic text-coral-500">again.</span>
        </>
      }
      subtitle="Your seats, tickets, and saved rooms live behind this door. Pick up where you left off."
      imageUrl="https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=1600&q=85"
      imagePosition="center 35%"
      quote="The best rooms are the ones you almost missed."
      quoteAttribution="EventSync field notes"
      footer={
        <p className="text-[12px] text-ivory-400">
          New to EventSync?{' '}
          <Link
            to="/register"
            className="font-medium text-ivory-100 underline decoration-coral-500/60 decoration-1 underline-offset-4 transition-colors hover:text-coral-400"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          showPasswordToggle
          error={errors.password?.message}
          {...register('password')}
        />

        {serverError ? (
          <div
            role="alert"
            className="border-l-2 border-danger-400 bg-danger-400/5 px-4 py-3 text-[12px] leading-5 text-danger-400"
          >
            {serverError}
          </div>
        ) : null}

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
          {!isSubmitting ? <ArrowUpRight size={15} /> : null}
        </Button>
      </form>

      {import.meta.env.DEV ? (
        <div className="mt-8 border-t border-ivory-100/10 pt-5">
          <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-ivory-400/60">
            Local demo account
          </p>
          <p className="mt-2 font-mono text-[10px] leading-5 text-ivory-400">
            customer@eventsync.dev · Customer@1234
          </p>
        </div>
      ) : null}
    </AuthLayout>
  );
}
