import React, { useEffect, useState } from 'react'
import { Cake, Heart, Plus, Star, X } from 'lucide-react'
import type { BirthdayMember, BirthdayMemberInput, EventType } from '../types/birthday'
import { getAgeTheme, getInitials } from '../lib/ageTheme'
import { daysInMonth } from '../lib/birthday'
import { validateMemberInput } from '../lib/validation'

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

interface MemberModalProps {
  isOpen: boolean
  editingMember: BirthdayMember | null
  onClose: () => void
  onSave: (input: BirthdayMemberInput, existingId?: string) => Promise<boolean>
}

export function MemberModal({ isOpen, editingMember, onClose, onSave }: MemberModalProps) {
  const [eventType, setEventType] = useState<EventType>('birthday')
  const [eventLabel, setEventLabel] = useState('')
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [birthMonth, setBirthMonth] = useState(1)
  const [birthDay, setBirthDay] = useState(1)
  const [knowBirthYear, setKnowBirthYear] = useState(true)
  const [birthYear, setBirthYear] = useState('')
  const [tagsText, setTagsText] = useState('')
  const [notes, setNotes] = useState('')
  const [giftIdeas, setGiftIdeas] = useState<string[]>([])
  const [giftDraft, setGiftDraft] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    if (editingMember) {
      setEventType(editingMember.eventType ?? 'birthday')
      setEventLabel(editingMember.eventLabel ?? '')
      setName(editingMember.name)
      setRelationship(editingMember.relationship)
      setBirthMonth(editingMember.birthMonth)
      setBirthDay(editingMember.birthDay)
      setKnowBirthYear(editingMember.birthYear !== null)
      setBirthYear(editingMember.birthYear !== null ? String(editingMember.birthYear) : '')
      setTagsText(editingMember.tags.join(', '))
      setNotes(editingMember.notes)
      setGiftIdeas(editingMember.giftIdeas)
    } else {
      setEventType('birthday')
      setEventLabel('')
      setName('')
      setRelationship('')
      setBirthMonth(1)
      setBirthDay(1)
      setKnowBirthYear(true)
      setBirthYear('')
      setTagsText('')
      setNotes('')
      setGiftIdeas([])
    }
    setGiftDraft('')
    setErrors({})
    setSubmitting(false)
  }, [isOpen, editingMember])

  if (!isOpen) return null

  const maxDays = daysInMonth(
    knowBirthYear && /^\d{4}$/.test(birthYear) ? Number(birthYear) : 2024,
    birthMonth
  )

  const handleAddGiftIdea = () => {
    const trimmed = giftDraft.trim()
    if (!trimmed) return
    setGiftIdeas((prev) => [...prev, trimmed])
    setGiftDraft('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const parsedYear = knowBirthYear
      ? birthYear.trim() === ''
        ? NaN
        : Number(birthYear.trim())
      : null

    if (knowBirthYear && !Number.isInteger(parsedYear)) {
      setErrors({ birthYear: 'Enter a valid 4-digit birth year or uncheck "Know birth year"' })
      return
    }

    const input: BirthdayMemberInput = {
      name,
      eventType,
      eventLabel: eventType === 'special_day' ? eventLabel.trim() || null : null,
      relationship,
      birthMonth,
      birthDay,
      birthYear: parsedYear,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      notes,
      giftIdeas: giftDraft.trim() ? [...giftIdeas, giftDraft.trim()] : giftIdeas,
    }

    const validation = validateMemberInput(input)
    if (!validation.success) {
      setErrors(validation.errors)
      return
    }

    setSubmitting(true)
    const ok = await onSave(validation.data, editingMember?.id)
    setSubmitting(false)
    if (ok) {
      onClose()
    }
  }

  const typeLabel =
    eventType === 'anniversary'
      ? 'Anniversary'
      : eventType === 'special_day'
        ? 'Special Day'
        : 'Birthday'

  const namePlaceholder =
    eventType === 'anniversary'
      ? 'e.g., James & Angel'
      : eventType === 'special_day'
        ? 'e.g., Person or Milestone'
        : 'e.g., Maya Lin'

  const yearLabel = eventType === 'birthday' ? 'Birth Year' : 'Year'

  const eventTypes: { value: EventType; label: string; Icon: typeof Cake }[] = [
    { value: 'birthday', label: 'Birthday', Icon: Cake },
    { value: 'anniversary', label: 'Anniversary', Icon: Heart },
    { value: 'special_day', label: 'Special Day', Icon: Star },
  ]

  const parsedPreviewYear =
    knowBirthYear && /^\d{4}$/.test(birthYear.trim()) ? Number(birthYear.trim()) : null
  const previewTheme = getAgeTheme({
    eventType,
    eventLabel: eventLabel.trim() || null,
    birthMonth,
    birthDay,
    birthYear: parsedPreviewYear,
  })

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
    >
      <div className="bg-white dark:bg-gray-900 dark:border dark:border-gray-800 rounded-2xl shadow-xl max-w-lg w-full p-6 my-8">
        <div className="flex items-center justify-between mb-4">
          <h2 id="member-modal-title" className="text-xl font-bold text-gray-900 dark:text-gray-100">
            {editingMember ? `Edit ${typeLabel}` : `Add ${typeLabel}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <span className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Event Type
            </span>
            <div
              role="group"
              aria-label="Event type"
              className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-gray-100 dark:bg-gray-800"
            >
              {eventTypes.map(({ value, label, Icon }) => {
                const active = eventType === value
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setEventType(value)}
                    className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition ${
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

          {eventType === 'special_day' && (
            <div>
              <label
                htmlFor="member-event-label"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Event Title (optional)
              </label>
              <input
                id="member-event-label"
                type="text"
                value={eventLabel}
                onChange={(e) => setEventLabel(e.target.value)}
                maxLength={100}
                placeholder="e.g., Graduation, Memorial, Company Milestone"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="member-name" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Name *
              </label>
              <input
                id="member-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                placeholder={namePlaceholder}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {errors.name && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.name}</p>}
            </div>

            <div>
              <label
                htmlFor="member-relationship"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Relationship *
              </label>
              <input
                id="member-relationship"
                type="text"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                maxLength={60}
                placeholder="e.g., Sister, Colleague"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {errors.relationship && (
                <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.relationship}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="member-month" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Month *
              </label>
              <select
                id="member-month"
                value={birthMonth}
                onChange={(e) => {
                  const nextMonth = Number(e.target.value)
                  setBirthMonth(nextMonth)
                  const nextMax = daysInMonth(2024, nextMonth)
                  if (birthDay > nextMax) setBirthDay(nextMax)
                }}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {MONTHS.map((label, idx) => (
                  <option key={label} value={idx + 1}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="member-day" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Day *
              </label>
              <select
                id="member-day"
                value={birthDay}
                onChange={(e) => setBirthDay(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {Array.from({ length: maxDays }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              {errors.birthDay && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.birthDay}</p>}
            </div>

            <div className="col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="member-year" className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  {yearLabel}
                </label>
                <label className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={knowBirthYear}
                    onChange={(e) => setKnowBirthYear(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500"
                  />
                  Known
                </label>
              </div>
              <input
                id="member-year"
                type="number"
                disabled={!knowBirthYear}
                value={knowBirthYear ? birthYear : ''}
                onChange={(e) => setBirthYear(e.target.value)}
                min={1850}
                max={new Date().getFullYear()}
                placeholder={knowBirthYear ? 'e.g., 1994' : 'Optional'}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 disabled:bg-gray-100 dark:disabled:bg-gray-800/50 disabled:text-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              {errors.birthYear && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.birthYear}</p>}
            </div>
          </div>

          {/* Live Life-Stage Theme Preview */}
          <div
            style={previewTheme.style}
            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-800/50"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`h-8 w-8 rounded-full shrink-0 inline-flex items-center justify-center text-xs font-bold ${previewTheme.avatarClass}`}
              >
                {getInitials(name || typeLabel)}
              </span>
              <span className="text-xs text-gray-600 dark:text-gray-400 truncate">
                Live card theme preview
              </span>
            </div>
            <span
              className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${previewTheme.badgeClass}`}
            >
              {previewTheme.badgeText}
            </span>
          </div>

          <div>
            <label htmlFor="member-tags" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Tags / Groups (comma-separated)
            </label>
            <input
              id="member-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g., Family, VIP, Work"
              className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div>
            <label htmlFor="member-gift" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Gift Ideas
            </label>
            <div className="flex gap-2">
              <input
                id="member-gift"
                type="text"
                value={giftDraft}
                onChange={(e) => setGiftDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddGiftIdea()
                  }
                }}
                placeholder="Add a gift idea..."
                className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
              <button
                type="button"
                onClick={handleAddGiftIdea}
                className="px-3 py-2 rounded-lg bg-purple-100 dark:bg-purple-900/60 text-purple-700 dark:text-purple-200 hover:bg-purple-200 dark:hover:bg-purple-800 font-medium inline-flex items-center gap-1"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </div>
            {giftIdeas.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {giftIdeas.map((idea, idx) => (
                  <li
                    key={`${idea}-${idx}`}
                    className="inline-flex items-center gap-1 bg-pink-50 dark:bg-pink-950/50 text-pink-800 dark:text-pink-200 text-xs px-2.5 py-1 rounded-full border border-pink-200 dark:border-pink-800"
                  >
                    <span>{idea}</span>
                    <button
                      type="button"
                      aria-label={`Remove gift idea ${idea}`}
                      onClick={() => setGiftIdeas((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-pink-600 dark:text-pink-300 hover:text-pink-900 dark:hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <label htmlFor="member-notes" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Notes
            </label>
            <textarea
              id="member-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              placeholder="Party preferences, dietary notes, etc."
              className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            {errors.notes && <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.notes}</p>}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 font-medium"
            >
              {submitting ? 'Saving...' : editingMember ? `Save ${typeLabel}` : `Add ${typeLabel}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
