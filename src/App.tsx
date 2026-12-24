import { useState } from 'react';
import { CalendarDays, CheckSquare, SlidersHorizontal, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { TodayView } from './components/TodayView';
import { useCompoundStore } from './hooks/useCompoundStore';
import type { NavTab } from './types';

function CompoundApp() {
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const store = useCompoundStore();

  const navItems: Array<{ id: NavTab; label: string; icon: typeof CheckSquare }> = [
    { id: 'today', label: 'Today', icon: CheckSquare },
    { id: 'history', label: 'History', icon: CalendarDays },
    { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0E1012] text-[#111827] dark:text-[#F3F4F6] flex flex-col">
      {/* Top Bar: 3-zone contract on desktop, compact 52px bar on mobile */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#FAFAFA]/90 dark:bg-[#0E1012]/90 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#22262C]">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className="text-sm sm:text-base font-bold tracking-[0.14em] text-[#111827] dark:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer"
          >
            COMPOUND
          </button>

          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Primary navigation"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? 'font-semibold text-[#111827] dark:text-[#F3F4F6] border-b-[1.5px] border-[#111827] dark:border-[#F3F4F6]'
                      : 'font-medium text-[#6B7280] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] border-b-[1.5px] border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            {store.user ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="min-h-[36px] px-2.5 py-1 text-xs font-medium text-[#4B5563] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] whitespace-nowrap shrink-0 cursor-pointer max-w-[140px] truncate"
              >
                {store.cloudLoading ? 'Syncing...' : store.user.displayName?.split(' ')[0] || 'Synced'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void store.signInWithGoogle()}
                className="min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border border-[#D1D5DB] dark:border-[#2C3138] text-[#111827] dark:text-[#F3F4F6] hover:bg-white dark:hover:bg-[#171A1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in to sync
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Non-intrusive sync error banner */}
      {store.syncError && (
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg border border-[#FECACA] dark:border-[#7F1D1D] bg-[#FEF2F2] dark:bg-[#2A1414] text-xs text-[#991B1B] dark:text-[#FCA5A5]">
            <span className="min-w-0 truncate">{store.syncError}</span>
            <button
              type="button"
              onClick={store.clearSyncError}
              aria-label="Dismiss message"
              className="p-1 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-12">
        {activeTab === 'today' && (
          <TodayView
            todayKey={store.todayKey}
            activePriorities={store.activePriorities}
            occurrences={store.store.occurrences}
            todayStats={store.todayStats}
            outstandingByPriority={store.outstandingByPriority}
            totalOutstandingPast={store.totalOutstandingPast}
            showDescriptionsDefault={store.store.settings.showDescriptions}
            onToggleOccurrence={(id) => void store.toggleOccurrence(id)}
            onReorder={(ids) => void store.reorderActivePriorities(ids)}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            todayKey={store.todayKey}
            occurrences={store.store.occurrences}
            priorityById={store.priorityById}
            onToggleOccurrence={(id) => void store.toggleOccurrence(id)}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            activePriorities={store.activePriorities}
            archivedPriorities={store.archivedPriorities}
            theme={store.store.settings.theme}
            showDescriptions={store.store.settings.showDescriptions}
            user={store.user}
            cloudLoading={store.cloudLoading}
            lastSyncedAt={store.lastSyncedAt}
            onAddPriority={store.addPriority}
            onUpdatePriority={store.updatePriority}
            onReorder={(ids) => void store.reorderActivePriorities(ids)}
            onArchivePriority={(id) => void store.archivePriority(id)}
            onRestorePriority={(id) => void store.restorePriority(id)}
            onDeletePriority={(id) => void store.deletePriorityPermanently(id)}
            onSetTheme={(t) => void store.setTheme(t)}
            onSetShowDescriptions={(v) => void store.setShowDescriptions(v)}
            onSignIn={() => void store.signInWithGoogle()}
            onSignOut={() => void store.signOutUser()}
            onExportJson={store.exportJson}
            onImportJson={store.importJson}
            onResetDefaults={() => void store.resetToDefaultOrderAndData()}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (3 destinations, <= 15% viewport height with header) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#111316]/95 backdrop-blur-md border-t border-[#E5E7EB] dark:border-[#22262C] pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-3 h-[56px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  isActive
                    ? 'text-[#111827] dark:text-[#F3F4F6]'
                    : 'text-[#6B7280] dark:text-[#8E96A4]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className={`text-[10px] leading-none ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CompoundApp />
    </ErrorBoundary>
  );
}
