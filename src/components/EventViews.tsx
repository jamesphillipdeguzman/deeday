import { useEffect, useRef, useState } from 'react'
import {
  Cake,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Heart,
  Sparkles,
  Star,
  Tag,
  Trash2,
} from 'lucide-react'
import type { BirthdayMember } from '../types/birthday'
import { getAgeTheme, getInitials } from '../lib/ageTheme'
import { formatMilestoneText } from '../lib/birthday'
import type { MemberWithCalc } from '../lib/filterSort'

export type ViewMode = 'grid' | 'list' | 'carousel'

interface EventViewsProps {
  items: MemberWithCalc[]
  viewMode: ViewMode
  filterKey: string
  selectedTag: string
  onToggleTag: (tag: string) => void
  onEdit: (member: BirthdayMember) => void
  onDelete: (member: BirthdayMember) => void
  onExportIcs: (member: BirthdayMember) => void
}

function EventTypeBadge({ member }: { member: BirthdayMember }) {
  const eventType = member.eventType ?? 'birthday'
  if (eventType === 'anniversary') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
        <Heart className="h-3 w-3" />
        Anniversary
      </span>
    )
  }
  if (eventType === 'special_day') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
        <Star className="h-3 w-3" />
        {member.eventLabel || 'Special Day'}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
      <Cake className="h-3 w-3" />
      Birthday
    </span>
  )
}

function CountdownBadge({ isToday, daysUntil }: { isToday: boolean; daysUntil: number }) {
  return (
    <span
      className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${
        isToday
          ? 'bg-pink-600 text-white'
          : daysUntil <= 7
            ? 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'
      }`}
    >
      {isToday ? 'Today!' : daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`}
    </span>
  )
}

function CardActions({
  member,
  onExportIcs,
  onEdit,
  onDelete,
  compact = false,
}: {
  member: BirthdayMember
  onExportIcs: (m: BirthdayMember) => void
  onEdit: (m: BirthdayMember) => void
  onDelete: (m: BirthdayMember) => void
  compact?: boolean
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => onExportIcs(member)}
        aria-label={`Export ${member.name}'s birthday to calendar`}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
      >
        <Download className="h-3.5 w-3.5" />
        {!compact && '.ics'}
      </button>
      <button
        type="button"
        onClick={() => onEdit(member)}
        aria-label={`Edit ${member.name}`}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/60"
      >
        <Edit3 className="h-3.5 w-3.5" />
        {!compact && 'Edit'}
      </button>
      <button
        type="button"
        onClick={() => onDelete(member)}
        aria-label={`Delete ${member.name}`}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
      >
        <Trash2 className="h-3.5 w-3.5" />
        {!compact && 'Delete'}
      </button>
    </div>
  )
}

function EventCardBody({
  item,
  index,
  selectedTag,
  onToggleTag,
  onEdit,
  onDelete,
  onExportIcs,
  extraClassName = '',
  extraStyle,
}: {
  item: MemberWithCalc
  index: number
  selectedTag: string
  onToggleTag: (tag: string) => void
  onEdit: (m: BirthdayMember) => void
  onDelete: (m: BirthdayMember) => void
  onExportIcs: (m: BirthdayMember) => void
  extraClassName?: string
  extraStyle?: React.CSSProperties
}) {
  const { member, calc } = item
  const eventType = member.eventType ?? 'birthday'
  const milestoneText = formatMilestoneText(eventType, calc.turningAge, calc.isToday)
  const ageTheme = getAgeTheme({
    member,
    turningAge: calc.turningAge,
    isToday: calc.isToday,
  })

  return (
    <article
      style={{
        ...ageTheme.style,
        animationDelay: `${Math.min(index * 45, 360)}ms`,
        ...extraStyle,
      }}
      className={`bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-3 milestone-card-enter ${ageTheme.cardClass} ${
        calc.isToday ? 'ring-2 ring-pink-300 dark:ring-pink-800/70' : ''
      } ${extraClassName}`}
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
                <EventTypeBadge member={member} />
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

          <CountdownBadge isToday={calc.isToday} daysUntil={calc.daysUntil} />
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
                  onClick={() => onToggleTag(isTagActive ? 'all' : tag)}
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

      <div className="flex items-center justify-end pt-2 border-t border-gray-100 dark:border-gray-800">
        <CardActions
          member={member}
          onExportIcs={onExportIcs}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </div>
    </article>
  )
}

export function EventViews({
  items,
  viewMode,
  filterKey,
  selectedTag,
  onToggleTag,
  onEdit,
  onDelete,
  onExportIcs,
}: EventViewsProps) {
  const [activeSlide, setActiveSlide] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const slideRefs = useRef<(HTMLDivElement | null)[]>([])

  // Reset carousel index to 0 whenever the filtered/sorted list changes
  useEffect(() => {
    setActiveSlide(0)
    if (trackRef.current && typeof trackRef.current.scrollTo === 'function') {
      trackRef.current.scrollTo({ left: 0, behavior: 'auto' })
    }
  }, [filterKey, items.length])

  const goToSlide = (nextIndex: number) => {
    if (items.length === 0) return
    const clamped = Math.max(0, Math.min(items.length - 1, nextIndex))
    setActiveSlide(clamped)
    const target = slideRefs.current[clamped]
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
    }
  }

  if (viewMode === 'list') {
    return (
      <div key={`list-${filterKey}`} className="space-y-2.5">
        {items.map(({ member, calc }, index) => {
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
                borderLeftWidth: '4px',
                borderLeftColor: 'var(--stage-accent)',
                animationDelay: `${Math.min(index * 30, 270)}ms`,
              }}
              className={`bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm rounded-xl border p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 milestone-card-enter ${ageTheme.cardClass} ${
                calc.isToday ? 'ring-2 ring-pink-300 dark:ring-pink-800/70' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  aria-hidden="true"
                  className={`h-10 w-10 rounded-full shrink-0 inline-flex items-center justify-center text-xs font-bold ${ageTheme.avatarClass}`}
                >
                  {getInitials(member.name)}
                </div>

                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-bold text-gray-900 dark:text-gray-100 text-sm sm:text-base truncate">
                      {member.name}
                    </h2>
                    <EventTypeBadge member={member} />
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${ageTheme.badgeClass}`}
                    >
                      {ageTheme.badgeText}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {member.relationship} • {calc.formattedDate}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                <CountdownBadge isToday={calc.isToday} daysUntil={calc.daysUntil} />
                <CardActions
                  member={member}
                  onExportIcs={onExportIcs}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  compact
                />
              </div>
            </article>
          )
        })}
      </div>
    )
  }

  if (viewMode === 'carousel') {
    return (
      <section
        aria-label="Birthday spotlight carousel"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault()
            goToSlide(activeSlide + 1)
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault()
            goToSlide(activeSlide - 1)
          }
        }}
        className="space-y-4 focus:outline-none"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-gray-600 dark:text-gray-400">
            {activeSlide + 1} / {items.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToSlide(activeSlide - 1)}
              disabled={activeSlide <= 0}
              aria-label="Previous card"
              className="p-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => goToSlide(activeSlide + 1)}
              disabled={activeSlide >= items.length - 1}
              aria-label="Next card"
              className="p-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-3 px-2 sm:px-8 scroll-smooth"
        >
          {items.map((item, index) => {
            const isSpotlight = index === activeSlide
            return (
              <div
                key={item.member.id}
                ref={(el) => {
                  slideRefs.current[index] = el
                }}
                onClick={() => {
                  if (!isSpotlight) goToSlide(index)
                }}
                className={`snap-center shrink-0 w-[86%] sm:w-[70%] md:w-[58%] transition-all duration-300 ${
                  isSpotlight ? 'scale-[1.01] opacity-100' : 'scale-[0.97] opacity-75 cursor-pointer'
                }`}
              >
                <EventCardBody
                  item={item}
                  index={index}
                  selectedTag={selectedTag}
                  onToggleTag={onToggleTag}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onExportIcs={onExportIcs}
                  extraStyle={isSpotlight ? { boxShadow: 'var(--stage-glow)' } : undefined}
                />
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {items.map((item, idx) => (
            <button
              key={item.member.id}
              type="button"
              aria-label={`Go to slide ${idx + 1}: ${item.member.name}`}
              aria-current={idx === activeSlide ? 'true' : undefined}
              onClick={() => goToSlide(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === activeSlide
                  ? 'w-6 bg-purple-600 dark:bg-purple-400'
                  : 'w-2 bg-gray-300 dark:bg-gray-700 hover:bg-gray-400'
              }`}
            />
          ))}
        </div>
      </section>
    )
  }

  return (
    <div key={`grid-${filterKey}`} className="grid sm:grid-cols-2 gap-4">
      {items.map((item, index) => (
        <EventCardBody
          key={item.member.id}
          item={item}
          index={index}
          selectedTag={selectedTag}
          onToggleTag={onToggleTag}
          onEdit={onEdit}
          onDelete={onDelete}
          onExportIcs={onExportIcs}
        />
      ))}
    </div>
  )
}
