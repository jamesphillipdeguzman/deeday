import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

describe('Deeday UI critical flows', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('adds a birthday without a birth year, filters it, and deletes with undo', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('No birthdays added yet')).toBeInTheDocument()

    // Open Add Special Day modal
    await user.click(screen.getAllByRole('button', { name: /add special day/i })[0])

    await user.type(screen.getByLabelText(/name \*/i), 'Clara Oswald')
    await user.type(screen.getByLabelText(/relationship \*/i), 'Friend')
    await user.selectOptions(screen.getByLabelText(/month \*/i), '11')
    await user.selectOptions(screen.getByLabelText(/day \*/i), '23')

    // Uncheck "Known" birth year
    await user.click(screen.getByLabelText(/known/i))

    // Submit
    const submitButtons = screen.getAllByRole('button', { name: /^add birthday$/i })
    await user.click(submitButtons[submitButtons.length - 1])

    expect(await screen.findByText('Clara Oswald')).toBeInTheDocument()
    expect(screen.getByText('November 23')).toBeInTheDocument()

    // Search filter
    const searchInput = screen.getByLabelText(/search birthdays/i)
    await user.type(searchInput, 'nobody')
    expect(screen.getByText('No birthdays match your filters')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear filters/i }))
    expect(screen.getByText('Clara Oswald')).toBeInTheDocument()

    // Delete and Undo
    await user.click(screen.getByRole('button', { name: /delete clara oswald/i }))
    expect(screen.queryByText('Clara Oswald')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(await screen.findByText('Clara Oswald')).toBeInTheDocument()
  })

  it('toggles tag filter from card pill and auto-resets stale tag when member is deleted', async () => {
    localStorage.setItem(
      'deeday:members:v2',
      JSON.stringify([
        {
          id: '1',
          name: 'Alice',
          birthMonth: 5,
          birthDay: 10,
          birthYear: 1990,
          relationship: 'Sister',
          tags: ['Family'],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '2',
          name: 'Bob',
          birthMonth: 8,
          birthDay: 20,
          birthYear: null,
          relationship: 'Colleague',
          tags: ['Work'],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    )

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()

    // Click Family tag pill on Alice's card
    await user.click(screen.getByRole('button', { name: /^family$/i }))
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()

    // Delete Alice -> stale tag 'Family' should auto-reset to 'all' so Bob reappears
    await user.click(screen.getByRole('button', { name: /delete alice/i }))
    expect(await screen.findByText('Bob')).toBeInTheDocument()
  })

  it('reorders rendered birthday cards immediately when switching sort dropdown options', async () => {
    localStorage.setItem(
      'deeday:members:v2',
      JSON.stringify([
        {
          id: '1',
          name: 'Zoe',
          birthMonth: 12,
          birthDay: 30,
          birthYear: 1985,
          relationship: 'Friend',
          tags: [],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '2',
          name: 'Adam',
          birthMonth: 12,
          birthDay: 31,
          birthYear: null,
          relationship: 'Friend',
          tags: [],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '3',
          name: 'Maya',
          birthMonth: 12,
          birthDay: 29,
          birthYear: 2010,
          relationship: 'Friend',
          tags: [],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    )

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('Zoe')).toBeInTheDocument()

    const getCardOrder = () =>
      screen.getAllByRole('article').map((el) => el.querySelector('h2')?.textContent?.trim())

    // Default sort ('soonest')
    const sortSelect = screen.getByLabelText(/sort birthdays/i)
    expect(sortSelect).toHaveValue('soonest')

    // Switch to Name (A–Z)
    await user.selectOptions(sortSelect, 'name')
    expect(getCardOrder()).toEqual(['Adam', 'Maya', 'Zoe'])

    // Switch to Turning Age (Maya 16 -> Zoe 41 -> Adam null at bottom)
    await user.selectOptions(sortSelect, 'age')
    expect(getCardOrder()).toEqual(['Maya', 'Zoe', 'Adam'])
  })

  it('switches theme in Settings, persists to localStorage, and navigates to landing on logo click', async () => {
    const user = userEvent.setup()
    render(<App />)

    // Open Settings and toggle Dark -> Light
    await user.click(screen.getByRole('button', { name: /open preferences and export/i }))
    await user.click(screen.getByRole('button', { name: /^dark$/i }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('deeday_theme')).toBe('dark')

    await user.click(screen.getByRole('button', { name: /^light$/i }))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('deeday_theme')).toBe('light')

    await user.click(screen.getByRole('button', { name: /close settings/i }))

    // Click Deeday header brand button to navigate to landing view
    await user.click(screen.getByRole('button', { name: /go to deeday landing page/i }))
    expect(screen.getByRole('button', { name: /view directory/i })).toBeInTheDocument()
  })

  it('adds an Anniversary and Special Day, formats milestones, and filters by event type', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getAllByRole('button', { name: /add special day/i })[0])
    await user.click(screen.getByRole('button', { name: /^anniversary$/i }))
    await user.type(screen.getByLabelText(/name \*/i), 'James & Angel')
    await user.type(screen.getByLabelText(/relationship \*/i), 'Marriage')
    await user.selectOptions(screen.getByLabelText(/month \*/i), '6')
    await user.selectOptions(screen.getByLabelText(/day \*/i), '14')
    await user.type(screen.getByLabelText(/^year$/i), '2015')
    await user.click(screen.getByRole('button', { name: /^add anniversary$/i }))

    expect(await screen.findByText('James & Angel')).toBeInTheDocument()
    expect(screen.getByText(/^Anniversary$/)).toBeInTheDocument()
    expect(screen.getByText(/12th Anniversary/i)).toBeInTheDocument()

    // Filter by event type
    const typeSelect = screen.getByLabelText(/filter by event type/i)
    await user.selectOptions(typeSelect, 'birthday')
    expect(screen.queryByText('James & Angel')).not.toBeInTheDocument()

    await user.selectOptions(typeSelect, 'anniversary')
    expect(screen.getByText('James & Angel')).toBeInTheDocument()
  })

  it('switches between Grid, List, and Carousel views, persists mode, and navigates slides', async () => {
    localStorage.setItem(
      'deeday:members:v2',
      JSON.stringify([
        {
          id: '1',
          name: 'Alice',
          eventType: 'birthday',
          eventLabel: null,
          birthMonth: 5,
          birthDay: 10,
          birthYear: 1990,
          relationship: 'Sister',
          tags: [],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '2',
          name: 'Bob',
          eventType: 'birthday',
          eventLabel: null,
          birthMonth: 8,
          birthDay: 20,
          birthYear: 2018,
          relationship: 'Nephew',
          tags: [],
          notes: '',
          giftIdeas: [],
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    )

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByText('Alice')).toBeInTheDocument()

    // Switch to List view
    await user.click(screen.getByRole('button', { name: /list view/i }))
    expect(localStorage.getItem('deeday:view-mode')).toBe('list')
    expect(screen.getByText('Bob')).toBeInTheDocument()

    // Switch to Carousel view
    await user.click(screen.getByRole('button', { name: /carousel view/i }))
    expect(localStorage.getItem('deeday:view-mode')).toBe('carousel')
    expect(screen.getByText('1 / 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /next card/i }))
    expect(screen.getByText('2 / 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /previous card/i }))
    expect(screen.getByText('1 / 2')).toBeInTheDocument()
  })
})
