import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, Globe2, Star } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';
import { ROLE_LABELS } from '../shared/gameConstants.js';

export default function PlayerCollectionScreen() {
  const { playersCatalog, setScreen } = useGame();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [originFilter, setOriginFilter] = useState('ALL');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return playersCatalog.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (originFilter === 'DOMESTIC' && p.isOverseas) return false;
      if (originFilter === 'OVERSEAS' && !p.isOverseas) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.country.toLowerCase().includes(q) &&
        !p.specialty.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [playersCatalog, query, roleFilter, originFilter]);

  return (
    <div className="relative z-10 min-h-screen px-4 py-6 max-w-7xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <button
            onClick={() => setScreen('MENU')}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-arena-gold mb-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Main Menu
          </button>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase gold-gradient-text">
            Player Collection ({playersCatalog.length} Stars)
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, country, trait..."
              className="pl-9 pr-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-xs text-white outline-none focus:border-arena-gold"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-xs text-white outline-none"
          >
            <option value="ALL">All Roles</option>
            <option value="BAT">Batsmen</option>
            <option value="BOWL">Bowlers</option>
            <option value="AR">All-Rounders</option>
            <option value="WK">Wicket Keepers</option>
          </select>

          <select
            value={originFilter}
            onChange={(e) => setOriginFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700 text-xs text-white outline-none"
          >
            <option value="ALL">All Origins</option>
            <option value="DOMESTIC">Domestic (India)</option>
            <option value="OVERSEAS">Overseas</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {filtered.map((p) => (
          <div key={p.id} className="glass-panel rounded-2xl p-4 hover:border-arena-gold/50 transition">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-arena-gold/20 text-arena-goldLight border border-arena-gold/40">
                    {p.role}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {p.tier}
                  </span>
                  {p.isOverseas && (
                    <span title="Overseas Player" className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 inline-flex items-center gap-0.5">
                      <Globe2 className="w-2.5 h-2.5" /> OS
                    </span>
                  )}
                </div>
                <h3 className="font-display text-lg font-bold text-white mt-1.5">{p.name}</h3>
                <p className="text-[11px] text-slate-400">
                  {p.country} • Age {p.age} • {ROLE_LABELS[p.role]}
                </p>
              </div>
              <div className="text-right">
                <div className="font-display text-2xl font-extrabold text-arena-goldLight leading-none">
                  {p.overall}
                </div>
                <div className="text-[10px] text-slate-400">OVR</div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
              <div className="bg-slate-900/80 rounded-lg py-1.5">
                <div className="font-bold text-white">{p.batting}</div>
                <div className="text-[9px] text-slate-400">BAT</div>
              </div>
              <div className="bg-slate-900/80 rounded-lg py-1.5">
                <div className="font-bold text-white">{p.bowling}</div>
                <div className="text-[9px] text-slate-400">BWL</div>
              </div>
              <div className="bg-slate-900/80 rounded-lg py-1.5">
                <div className="font-bold text-white">{p.fielding}</div>
                <div className="text-[9px] text-slate-400">FLD</div>
              </div>
              <div className="bg-slate-900/80 rounded-lg py-1.5">
                <div className="font-bold text-white">{p.stamina}</div>
                <div className="text-[9px] text-slate-400">STA</div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between text-[11px]">
              <span className="text-slate-300 truncate flex items-center gap-1">
                <Star className="w-3 h-3 text-arena-gold shrink-0" /> {p.specialty}
              </span>
              <span className="font-bold text-emerald-300 shrink-0">₹{p.basePrice.toFixed(1)} Cr</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
