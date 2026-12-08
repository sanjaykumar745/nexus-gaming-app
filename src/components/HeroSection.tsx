import { ArrowRight, Trophy } from 'lucide-react';
import { HERO_IMAGE, HERO_METRICS } from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onRegisterSquad: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

export function HeroSection({ onRegisterSquad }: HeroSectionProps) {
  return (
    <section id="home" className="nexus-hud-hero relative overflow-hidden border-b border-cyan-300/20">
      <div className="nexus-hud-hero__grid" aria-hidden="true" />
      <div className="relative min-h-[580px] lg:min-h-[680px] flex items-center">
        <div className="absolute inset-0">
          <ResilientImage
            src={HERO_IMAGE}
            alt="Nexus Gaming esports championship arena under royal purple spotlights"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#030811] via-[#030811]/90 to-[#030811]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#030811] via-transparent to-[#030811]/55" />
          <div
            aria-hidden="true"
            className="absolute -top-24 left-1/4 w-[480px] h-[480px] rounded-full bg-cyan-400/15 blur-[120px] pointer-events-none"
          />
          <div className="nexus-hologram" aria-hidden="true">
            <div className="nexus-hologram__stage">
              <div className="nexus-hologram__ring nexus-hologram__ring--outer" />
              <div className="nexus-hologram__ring nexus-hologram__ring--middle" />
              <div className="nexus-hologram__ring nexus-hologram__ring--inner" />
              <div className="nexus-hologram__scan" />
              <div className="nexus-hologram__core">
                <span className="nexus-hologram__core-light" />
              </div>
              <span className="nexus-hologram__particle nexus-hologram__particle--one" />
              <span className="nexus-hologram__particle nexus-hologram__particle--two" />
              <span className="nexus-hologram__particle nexus-hologram__particle--three" />
            </div>
          </div>
          <div className="nexus-hud-hero__readout nexus-hud-hero__readout--top" aria-hidden="true">
            <span>NX // ARENA NETWORK</span>
            <span>SECURE CHANNEL · 128 HZ</span>
          </div>
          <div className="nexus-hud-hero__readout nexus-hud-hero__readout--bottom" aria-hidden="true">
            <span>TACTICAL DISPLAY</span>
            <span>SECTOR 07 / ONLINE</span>
          </div>
        </div>

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="nexus-hud-hero__content max-w-2xl">
            <p className="nexus-status mb-4">
              <span className="nexus-status__indicator" aria-hidden="true" />
              NEXUS COMMAND SYSTEM // ONLINE
            </p>

            <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.24em] text-cyan-200/90 mb-4">
              Competitive Esports Arena &amp; Squad Network
            </p>

            <h1 className="font-display font-extrabold tracking-tight text-white leading-[0.98] [text-wrap:balance] text-[clamp(3rem,6.6vw,5.6rem)]">
              Enter the Arena.
              <span className="block text-cyan-200">Command Every Match.</span>
            </h1>

            <p className="mt-5 text-base sm:text-lg text-slate-200/85 leading-relaxed max-w-xl">
              Built for competitive squads across Free Fire, BGMI, and flagship PC arenas. Track live standings, join weekly prize cups, and sharpen your roster on low-latency servers.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#register"
                onClick={onRegisterSquad}
                className="inline-flex items-center gap-2.5 px-6 py-3 min-h-[46px] rounded-lg bg-cyan-300 hover:bg-cyan-200 text-[#03101a] text-sm font-bold shadow-[0_0_30px_rgba(34,211,238,0.28)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
              >
                Register Your Squad
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>

              <a
                href="#schedule"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-lg border border-cyan-200/30 bg-[#06111d]/85 hover:bg-cyan-950/60 hover:border-cyan-200/65 text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200"
              >
                <Trophy className="w-4 h-4 text-cyan-200" aria-hidden="true" />
                Upcoming Matches
              </a>
            </div>

            <div className="mt-8 flex items-center gap-3 text-[10px] sm:text-xs font-mono uppercase tracking-[0.16em] text-cyan-100/55">
              <span className="h-px w-9 bg-cyan-200/50" aria-hidden="true" />
              System ready · Select a destination
            </div>
          </div>
        </div>
      </div>

      <div className="nexus-hud-hero__metrics border-t border-cyan-200/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {HERO_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col border-l border-cyan-200/20 pl-4">
              <span className="font-mono text-2xl sm:text-3xl font-semibold text-cyan-50 tabular-nums">
                {metric.value}
              </span>
              <span className="mt-1 text-[10px] sm:text-xs uppercase tracking-[0.14em] text-slate-400">
                {metric.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
