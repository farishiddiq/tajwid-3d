import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import Lembar, { tutupSetelahGeser } from './Lembar'

const html = (props: Partial<Parameters<typeof Lembar>[0]> = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <Lembar judul="Penjelasan" {...props}>
        <p>isi materi</p>
      </Lembar>
    </MemoryRouter>,
  )

describe('lembar geser', () => {
  it('tertutup di awal, isinya tetap ada di halaman (desktop menampilkannya langsung)', () => {
    expect(html()).toContain('aria-expanded="false"')
    expect(html()).toContain('isi materi')
    expect(html()).not.toContain('lembar--buka')
  })
  it('menampilkan cuplikan dari halaman, dan tombol bawaan bisa dimatikan', () => {
    const h = html({ tombol: false, intip: () => <span>cuplikan</span> })
    expect(h).toContain('cuplikan')
    expect(h).not.toContain('lembar__tombol')
  })
  it('geser pendek dan pelan tidak menutup', () => {
    expect(tutupSetelahGeser(60, 0.1, 500)).toBe(false)
  })
  it('geser jauh menutup', () => {
    expect(tutupSetelahGeser(220, 0, 500)).toBe(true)
  })
  it('sentakan cepat menutup walau jaraknya pendek', () => {
    expect(tutupSetelahGeser(60, 1, 500)).toBe(true)
  })
})
