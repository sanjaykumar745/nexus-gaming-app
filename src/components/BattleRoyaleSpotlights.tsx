import { useState } from 'react';
import { ArrowRight, Calendar, Crosshair, MapPin } from 'lucide-react';
import {
  BGMI_IMAGE,
  BGMI_MODES,
  DivisionMode,
  FREE_FIRE_IMAGE,
  FREE_FIRE_MODES,
} from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

interface BattleRoyaleSpotlightsProps {
  onRegisterDivision: (division: string) => void;
}

interface DivisionBlockProps {
  id: string;
  sectionIndex: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  modes: DivisionMode[];
  divisionKey: string;
  reverseLayout?: boolean;
  onRegisterDivision: (division: string) => void;
}

function DivisionSpotlight({
  id,
  sectionIndex,
  title,
  subtitle,
  image,
  imageAlt,
  modes,
  divisionKey,
  reverseLayout = false,
  onRegisterDivision,
}: DivisionBlockProps) {
  const [selectedModeId, setSelectedModeId] = useState(modes[0].id);
  const currentMode = modes.find((m) => m.id === selectedModeId) ?? modes[0];

  return (
    <section
      id={id}
      data-soundfx="tournament"
      className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#090710]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Media Column */}
          <div
            className={`lg:col-span-6 ${
              reverseLayout ? 'lg:order-2' : 'lg:order-1'
            }`}
          >
            <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-purple-500/30 neon-edge bg-[#100D1B]">
              <ResilientImage
                src={image}
                alt={imageAlt}
                className="w-full h-full lg:h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07060B]/85 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs sm:text-sm font-medium text-zinc-200">
                  {currentMode.mapName}
                </div>
                <div className="font-mono text-xs text-purple-300 tabular-nums">
                  {currentMode.teamFormat}
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Tactics & Schedule Column */}
          <div
            className={`lg:col-span-6 flex flex-col justify-between ${
              reverseLayout ? 'lg:order-1' : 'lg:order-2'
            }`}
          >
            <div>
              <p className="text-sm font-medium text-purple-400 mb-2">
                {sectionIndex}
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
                {title}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-zinc-300 leading-relaxed">
                {subtitle}
              </p>

              {/* Mode Selector Tabs */}
              <div
                role="tablist"
                aria-label={`${title} modes`}
                className="mt-6 flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[#120E1F] border border-purple-500/20 w-fit"
              >
                {modes.map((mode) => {
                  const active = mode.id === currentMode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedModeId(mode.id)}
                      className={`px-3.5 py-2 min-h-[36px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-purple-600 text-white'
                          : 'text-zinc-400 hover:text-white hover:bg-purple-500/10'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {/* Active Mode Details */}
              <div className="mt-6 rounded-xl bg-[#100D1B] border border-white/10 p-5 sm:p-6 space-y-4">
                <p className="text-sm text-zinc-200 leading-relaxed">
                  {currentMode.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
                  <div className="flex items-start gap-2.5">
                    <Crosshair className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs text-zinc-400">Meta Loadout</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {currentMode.loadoutTip}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="text-xs text-zinc-400">Match Tempo</div>
                      <div className="text-sm font-medium text-white mt-0.5">
                        {currentMode.matchDuration}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs sm:text-sm text-zinc-300">
                <Calendar className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">{currentMode.nextCup}</span>
              </div>

              <button
                type="button"
                onClick={() => onRegisterDivision(divisionKey)}
                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                Enter {divisionKey} Cup
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function BattleRoyaleSpotlights({ onRegisterDivision }: BattleRoyaleSpotlightsProps) {
  return (
    <>
      <DivisionSpotlight
        id="free-fire"
        sectionIndex="03. Free Fire Division"
        title="Free Fire Max Competitive Circuit"
        subtitle="Rapid survival drops, 4v4 Clash Squad brackets, and weekly Guild Wars hosted with verified lobby observers and instant point tracking."
        image={FREE_FIRE_IMAGE}
        imageAlt="Free Fire Max tactical four-player squad overlooking island stronghold"
        modes={FREE_FIRE_MODES}
        divisionKey="Free Fire"
        onRegisterDivision={onRegisterDivision}
      />

      <DivisionSpotlight
        id="bgmi"
        sectionIndex="04. BGMI Division"
        title="Battlegrounds Mobile India Pro Scrims"
        subtitle="Disciplined 64-player Erangel and Miramar lobbies engineered for serious Indian rosters, IGLs, and aspiring franchise squads."
        image={BGMI_IMAGE}
        imageAlt="BGMI squad advancing through dusk urban battleground"
        modes={BGMI_MODES}
        divisionKey="BGMI"
        reverseLayout
        onRegisterDivision={onRegisterDivision}
      />
    </>
  );
}
