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
})
