import { useEffect, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { NEWS_ARTICLES, NewsArticle } from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

export function NewsSection() {
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);

  useEffect(() => {
    if (!activeArticle) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeArticle]);

  const [leadStory, ...secondaryStories] = NEWS_ARTICLES;

  return (
    <section id="news" className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#07060B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-10">
          <p className="text-sm font-medium text-purple-400 mb-2">
            07. Gaming News
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
            Tournament Briefings &amp; Patch Analysis
          </h2>
        </div>

        {/* Asymmetric Editorial Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Lead Feature Story */}
          <article
            onClick={() => setActiveArticle(leadStory)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveArticle(leadStory);
              }
            }}
            tabIndex={0}
            role="button"
            className="lg:col-span-7 group flex flex-col rounded-xl bg-[#100D1B] border border-purple-500/20 overflow-hidden neon-edge-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            <div className="relative aspect-[16/10] bg-[#0A0812] overflow-hidden">
              <ResilientImage
                src={leadStory.image}
                alt={leadStory.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#100D1B] via-[#100D1B]/30 to-transparent" />
            </div>
            <div className="p-6 sm:p-8 flex flex-col flex-1 justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-3">
                  <span className="text-purple-300 font-medium">{leadStory.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.publishedAt}</span>
                  <span aria-hidden="true">·</span>
                  <span>{leadStory.readTime}</span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-white group-hover:text-purple-300 transition-colors [text-wrap:balance]">
                  {leadStory.title}
                </h3>
                <p className="mt-3 text-sm sm:text-base text-zinc-300 leading-relaxed">
                  {leadStory.excerpt}
                </p>
              </div>
              <div className="mt-6 flex items-center justify-between pt-4 border-t border-white/10">
                <span className="text-xs text-zinc-400">By {leadStory.author}</span>
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-purple-300 group-hover:text-white transition-colors">
                  Read Dispatch
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </div>
          </article>

          {/* Secondary Stories Stack */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            {secondaryStories.map((article) => (
              <article
                key={article.id}
                onClick={() => setActiveArticle(article)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveArticle(article);
                  }
                }}
                tabIndex={0}
                role="button"
                className="group flex-1 flex flex-col justify-between rounded-xl bg-[#100D1B] border border-purple-500/20 overflow-hidden neon-edge-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 h-full">
                  <div className="sm:col-span-5 relative min-h-[160px] bg-[#0A0812] overflow-hidden">
                    <ResilientImage
                      src={article.image}
                      alt={article.title}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="sm:col-span-7 p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-2">
                        <span className="text-purple-300 font-medium">{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.publishedAt}</span>
                      </div>
                      <h3 className="font-display text-xl font-bold text-white group-hover:text-purple-300 transition-colors leading-snug">
                        {article.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-zinc-300 leading-relaxed line-clamp-2">
                        {article.excerpt}
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs text-zinc-400">
                      <span>{article.readTime}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-purple-300 group-hover:text-white transition-colors">
                        Read
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>

      {/* Article Reader Modal */}
      {activeArticle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="news-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setActiveArticle(null)}
        >
          <div
            className="relative w-full max-w-2xl rounded-xl bg-[#0F0C1A] border border-purple-500/35 neon-edge overflow-hidden max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9] bg-[#07060B]">
              <ResilientImage
                src={activeArticle.image}
                alt={activeArticle.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F0C1A] via-[#0F0C1A]/30 to-transparent" />
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="Close article"
                className="absolute top-4 right-4 w-10 h-10 rounded-lg bg-[#07060B]/80 border border-white/15 text-zinc-200 hover:text-white hover:border-purple-400 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-8 -mt-6 relative">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 mb-2">
                <span className="text-purple-300 font-medium">{activeArticle.category}</span>
                <span aria-hidden="true">·</span>
                <span>{activeArticle.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span>{activeArticle.readTime}</span>
                <span aria-hidden="true">·</span>
                <span>By {activeArticle.author}</span>
              </div>

              <h3 id="news-modal-title" className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                {activeArticle.title}
              </h3>

              <div className="mt-5 space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
                {activeArticle.body.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-8 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveArticle(null)}
                  className="px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  Done Reading
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
