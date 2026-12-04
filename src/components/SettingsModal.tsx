import React, { useRef } from 'react'
import { Bell, Calendar, Download, Upload, X } from 'lucide-react'
import type { LeapDayPolicy, UserPreferences } from '../types/birthday'
import { getDefaultTimezone } from '../lib/birthday'
import {
  getBrowserNotificationStatus,
  requestBrowserNotificationPermission,
} from '../lib/reminders'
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
  memberCount: number
  onClose: () => void
  onUpdatePreferences: (next: UserPreferences) => void
  onExportAllIcs: () => void
  onExportJson: () => void
  onImportJson: (file: File) => void
}

export function SettingsModal({
  isOpen,
  preferences,
  memberCount,
  onClose,
  onUpdatePreferences,
  onExportAllIcs,
  onExportJson,
  onImportJson,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  if (!isOpen) return null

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 my-8 space-y-6">
        <div className="flex items-center justify-between">
          <h2 id="settings-modal-title" className="text-xl font-bold text-gray-900">
            Preferences & Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="pref-timezone" className="block text-sm font-medium text-gray-700 mb-1">
              Timezone
            </label>
            <select
              id="pref-timezone"
              value={preferences.timezone}
              onChange={(e) => onUpdatePreferences({ ...preferences, timezone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              {finalTzOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz} {tz === defaultTz ? '(Browser local)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700 mb-1">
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
                      ? 'border-purple-600 bg-purple-50 text-purple-800'
                      : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-gray-700 mb-1.5">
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
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200">
            <div className="pr-3">
              <p className="text-sm font-medium text-gray-800 flex items-center gap-1.5">
                <Bell className="h-4 w-4 text-purple-600" />
                Browser Notifications
              </p>
              <p className="text-xs text-gray-500 mt-0.5">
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
                  : 'bg-white border border-gray-300 text-gray-700 hover:bg-gray-100'
              }`}
            >
              {preferences.browserNotificationsEnabled ? 'Enabled' : 'Enable'}
            </button>
          </div>
        </div>

        <div className="border-t pt-4 space-y-2">
          <p className="text-sm font-medium text-gray-700">Calendar & Backup</p>
          <div className="grid sm:grid-cols-3 gap-2">
            <button
              type="button"
              disabled={memberCount === 0}
              onClick={onExportAllIcs}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100 disabled:opacity-50 text-xs font-medium"
            >
              <Calendar className="h-4 w-4" />
              Export .ics
            </button>
            <button
              type="button"
              disabled={memberCount === 0}
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50 text-xs font-medium"
            >
              <Download className="h-4 w-4" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 text-xs font-medium"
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
      </div>
    </div>
  )
}
