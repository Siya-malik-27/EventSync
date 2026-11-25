import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { registerInputSchema, type RegisterInput } from '@eventsync/shared';
import { Button } from '../components/ui/Button';
import { Field } from '../components/ui/Field';
import { AuthLayout } from '../features/auth/AuthLayout';
import { useAuth } from '../features/auth/useAuth';
import { ApiError } from '../lib/api';

export function RegisterPage() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerInputSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
    },
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);

    try {
      await createAccount(values);
      navigate('/account', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : 'Could not create your account. Please try again.',
      );
    }
  }

  return (
    <AuthLayout
      eyebrow="First time here"
      title={
        <>
          Make room
          <br />
          for <span className="italic text-coral-500">more.</span>
        </>
      }
      subtitle="One account for the events you almost missed and the ones you will not. It takes less than a minute."
      imageUrl="https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1600&q=85"
      imagePosition="center 40%"
      quote="A good night out starts before the doors open."
      quoteAttribution="EventSync field notes"
      footer={
        <p className="text-[12px] text-ivory-400">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-ivory-100 underline decoration-coral-500/60 decoration-1 underline-offset-4 transition-colors hover:text-coral-400"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <Field
          label="Your name"
          autoComplete="name"
          placeholder="Aarav Mehta"
          error={errors.name?.message}
          {...register('name')}
        />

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
          autoComplete="new-password"
          placeholder="At least 8 characters"
          showPasswordToggle
          hint="At least 8 characters, including one letter and one number."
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
          {isSubmitting ? 'Creating your account…' : 'Create account'}
          {!isSubmitting ? <ArrowUpRight size={15} /> : null}
        </Button>
      </form>

      <p className="mt-6 border-t border-ivory-100/10 pt-5 text-[10px] leading-5 text-ivory-400/60">
        Accounts are free. Payments are test-mode only while EventSync is in development.
      </p>
    </AuthLayout>
  );
}
