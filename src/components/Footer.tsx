interface FooterProps {
  onOpenAdmin: () => void;
  onOpenAuth: () => void;
}

export function Footer({ onOpenAdmin, onOpenAuth }: FooterProps) {
  return (
    <footer className="border-t border-purple-500/20 bg-[#050408] py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <a
            href="#home"
            className="font-display text-xl font-extrabold tracking-wide text-white hover:text-purple-300 transition-colors"
          >
            NEXUS GAMING
          </a>
          <p className="mt-1 text-xs text-zinc-400">
            Competitive esports divisions, verified scrims, and live player standings.
          </p>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-5 text-xs font-medium text-zinc-400">
          <a href="#games" className="hover:text-white transition-colors whitespace-nowrap">
            Games
          </a>
          <a href="#play-games" className="hover:text-white transition-colors whitespace-nowrap">
            Play Games
          </a>
          <a href="#free-fire" className="hover:text-white transition-colors whitespace-nowrap">
            Free Fire
          </a>
          <a href="#bgmi" className="hover:text-white transition-colors whitespace-nowrap">
            BGMI
          </a>
          <a href="#schedule" className="hover:text-white transition-colors whitespace-nowrap">
            Schedule
          </a>
          <a href="#register" className="hover:text-white transition-colors whitespace-nowrap">
            Register
          </a>
          <a href="#leaderboard" className="hover:text-white transition-colors whitespace-nowrap">
            Leaderboard
          </a>
          <button
            type="button"
            onClick={onOpenAuth}
            className="hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="text-purple-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Admin Console
          </button>
        </nav>

        <p className="text-xs text-zinc-500 whitespace-nowrap">
          &copy; {new Date().getFullYear()} NEXUS GAMING. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
