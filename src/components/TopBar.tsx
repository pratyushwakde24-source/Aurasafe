interface TopBarProps {
  currentPath: string;
  onNavigate: (path: string) => void;
  activeSessionCode?: string;
}

export function TopBar({ currentPath, onNavigate, activeSessionCode }: TopBarProps) {
  const guardianHref = activeSessionCode ? `/guardian/${activeSessionCode}` : '/guardian/AUR429';

  const links = [
    { label: 'Overview', href: '/' },
    { label: 'Companion', href: '/app' },
    { label: 'Guardian', href: guardianHref },
    { label: 'Vault', href: '/vault' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.075] bg-[#080B10]/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="font-display text-[17px] font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
        >
          AuraSafe
        </a>

        <nav className="hidden sm:flex items-center gap-7 text-[13px] font-medium text-slate-400">
          {links.map((link) => {
            const isActive =
              link.href === '/'
                ? currentPath === '/'
                : currentPath.startsWith(`/${link.href.split('/')[1]}`);
            return (
              <a
                key={link.label}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(link.href);
                }}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                  isActive ? 'text-white' : ''
                }`}
              >
                {link.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-[1.5px] bg-white" />
                )}
              </a>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => onNavigate('/app')}
          className="px-4 py-2 rounded-lg bg-white text-[#080B10] hover:bg-slate-200 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Launch App
        </button>
      </div>
    </header>
  );
}
