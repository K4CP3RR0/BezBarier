type SkipLinkProps = {
  href: string;
  children: React.ReactNode;
  className?: string;
};

/** Visible only on keyboard focus — shared across auth / map / profile. */
export function SkipLink({ href, children, className = "" }: SkipLinkProps) {
  return (
    <a
      href={href}
      className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-foreground focus:underline ${className}`}
    >
      {children}
    </a>
  );
}