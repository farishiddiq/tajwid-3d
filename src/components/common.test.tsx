import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Kepala } from './common'

const items = [
  { id: 1, label: 'Satu' },
  { id: 2, label: 'Dua' },
  { id: 3, label: 'Tiga' },
]
const kepala = (id: string) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Kepala jenis="makhraj" base="/makhraj" id={id} items={items} />
    </MemoryRouter>,
  )

describe('kepala halaman di HP', () => {
  it('menautkan materi sebelum dan sesudahnya', () => {
    const html = kepala('2')
    expect(html).toContain('href="/makhraj/1"')
    expect(html).toContain('href="/makhraj/3"')
  })
  it('tidak menawarkan panah yang tidak ada tujuannya', () => {
    expect(kepala('1')).not.toContain('sebelumnya')
    expect(kepala('3')).not.toContain('berikutnya')
  })
})
