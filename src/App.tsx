import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Bell,
  Cake,
  Calendar,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  Gift,
  Heart,
  LogIn,
  LogOut,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Undo2,
} from 'lucide-react'
import type {
  BirthdayMember,
  BirthdayMemberInput,
  SyncStatus,
  UserPreferences,
} from './types/birthday'
import {
  calculateBirthdayInfo,
  formatMilestoneText,
  getDefaultPreferences,
} from './lib/birthday'
import { getAgeTheme, getInitials } from './lib/ageTheme'
import {
  extractUniqueTags,
  filterAndSortMembers,
  type EventTypeFilter,
  type FilterTab,
  type MemberWithCalc,
  type SortOption,
} from './lib/filterSort'
import { downloadIcsFile, generateIcsContent } from './lib/ics'
import { logger } from './lib/logger'
import { dispatchBrowserNotifications, evaluateDueReminders } from './lib/reminders'
import {
  computeGuestMergeMembers,
  deleteCloudMember,
  fetchCloudMembers,
  fetchCloudPreferences,
  fetchSessionUser,
  loadLocalMembers,
  loadLocalPreferences,
  loadLocalReminderLogs,
  saveLocalMembers,
  saveLocalPreferences,
  saveLocalReminderLogs,
  signOutSession,
  updateCloudMember,
  upsertCloudMembers,
  upsertCloudPreferences,
  type AuthUser,
} from './lib/storage'
import {
  applyTheme,
  getStoredTheme,
  setStoredTheme,
  type ThemePreference,
} from './lib/theme'
import { parseStoredMembers } from './lib/validation'
import { AuthModal } from './components/AuthModal'
import { CelebrationOverlay } from './components/CelebrationOverlay'
import { MemberModal } from './components/MemberModal'
import { SettingsModal } from './components/SettingsModal'

interface ToastState {
  id: string
  type: 'info' | 'error' | 'success'
  message: string
  undoMember?: BirthdayMember
}

function App() {
  const [members, setMembers] = useState<BirthdayMember[]>([])
  const [preferences, setPreferences] = useState<UserPreferences>(getDefaultPreferences)
  const [firedReminderKeys, setFiredReminderKeys] = useState<Set<string>>(() =>
    loadLocalReminderLogs()
  )
  const [loading, setLoading] = useState(true)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local')
  const [user, setUser] = useState<AuthUser | null>(null)

  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [eventTypeFilter, setEventTypeFilter] = useState<EventTypeFilter>('all')
  const [selectedTag, setSelectedTag] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SortOption>('soonest')

  const [memberModalOpen, setMemberModalOpen] = useState(false)
  const [editingMember, setEditingMember] = useState<BirthdayMember | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)
  const [bannerDismissed, setBannerDismissed] = useState(false)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [theme, setTheme] = useState<ThemePreference>(() => getStoredTheme())
  const [view, setView] = useState<'landing' | 'dashboard'>('dashboard')

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('system')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme])

  const handleUpdateTheme = (nextTheme: ThemePreference) => {
    setTheme(nextTheme)
    setStoredTheme(nextTheme)
    applyTheme(nextTheme)
  }

  const showToast = useCallback(
    (type: ToastState['type'], message: string, undoMember?: BirthdayMember) => {
      setToast({ id: crypto.randomUUID(), type, message, undoMember })
    },
    []
  )

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  const syncFromCloud = useCallback(async () => {
    setSyncStatus('syncing')
    try {
      const [cloudMembers, cloudPrefs] = await Promise.all([
        fetchCloudMembers(),
        fetchCloudPreferences(),
      ])

      const currentLocal = loadLocalMembers().members
      const toMerge = computeGuestMergeMembers(currentLocal, cloudMembers)
      let mergedList = cloudMembers

      if (toMerge.length > 0) {
        const inserted = await upsertCloudMembers(toMerge)
        mergedList = [...cloudMembers, ...inserted]
        showToast(
          'success',
          `Merged ${inserted.length} local birthday${inserted.length === 1 ? '' : 's'} into your account.`
        )
      }

      setMembers(mergedList)
      saveLocalMembers(mergedList)

      if (cloudPrefs) {
        setPreferences(cloudPrefs)
        saveLocalPreferences(cloudPrefs)
      } else {
        await upsertCloudPreferences(loadLocalPreferences())
      }

      setSyncStatus(navigator.onLine ? 'synced' : 'offline')
    } catch (err) {
      logger.error('cloud_sync_failed', { err })
      setSyncStatus(navigator.onLine ? 'error' : 'offline')
      showToast('error', 'Cloud sync failed. Showing locally cached birthdays.')
    }
  }, [showToast])

  // Initial local load + session check
  useEffect(() => {
    const localResult = loadLocalMembers()
    const localPrefs = loadLocalPreferences()
    setMembers(localResult.members)
    setPreferences(localPrefs)

    if (localResult.corrupted) {
      showToast('error', 'Saved local data was corrupted and has been reset safely.')
    } else if (localResult.droppedCount > 0) {
      showToast(
        'info',
        `Recovered ${localResult.members.length} birthdays (${localResult.droppedCount} invalid entries skipped).`
      )
    }

    let active = true
    fetchSessionUser()
      .then(async (sessionUser) => {
        if (!active) return
        setUser(sessionUser)
        if (sessionUser) {
          await syncFromCloud()
        } else {
          setSyncStatus('local')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [showToast, syncFromCloud])

  // Online/offline status listener
  useEffect(() => {
    const handleOnline = () => {
      if (user) setSyncStatus('synced')
    }
    const handleOffline = () => {
      if (user) setSyncStatus('offline')
    }
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [user])

  // Evaluate reminders & dispatch browser notifications idempotently
  const { dueReminders, unfiredReminders } = useMemo(
    () => evaluateDueReminders(members, preferences, firedReminderKeys),
    [members, preferences, firedReminderKeys]
  )

  useEffect(() => {
    if (!preferences.browserNotificationsEnabled || unfiredReminders.length === 0) return
    const newlyFired = dispatchBrowserNotifications(unfiredReminders)
    if (newlyFired.length === 0) return

    setFiredReminderKeys((prev) => {
      const next = new Set(prev)
      for (const k of newlyFired) next.add(k)
      saveLocalReminderLogs(next)
      return next
    })
  }, [preferences.browserNotificationsEnabled, unfiredReminders])

  const handleSaveMember = async (
    input: BirthdayMemberInput,
    existingId?: string
  ): Promise<boolean> => {
    const nowIso = new Date().toISOString()
    const previousMembers = members

    let savedMember: BirthdayMember
    let nextMembers: BirthdayMember[]

    if (existingId) {
      const existing = members.find((m) => m.id === existingId)
      if (!existing) return false
      savedMember = { ...existing, ...input, updatedAt: nowIso }
      nextMembers = members.map((m) => (m.id === existingId ? savedMember : m))
    } else {
      savedMember = {
        id: crypto.randomUUID(),
        ...input,
        createdAt: nowIso,
        updatedAt: nowIso,
      }
      nextMembers = [...members, savedMember]
    }

    // Optimistic update
    setMembers(nextMembers)
    saveLocalMembers(nextMembers)

    if (user) {
      setSyncStatus('syncing')
      try {
        if (existingId) {
          await updateCloudMember(savedMember)
        } else {
          await upsertCloudMembers([savedMember])
        }
        setSyncStatus('synced')
      } catch (err) {
        logger.error('cloud_member_save_failed', { err })
        setMembers(previousMembers)
        saveLocalMembers(previousMembers)
        setSyncStatus('error')
        showToast('error', 'Failed to save to cloud. Changes were reverted.')
        return false
      }
    }

    showToast('success', existingId ? 'Birthday updated.' : 'Birthday added.')
    return true
  }

  const handleDeleteMember = async (member: BirthdayMember) => {
    const previousMembers = members
    const nextMembers = members.filter((m) => m.id !== member.id)
    setMembers(nextMembers)
    saveLocalMembers(nextMembers)

    if (user) {
      setSyncStatus('syncing')
      try {
        await deleteCloudMember(member.id)
        setSyncStatus('synced')
      } catch (err) {
        logger.error('cloud_member_delete_failed', { err })
        setMembers(previousMembers)
        saveLocalMembers(previousMembers)
        setSyncStatus('error')
        showToast('error', 'Failed to delete from cloud. Restored entry.')
        return
      }
    }

    showToast('info', `Removed ${member.name}.`, member)
  }

  const handleUndoDelete = async (member: BirthdayMember) => {
    setToast(null)
    const nextMembers = [...members, member]
    setMembers(nextMembers)
    saveLocalMembers(nextMembers)
    if (user) {
      try {
        await upsertCloudMembers([member])
      } catch (err) {
        logger.error('undo_delete_cloud_failed', { err })
        showToast('error', 'Could not restore to cloud.')
      }
    }
  }

  const handleUpdatePreferences = async (nextPrefs: UserPreferences) => {
    setPreferences(nextPrefs)
    saveLocalPreferences(nextPrefs)
    if (user) {
      try {
        await upsertCloudPreferences(nextPrefs)
      } catch (err) {
        logger.warn('cloud_prefs_save_failed', { err })
        showToast('error', 'Saved preferences locally; cloud update failed.')
      }
    }
  }

  const handleExportAllIcs = () => {
    if (members.length === 0) return
    const content = generateIcsContent(members, preferences)
    downloadIcsFile('deeday-birthdays.ics', content)
    showToast('success', 'Exported calendar (.ics) with reminders.')
  }

  const handleExportSingleIcs = (member: BirthdayMember) => {
    const content = generateIcsContent([member], preferences)
    const slug = member.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'birthday'
    downloadIcsFile(`${slug}-birthday.ics`, content)
  }

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(members, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'deeday-backup.json'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    showToast('success', 'Downloaded JSON backup.')
  }

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text()
      const parsed = parseStoredMembers(text)
      if (parsed.corrupted) {
        showToast('error', 'Invalid JSON backup file.')
        return
      }
      const newOnes = computeGuestMergeMembers(parsed.members, members)
      if (newOnes.length === 0) {
        showToast('info', 'All birthdays in this file are already in your list.')
        return
      }
      const nextMembers = [...members, ...newOnes]
      setMembers(nextMembers)
      saveLocalMembers(nextMembers)
      if (user) {
        await upsertCloudMembers(newOnes)
      }
      showToast('success', `Imported ${newOnes.length} birthday${newOnes.length === 1 ? '' : 's'}.`)
    } catch (err) {
      logger.error('json_import_failed', { err })
      showToast('error', 'Failed to import JSON file.')
    }
  }

  const handleAuthenticated = async (authedUser: AuthUser) => {
    setUser(authedUser)
    showToast('success', 'Signed in! Syncing your birthdays...')
    await syncFromCloud()
  }

  const handleSignOut = async () => {
    try {
      await signOutSession()
    } catch (err) {
      logger.warn('sign_out_failed', { err })
    }
    setUser(null)
    setSyncStatus('local')
    setMembers([])
    saveLocalMembers([])
    setEditingMember(null)
    setSearchTerm('')
    setSelectedTag('all')
    setBannerDismissed(false)
    showToast('info', 'Signed out. Cleared session data.')
  }

  const allTags = useMemo(() => extractUniqueTags(members), [members])

  // Auto-reset stale tag selection if the last member with that tag was edited or deleted
  useEffect(() => {
    if (
      selectedTag !== 'all' &&
      !allTags.some((t) => t.toLowerCase() === selectedTag.trim().toLowerCase())
    ) {
      setSelectedTag('all')
    }
  }, [allTags, selectedTag])

  const membersWithCalc = useMemo<MemberWithCalc[]>(() => {
    return members.map((member) => ({
      member,
      calc: calculateBirthdayInfo(member, preferences),
    }))
  }, [members, preferences])

  const filteredAndSorted = useMemo(
    () =>
      filterAndSortMembers(membersWithCalc, {
        searchTerm,
        activeTab,
        eventTypeFilter,
        selectedTag,
        sortBy,
      }),
    [membersWithCalc, searchTerm, activeTab, eventTypeFilter, selectedTag, sortBy]
  )

  const renderSyncBadge = () => {
    if (!user) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300">
          <CloudOff className="h-3.5 w-3.5" />
          Local only
        </span>
      )
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
          <Cloud className="h-3.5 w-3.5 animate-pulse" />
          Syncing...
        </span>
      )
    }
    if (syncStatus === 'offline') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200">
          <CloudOff className="h-3.5 w-3.5" />
          Offline
        </span>
      )
    }
    if (syncStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200">
          <CloudOff className="h-3.5 w-3.5" />
          Sync error
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200">
        <Cloud className="h-3.5 w-3.5" />
        Synced
      </span>
    )
  }

  const showHero = view === 'landing' || !user || members.length === 0

  return (
    <div className="relative overflow-x-clip min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-pink-50 dark:from-gray-950 dark:via-gray-950 dark:to-purple-950/30 text-gray-900 dark:text-gray-100">
      <CelebrationOverlay />
      <header className="sticky top-0 z-30 overflow-hidden bg-white/75 dark:bg-slate-950/75 backdrop-blur-lg border-b border-purple-200/60 dark:border-purple-400/15 shadow-[inset_0_-1px_0_0_rgba(255,255,255,0.45)] dark:shadow-[inset_0_-1px_0_0_rgba(255,255,255,0.08)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 header-streaks" />
        <div className="relative z-10 max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setView('landing')}
            aria-label="Go to Deeday landing page"
            className="flex items-center gap-2.5 text-left cursor-pointer group rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <div className="p-2 rounded-xl bg-purple-600 group-hover:bg-purple-700 text-white shadow-sm transition">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#4c1d95] dark:text-purple-100 group-hover:text-purple-700 dark:group-hover:text-white leading-tight transition">
                Deeday
              </h1>
              <p className="text-xs text-gray-600 dark:text-gray-300">Never miss a special day</p>
            </div>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {renderSyncBadge()}

            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/60 text-xs font-medium text-purple-800 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/70"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign in to sync
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open preferences and export"
              className="p-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingMember(null)
                setMemberModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 text-sm font-medium shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Add Special Day
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-4 py-6 space-y-6">
        {showHero && (
          <section
            aria-label="Welcome to Deeday"
            className="relative overflow-hidden rounded-3xl border border-purple-100 dark:border-gray-800 bg-white/90 dark:bg-gray-900/85 backdrop-blur-sm shadow-sm p-6 sm:p-8"
          >
            {/* Subtle ambient blurred backdrop */}
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0"
            >
              <img
                src="/images/hero-image.webp"
                alt=""
                className="w-full h-full object-cover opacity-[0.14] dark:opacity-[0.10] blur-2xl scale-105 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_80%)]"
              />
            </div>

            <div className="relative z-10 grid md:grid-cols-12 items-center gap-6">
              <div className="md:col-span-7 space-y-3">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200">
                  <Sparkles className="h-3.5 w-3.5" />
                  Private &amp; Timezone-Safe
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
                  Celebrate every milestone, right on time.
                </h2>
                <p className="text-sm text-gray-700 dark:text-gray-300 max-w-xl">
                  Keep track of family and friends&apos; birthdays with leap-day rules, gift
                  ideas, calendar exports, and encrypted cloud sync.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(null)
                      setMemberModalOpen(true)
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 text-sm font-medium shadow-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Add Special Day
                  </button>
                  {view === 'landing' && (
                    <button
                      type="button"
                      onClick={() => setView('dashboard')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white/90 dark:bg-gray-800 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium"
                    >
                      View Directory
                    </button>
                  )}
                  {!user && (
                    <button
                      type="button"
                      onClick={() => setAuthOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-purple-200 dark:border-purple-800 bg-white/90 dark:bg-gray-800 text-purple-800 dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-gray-700 text-sm font-medium"
                    >
                      <LogIn className="h-4 w-4" />
                      Sign in to sync
                    </button>
                  )}
                </div>
              </div>

              <div className="md:col-span-5">
                <img
                  src="/images/hero-image.webp"
                  alt="Deeday keepsake calendar and family celebration"
                  className="w-full h-44 sm:h-52 md:h-56 object-cover rounded-2xl shadow-lg border border-white/80 dark:border-gray-700/80"
                />
              </div>
            </div>
          </section>
        )}

        {!bannerDismissed && dueReminders.length > 0 && (
          <section
            aria-label="Upcoming birthday reminders"
            className="bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-2xl p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <Bell className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-sm">
                  {dueReminders.length} active birthday reminder
                  {dueReminders.length === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-purple-100">
                  {dueReminders
                    .slice(0, 3)
                    .map((r) =>
                      r.offsetDays === 0
                        ? `${r.member.name} (Today!)`
                        : `${r.member.name} (in ${r.offsetDays}d)`
                    )
                    .join(' • ')}
                  {dueReminders.length > 3 ? ` • +${dueReminders.length - 3} more` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportAllIcs}
                className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-medium"
              >
                Add to Calendar (.ics)
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                className="px-2.5 py-1.5 rounded-lg text-xs text-purple-100 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </section>
        )}

        <section className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-purple-100 dark:border-gray-800 p-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search birthdays"
                placeholder="Search by name, relationship, tag, or gift idea..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by event type"
                value={eventTypeFilter}
                onChange={(e) => setEventTypeFilter(e.target.value as EventTypeFilter)}
                className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="all">All Events</option>
                <option value="birthday">Birthdays</option>
                <option value="anniversary">Anniversaries</option>
                <option value="special_day">Special Days</option>
              </select>

              {allTags.length > 0 && (
                <select
                  aria-label="Filter by tag"
                  value={selectedTag}
                  onChange={(e) => setSelectedTag(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">All tags</option>
                  {allTags.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Sort birthdays"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="soonest">Sort: Soonest</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="age">Sort: Turning Age</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Birthday filters">
            {(
              [
                { id: 'all', label: `All (${members.length})` },
                { id: 'today', label: 'Today' },
                { id: 'month', label: 'This Month' },
                { id: 'upcoming', label: 'Next 30 Days' },
                { id: 'recent', label: 'Recent (7d)' },
              ] as { id: FilterTab; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                  activeTab === tab.id
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-4" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-32 rounded-2xl bg-white dark:bg-gray-900 border border-purple-100 dark:border-gray-800 p-4 animate-pulse"
              />
            ))}
          </div>
        ) : members.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-dashed border-purple-200 dark:border-gray-700 p-10 text-center space-y-3">
            <Gift className="h-10 w-10 text-purple-400 mx-auto" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">No birthdays added yet</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md mx-auto">
              Add your family and friends to get accurate countdowns, leap-day handling, gift ideas,
              and calendar reminders.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingMember(null)
                setMemberModalOpen(true)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 text-sm font-medium"
            >
              <Plus className="h-4 w-4" />
              Add your first birthday
            </button>
          </div>
        ) : filteredAndSorted.length === 0 ? (
          <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 text-center space-y-2">
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">No birthdays match your filters</p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('')
                setActiveTab('all')
                setEventTypeFilter('all')
                setSelectedTag('all')
              }}
              className="text-xs font-medium text-purple-700 dark:text-purple-300 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div
            key={`${activeTab}-${eventTypeFilter}-${selectedTag}-${sortBy}`}
            className="grid sm:grid-cols-2 gap-4"
          >
            {filteredAndSorted.map(({ member, calc }, index) => {
              const eventType = member.eventType ?? 'birthday'
              const milestoneText = formatMilestoneText(
                eventType,
                calc.turningAge,
                calc.isToday
              )
              const ageTheme = getAgeTheme({
                member,
                turningAge: calc.turningAge,
                isToday: calc.isToday,
              })
              return (
              <article
                key={member.id}
                style={{
                  ...ageTheme.style,
                  animationDelay: `${Math.min(index * 45, 360)}ms`,
                }}
                className={`bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-3 milestone-card-enter ${ageTheme.cardClass} ${
                  calc.isToday
                    ? 'ring-2 ring-pink-300 dark:ring-pink-800/70'
                    : ''
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        aria-hidden="true"
                        className={`h-10 w-10 rounded-full shrink-0 inline-flex items-center justify-center text-xs font-bold ${ageTheme.avatarClass}`}
                      >
                        {getInitials(member.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          {eventType === 'anniversary' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              <Heart className="h-3 w-3" />
                              Anniversary
                            </span>
                          ) : eventType === 'special_day' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              <Star className="h-3 w-3" />
                              {member.eventLabel || 'Special Day'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                              <Cake className="h-3 w-3" />
                              Birthday
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${ageTheme.badgeClass}`}
                          >
                            {ageTheme.badgeText}
                          </span>
                          {calc.isLeapDayBirthday && (
                            <span
                              title="Leap-day date (Feb 29)"
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200"
                            >
                              Leap Day
                            </span>
                          )}
                        </div>
                        <h2 className="font-bold text-gray-900 dark:text-gray-100 text-base truncate">
                          {member.name}
                        </h2>
                        <p className="text-xs text-gray-600 dark:text-gray-400">{member.relationship}</p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        calc.isToday
                          ? 'bg-pink-600 text-white'
                          : calc.daysUntil <= 7
                            ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {calc.isToday
                        ? 'Today!'
                        : calc.daysUntil === 1
                          ? 'Tomorrow'
                          : `${calc.daysUntil} days`}
                    </span>
                  </div>

                  <p className="text-sm text-purple-800 dark:text-purple-300 font-medium flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-purple-500 dark:text-purple-400" />
                    <span>{calc.formattedDate}</span>
                    {milestoneText && (
                      <span className="text-gray-600 dark:text-gray-400 font-normal">
                        • {milestoneText}
                      </span>
                    )}
                  </p>

                  {calc.isRecent && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Celebrated {calc.daysSinceLast} day{calc.daysSinceLast === 1 ? '' : 's'} ago
                    </p>
                  )}

                  {member.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {member.tags.map((tag) => {
                        const isTagActive =
                          selectedTag !== 'all' &&
                          selectedTag.trim().toLowerCase() === tag.trim().toLowerCase()
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={isTagActive}
                            onClick={() => setSelectedTag(isTagActive ? 'all' : tag)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] transition ${
                              isTagActive
                                ? 'bg-purple-600 text-white'
                                : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60'
                            }`}
                          >
                            <Tag className="h-2.5 w-2.5" />
                            {tag}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {member.giftIdeas.length > 0 && (
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      <span className="font-medium text-gray-700 dark:text-gray-300">Gifts:</span>{' '}
                      {member.giftIdeas.join(', ')}
                    </p>
                  )}

                  {member.notes && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2">{member.notes}</p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => handleExportSingleIcs(member)}
                    aria-label={`Export ${member.name}'s birthday to calendar`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .ics
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMember(member)
                      setMemberModalOpen(true)
                    }}
                    aria-label={`Edit ${member.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/60"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteMember(member)}
                    aria-label={`Delete ${member.name}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </article>
              )
            })}
          </div>
        )}
      </main>

      <footer className="relative z-10 mt-12 overflow-hidden bg-white/60 dark:bg-gray-950/65 backdrop-blur-lg border-t border-black/10 dark:border-white/15 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)] py-5 px-4 text-center">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 footer-streaks" />
        <div className="relative z-10 max-w-5xl mx-auto space-y-1">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100">
            © {new Date().getFullYear()} Deeday • James Phillip De Guzman. All rights reserved.
          </p>
          <p className="text-xs text-gray-700 dark:text-gray-300">
            Timezone: {preferences.timezone} • Leap-day rule:{' '}
            {preferences.leapDayPolicy === 'feb28' ? 'Feb 28' : 'Mar 1'}
          </p>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-xl shadow-lg px-4 py-3 text-sm font-medium flex items-center gap-3 ${
            toast.type === 'error'
              ? 'bg-red-600 text-white'
              : toast.type === 'success'
                ? 'bg-emerald-700 text-white'
                : 'bg-gray-900 text-white'
          }`}
        >
          <span>{toast.message}</span>
          {toast.undoMember && (
            <button
              type="button"
              onClick={() => void handleUndoDelete(toast.undoMember!)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/20 hover:bg-white/30 text-xs"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          )}
        </div>
      )}

      <MemberModal
        isOpen={memberModalOpen}
        editingMember={editingMember}
        onClose={() => setMemberModalOpen(false)}
        onSave={handleSaveMember}
      />

      <SettingsModal
        isOpen={settingsOpen}
        preferences={preferences}
        theme={theme}
        memberCount={members.length}
        isAdmin={Boolean(user?.isAdmin)}
        onClose={() => setSettingsOpen(false)}
        onUpdatePreferences={(next) => void handleUpdatePreferences(next)}
        onUpdateTheme={handleUpdateTheme}
        onExportAllIcs={handleExportAllIcs}
        onExportJson={handleExportJson}
        onImportJson={(file) => void handleImportJson(file)}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(authedUser) => void handleAuthenticated(authedUser)}
      />
    </div>
  )
}

export default App
