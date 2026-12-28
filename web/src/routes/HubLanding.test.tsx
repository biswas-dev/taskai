import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it } from 'vitest'
import HubLanding from './HubLanding'

it('explains local use and switches the sample without an account', () => {
  render(<MemoryRouter><HubLanding /></MemoryRouter>)
  expect(screen.getByText('Sign in')).toHaveAttribute('href', '/login')
  expect(screen.getByText('Get Brain Hub')).toHaveAttribute('href','https://taskai.cc/brain-hub#brain-hub-download')
  fireEvent.click(screen.getByText('My notes'))
  expect(screen.getByText('Only you')).toBeInTheDocument()
  expect(screen.queryByText('Project team')).toBeNull()
})
