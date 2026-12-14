import { it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { apiClient } from '../lib/api'
import Secrets from './Secrets'

it('loads on demand and replaces only the selected version', async () => {
  const user = userEvent.setup()
  const list = vi.spyOn(apiClient, 'listSecrets').mockResolvedValue([])
  const save = vi.spyOn(apiClient, 'saveSecret').mockResolvedValue({ name: 'TOKEN', version: 1 })
  render(<Secrets />)
  expect(list).not.toHaveBeenCalled()
  await user.click(screen.getByText('Manage secrets'))
  await user.type(await screen.findByLabelText(/Secret name/), 'TOKEN')
  await user.type(screen.getByLabelText(/Secret value/), 'synthetic')
  await user.click(screen.getByText('Create secret'))
  expect(save).toHaveBeenCalledWith('TOKEN', 'synthetic', 0)
  expect(screen.queryByDisplayValue('synthetic')).toBeNull()
  await user.click(await screen.findByText('Replace TOKEN'))
  await user.type(screen.getByLabelText(/New value/), 'other')
  save.mockRejectedValueOnce(new Error('conflict'))
  await user.click(screen.getByText('Save replacement'))
  expect(save).toHaveBeenCalledWith('TOKEN', 'other', 1)
  expect(await screen.findByText(/Could not save/)).toBeTruthy()
  expect(screen.getByDisplayValue('other')).toBeTruthy()
  await user.click(screen.getByText('Cancel'))
  expect(screen.queryByDisplayValue('other')).toBeNull()
  vi.restoreAllMocks()
})
