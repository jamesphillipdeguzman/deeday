import React, { useRef, useState } from 'react'
import {
  Bell,
  Calendar,
  Download,
  FileSpreadsheet,
  Monitor,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
  X,
} from 'lucide-react'
import type { LeapDayPolicy, UserPreferences } from '../types/birthday'
import { getDefaultTimezone } from '../lib/birthday'
import {
  getBrowserNotificationStatus,
  requestBrowserNotificationPermission,
} from '../lib/reminders'
import { downloadAdminExport } from '../lib/storage'
import type { ThemePreference } from '../lib/theme'
import { ALLOWED_REMINDER_OFFSETS } from '../lib/validation'

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Manila',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
]

interface SettingsModalProps {
  isOpen: boolean
  preferences: UserPreferences
  theme: ThemePreference
  memberCount: number
  isAdmin: boolean
  onClose: () => void
  onUpdatePreferences: (next: UserPreferences) => void
  onUpdateTheme: (next: ThemePreference) => void
  onExportAllIcs: () => void
  onExportJson: () => void
  onImportJson: (file: File) => void
}

export function SettingsModal({
  isOpen,
  preferences,
  theme,
  memberCount,
  isAdmin,
  onClose,
  onUpdatePreferences,
  onUpdateTheme,
  onExportAllIcs,
  onExportJson,
  onImportJson,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [adminExporting, setAdminExporting] = useState<'csv' | 'json' | null>(null)
  const [adminExportError, setAdminExportError] = useState('')
  if (!isOpen) return null

  const handleAdminExport = async (format: 'csv' | 'json') => {
    setAdminExportError('')
    setAdminExporting(format)
    try {
      await downloadAdminExport(format)
    } catch (err) {
      setAdminExportError(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setAdminExporting(null)
    }
  }

  const defaultTz = getDefaultTimezone()
  const tzOptions = COMMON_TIMEZONES.includes(preferences.timezone)
    ? COMMON_TIMEZONES
    : [preferences.timezone, ...COMMON_TIMEZONES]
  const finalTzOptions = tzOptions.includes(defaultTz) ? tzOptions : [defaultTz, ...tzOptions]

  const notifStatus = getBrowserNotificationStatus()

  const toggleOffset = (offset: number) => {
    const exists = preferences.reminderOffsets.includes(offset)
    const nextOffsets = exists
      ? preferences.reminderOffsets.filter((o) => o !== offset)
      : [...preferences.reminderOffsets, offset].sort((a, b) => b - a)
    onUpdatePreferences({ ...preferences, reminderOffsets: nextOffsets })
  }

  const handleToggleBrowserNotifs = async () => {
    if (preferences.browserNotificationsEnabled) {
      onUpdatePreferences({ ...preferences, browserNotificationsEnabled: false })
      return
    }
    const perm = await requestBrowserNotificationPermission()
    if (perm === 'granted') {
      onUpdatePreferences({ ...preferences, browserNotificationsEnabled: true })
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onImportJson(file)
      e.target.value = ''
    }
  }

  const themeOptions: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', Icon: Sun },
    { value: 'dark', label: 'Dark', Icon: Moon },
    { value: 'system', label: 'System', Icon: Monitor },
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-white dark:bg-gray-900 dark:border dark:border-gray-800 rounded-2xl shadow-xl max-w-lg w-full p-6 my-8 space-y-6">
        <div className="flex items-center justify-between">
          <h2 id="settings-modal-title" className="text-xl font-bold text-gray-900 dark:text-gray-100">
            Preferences &amp; Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Theme Switcher */}
          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Appearance
            </span>
            <div
              role="group"
              aria-label="Theme preference"
              className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-gray-100 dark:bg-gray-800"
            >
              {themeOptions.map(({ value, label, Icon }) => {
                const active = theme === value
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateTheme(value)}
                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition ${
                      active
                        ? 'bg-white dark:bg-gray-900 text-purple-700 dark:text-purple-300 shadow-sm'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="pref-timezone"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
            >
              Timezone
            </label>
            <select
              id="pref-timezone"
              value={preferences.timezone}
              onChange={(e) => onUpdatePreferences({ ...preferences, timezone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              {finalTzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz} {tz === defaultTz ? '(Browser local)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Leap-Day (Feb 29) in Non-Leap Years
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'feb28', label: 'Celebrate Feb 28' },
                  { value: 'mar1', label: 'Celebrate Mar 1' },
                ] as { value: LeapDayPolicy; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({ ...preferences, leapDayPolicy: opt.value })
                  }
                  className={`px-3 py-2 rounded-lg border text-sm font-medium transition ${
                    preferences.leapDayPolicy === opt.value
                      ? 'border-purple-600 bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-200'
                      : 'border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Reminder Schedule
            </span>
            <div className="flex flex-wrap gap-2">
              {ALLOWED_REMINDER_OFFSETS.map((offset) => {
                const active = preferences.reminderOffsets.includes(offset)
                const label = offset === 0 ? 'Day of' : `${offset}d before`
                return (
                  <button
                    key={offset}
                    type="button"
                    onClick={() => toggleOffset(offset)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? 'bg-purple-600 text-white border-purple-600'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700">
            <div className="pr-3">
              <p className="text-sm font-medium text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                Browser Notifications
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {notifStatus === 'unsupported'
                  ? 'Not supported in this browser — use .ics calendar alarms below.'
                  : notifStatus === 'denied'
                    ? 'Blocked in browser settings — use in-app banner or .ics export.'
                    : 'Get desktop/mobile alerts when you open Deeday.'}
              </p>
            </div>
            <button
              type="button"
              disabled={notifStatus === 'unsupported' || notifStatus === 'denied'}
              onClick={handleToggleBrowserNotifs}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition disabled:opacity-50 ${
                preferences.browserNotificationsEnabled
                  ? 'bg-purple-600 text-white'
                  : 'bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
            >
              {preferences.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>
        </div>

        <div className="border-t border-gray-200 dark:border-gray-800 pt-4 space-y-2">
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Calendar &amp; Backup</p>
          <div className="grid sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={memberCount === 0}
              onClick={onExportAllIcs}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 hover:bg-purple-100 dark:hover:bg-purple-900/60 disabled:opacity-50 text-xs font-medium"
            >
              <Calendar className="h-4 w-4" />
              Export .ics
            </button>
            <button
              type="button"
              disabled={memberCount === 0}
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 text-xs font-medium"
            >
              <Download className="h-4 w-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 text-xs font-medium"
            >
              <Upload className="h-4 w-4" />
              Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="border-t border-gray-200 dark:border-gray-800 pt-4 space-y-2">
            <p className="text-sm font-medium text-purple-800 dark:text-purple-300 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4" />
              Data Export (Admin)
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Download decrypted Neon records directly from the server.
            </p>
            <div className="grid sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={adminExporting !== null}
                onClick={() => void handleAdminExport('csv')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 text-xs font-medium"
              >
                <FileSpreadsheet className="h-4 w-4" />
                {adminExporting === 'csv' ? 'Exporting CSV...' : 'Export CSV'}
              </button>
              <button
                type="button"
                disabled={adminExporting !== null}
                onClick={() => void handleAdminExport('json')}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-purple-300 dark:border-purple-700 text-purple-800 dark:text-purple-200 hover:bg-purple-50 dark:hover:bg-purple-950/60 disabled:opacity-50 text-xs font-medium"
              >
                <Download className="h-4 w-4" />
                {adminExporting === 'json' ? 'Exporting JSON...' : 'Export JSON (Decrypted)'}
              </button>
            </div>
            {adminExportError && (
              <p className="text-xs text-red-600 dark:text-red-400">{adminExportError}</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
