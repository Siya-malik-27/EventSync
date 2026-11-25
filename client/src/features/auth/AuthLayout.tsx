import type { ReactNode } from 'react';
import { Brand } from '../../components/Brand';

type AuthLayoutProps = {
  eyebrow: string;
  title: ReactNode;
  subtitle: string;
  imageUrl: string;
  imagePosition?: string;
  quote: string;
  quoteAttribution: string;
  children: ReactNode;
  footer: ReactNode;
};

export function AuthLayout({
  eyebrow,
  title,
  subtitle,
  imageUrl,
  imagePosition = 'center',
  quote,
  quoteAttribution,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="grid min-h-[calc(100svh-5rem)] lg:grid-cols-[1.05fr_0.95fr]">
      <aside className="relative hidden overflow-hidden lg:block">
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: imagePosition }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-ink-950 via-ink-950/45 to-ink-950/10" />
        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <Brand />

          <div className="max-w-lg">
            <p className="font-display text-4xl leading-[1.02] tracking-[-0.03em] text-ivory-100 xl:text-5xl">
              “{quote}”
            </p>
            <p className="mt-5 font-mono text-[9px] uppercase tracking-[0.2em] text-ivory-300/70">
              {quoteAttribution}
            </p>
          </div>

          <div className="flex items-center justify-between border-t border-ivory-100/15 pt-5 font-mono text-[8px] uppercase tracking-[0.2em] text-ivory-400/60">
            <span>EventSync / Foundation build</span>
            <span>Est. 2026</span>
          </div>
        </div>
      </aside>

      <div className="flex flex-col">
        <div className="relative h-40 overflow-hidden lg:hidden">
          <img
            src={imageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: imagePosition }}
          />
          <div className="absolute inset-0 bg-linear-to-t from-ink-950 via-ink-950/40 to-transparent" />
          <div className="absolute bottom-4 left-5">
            <p className="font-display text-2xl italic text-ivory-100">“{quote}”</p>
          </div>
        </div>

        <div className="flex flex-1 items-center px-5 py-14 sm:px-10 lg:px-16 xl:px-24">
          <div className="mx-auto w-full max-w-md">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="mt-4 font-display text-5xl leading-[0.92] tracking-[-0.035em] text-ivory-100 sm:text-6xl">
              {title}
            </h1>
            <p className="mt-5 max-w-sm text-[13px] leading-6 text-ivory-400">{subtitle}</p>

            <div className="mt-9">{children}</div>
            <div className="mt-7">{footer}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
