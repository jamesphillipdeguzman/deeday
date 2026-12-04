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

    // Open Add Birthday modal
    await user.click(screen.getByRole('button', { name: /add birthday/i }))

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
})
