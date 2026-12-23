import React from 'react';
import { X, Volume2, VolumeX, Download, Smartphone, Monitor } from 'lucide-react';
import { useGame } from '../context/GameContext.jsx';

export default function SettingsModal({ onClose }) {
  const { settings, setSettings, installPromptEvent, triggerPwaInstall } = useGame();

  const update = (patch) => setSettings((prev) => ({ ...prev, ...patch }));

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg glass-panel gold-border-glow rounded-3xl p-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <h3 className="font-display text-2xl font-bold uppercase text-white">Arena Settings</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 my-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                Default Player Name
              </label>
              <input
                value={settings.playerName}
                onChange={(e) => update({ playerName: e.target.value })}
                maxLength={20}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white outline-none focus:border-arena-gold"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-slate-400 mb-1">
                Default Team Name
              </label>
              <input
                value={settings.teamName}
                onChange={(e) => update({ teamName: e.target.value })}
                maxLength={24}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white outline-none focus:border-arena-gold"
              />
            </div>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/75 border border-slate-800">
            <div className="flex items-center gap-2.5">
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5 text-arena-gold" />
              ) : (
                <VolumeX className="w-5 h-5 text-slate-500" />
              )}
              <div>
                <div className="text-sm font-semibold text-white">Arena Sound Effects</div>
                <div className="text-[11px] text-slate-400">Auction gavel, bat hit, boundary & wicket cues</div>
              </div>
            </div>
            <button
              onClick={() => update({ soundEnabled: !settings.soundEnabled })}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                settings.soundEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400'
              }`}
            >
              {settings.soundEnabled ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/75 border border-slate-800">
            <div className="flex items-center gap-2.5">
              <Monitor className="w-5 h-5 text-sky-400" />
              <div>
                <div className="text-sm font-semibold text-white">3D Graphics Quality</div>
                <div className="text-[11px] text-slate-400">Use Medium for older mobile devices</div>
              </div>
            </div>
            <select
              value={settings.graphicsQuality}
              onChange={(e) => update({ graphicsQuality: e.target.value })}
              className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
            >
              <option value="high">High (Shadows & DPR)</option>
              <option value="medium">Medium (Battery Saver)</option>
            </select>
          </div>

          {/* PWA Install Guide */}
          <div className="p-4 rounded-xl bg-slate-900/75 border border-arena-gold/30">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-arena-goldLight">
                <Smartphone className="w-4 h-4" /> Install App (PWA)
              </div>
              {installPromptEvent && (
                <button
                  onClick={triggerPwaInstall}
                  className="px-3 py-1 rounded-lg bg-arena-gold text-[#070b14] text-xs font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Install Now
                </button>
              )}
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
              <li><strong>Android / Desktop Chrome:</strong> Tap &quot;Install App&quot; or browser menu → Install Cricket Auction Arena.</li>
              <li><strong>iOS Safari:</strong> Tap Share → &quot;Add to Home Screen&quot; for full-screen gameplay.</li>
              <li><strong>Offline Support:</strong> Practice Mode & Player Collection work offline once cached; live 1v1 multiplayer requires an active internet connection.</li>
            </ul>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-arena-gold text-[#070b14] font-display text-base font-bold uppercase tracking-wider"
        >
          Done
        </button>
      </div>
    </div>
  );
}
