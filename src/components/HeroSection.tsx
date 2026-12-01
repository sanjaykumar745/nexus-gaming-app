import { ArrowRight, Trophy } from 'lucide-react';
import { HERO_IMAGE, HERO_METRICS } from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

export function HeroSection() {
  return (
    <section id="home" className="relative overflow-hidden border-b border-purple-500/15">
      {/* Background Stage Visual with Measured Contrast Scrim */}
      <div className="relative min-h-[580px] lg:min-h-[640px] flex items-center">
        <div className="absolute inset-0">
          <ResilientImage
            src={HERO_IMAGE}
            alt="Nexus Gaming esports championship arena under royal purple spotlights"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#07060B] via-[#07060B]/88 to-[#07060B]/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07060B] via-transparent to-[#07060B]/55" />
          <div
            aria-hidden="true"
            className="absolute -top-24 left-1/4 w-[480px] h-[480px] rounded-full bg-purple-600/20 blur-[120px] pointer-events-none"
          />
          <div className="nexus-hologram" aria-hidden="true">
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

        <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-2xl">
            <p className="nexus-status mb-4">
              <span className="nexus-status__indicator" aria-hidden="true" />
              NEXUS AI ONLINE
            </p>

            <p className="text-sm font-semibold tracking-wide text-purple-300 mb-4">
              Competitive Esports Arena &amp; Squad Network
            </p>

            <h1 className="font-display font-extrabold tracking-tight text-white leading-[1.03] [text-wrap:balance] text-[clamp(2.75rem,5.4vw,4.5rem)]">
              Enter the Arena. Command Every Match.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-zinc-300 leading-relaxed max-w-xl">
              Built for competitive squads across Free Fire, BGMI, and flagship PC arenas. Track live standings, join weekly prize cups, and sharpen your roster on low-latency servers.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <a
                href="#register"
                className="inline-flex items-center gap-2.5 px-6 py-3 min-h-[46px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                Register Your Squad
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>

              <a
                href="#schedule"
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[46px] rounded-lg border border-purple-500/35 bg-[#120E1E]/85 hover:bg-[#19132B] hover:border-purple-400/60 text-zinc-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                <Trophy className="w-4 h-4 text-purple-400" aria-hidden="true" />
                Upcoming Matches
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width 4-Column Arena Proof Strip */}
      <div className="bg-[#0B0912] border-t border-purple-500/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
          {HERO_METRICS.map((metric) => (
            <div key={metric.label} className="flex flex-col">
              <span className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
                {metric.value}
              </span>
              <span className="mt-1 text-xs sm:text-sm text-zinc-400">
                {metric.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
