import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';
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
    <div className="grid min-h-[calc(100svh-72px)] bg-canvas lg:grid-cols-[0.95fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-night lg:block">
        <img
          src={imageUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: imagePosition }}
        />
        <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/40 to-black/20" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white xl:p-14">
          <Brand inverse />

          <div className="max-w-lg">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[10px] font-semibold text-white/80">
              <CheckCircle2 size={12} className="text-glow-strong" />
              Live events · exact seats · verified entry
            </span>
            <p className="mt-5 font-display text-[34px] font-extrabold leading-[1.05] tracking-[-0.04em] xl:text-[42px]">
              “{quote}”
            </p>
            <p className="mt-4 text-[11px] font-medium text-white/55">{quoteAttribution}</p>
          </div>

          <div className="flex items-center justify-between border-t border-white/15 pt-5 text-[10px] text-white/45">
            <span>EventSync</span>
            <span>Test payments · no real charge</span>
          </div>
        </div>
      </aside>

      <div className="flex flex-col">
        <div className="relative h-36 overflow-hidden lg:hidden">
          <img
            src={imageUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: imagePosition }}
          />
          <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/35 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5">
            <p className="font-display text-[19px] font-bold leading-tight text-white">“{quote}”</p>
          </div>
        </div>

        <div className="flex flex-1 items-center px-5 py-10 sm:px-10 sm:py-14 lg:px-16 xl:px-24">
          <div className="mx-auto w-full max-w-md">
            <p className="eyebrow">{eyebrow}</p>
            <h1 className="mt-2 font-display text-[38px] font-extrabold leading-[1.02] tracking-[-0.05em] text-ink-950 sm:text-[46px]">
              {title}
            </h1>
            <p className="mt-3 max-w-sm text-[13px] leading-6 text-ink-600">{subtitle}</p>

            <div className="mt-8">{children}</div>
            <div className="mt-6">{footer}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
