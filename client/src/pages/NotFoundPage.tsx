import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { buttonStyles } from '../components/ui/button-styles';

export function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[70svh] max-w-7xl flex-col justify-center px-5 py-20 sm:px-8">
      <p className="font-display text-[clamp(6rem,18vw,15rem)] leading-[0.8] tracking-[-0.06em] text-ink-800">
        404
      </p>
      <div className="mt-8 max-w-lg border-t border-ivory-100/15 pt-6">
        <p className="eyebrow">Wrong door</p>
        <h1 className="mt-3 font-display text-4xl tracking-[-0.03em] text-ivory-100">
          This room doesn&apos;t exist.
        </h1>
        <p className="mt-4 text-[13px] leading-6 text-ivory-400">
          The link may be old, or the event may have moved. The good rooms are still back home.
        </p>
        <Link to="/" className={`${buttonStyles({ size: 'md' })} mt-7`}>
          <ArrowLeft size={14} />
          Back to EventSync
        </Link>
      </div>
    </div>
  );
}
