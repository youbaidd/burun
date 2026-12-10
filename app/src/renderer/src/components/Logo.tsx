import tile from '../../../../build/icons/128x128.png'
import { MARK, MARK_FIT, WORD } from '../../../shared/logo'

/** The Burun mark. */
export function Logo({ size = 28, className = 'text-accent' }: { size?: number; className?: string }) {
  return (
    <svg data-testid="logo" role="img" aria-label="Burun" width={size} height={size} viewBox="0 0 100 100" className={`shrink-0 ${className}`}>
      <path fill="currentColor" fillRule="evenodd" transform={MARK_FIT} d={MARK} />
    </svg>
  )
}

/** The mark with the name next to it, as on the website. Sized by its height. */
export function Wordmark({ height = 32 }: { height?: number }) {
  return (
    <svg data-testid="wordmark" role="img" aria-label="Burun" height={height} width={height * 586.052 / 118.201} viewBox="0 0 586.052 118.201" fillRule="evenodd" className="shrink-0">
      <path fill="var(--accent)" transform="translate(0 30.7323) scale(0.671861688)" d={MARK} />
      <path className="fill-[#16121F] dark:fill-[#F2F2F3]" transform="translate(148.952 0)" d={WORD} />
    </svg>
  )
}

/** The app tile used by the call prompt and its onboarding illustration. */
export function AppIcon({ className }: { className: string }) {
  return <picture className={className}>
    <source media="(prefers-color-scheme: dark)" srcSet="./prompt-icon-dark.png" />
    <img src={tile} alt="" className="size-full" />
  </picture>
}
