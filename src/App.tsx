import { IconContext } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import AboutPage from './pages/About'
import AyatPage from './pages/Ayat'
import BelajarPage from './pages/Belajar'
import ComparePage from './pages/Compare'
import Home from './pages/Home'
import HukumPage from './pages/Hukum'
import { LetterPage, LettersIndex } from './pages/Letters'
import MakhrajPage from './pages/Makhraj'
import PelajaranPage, { TesTingkatPage } from './pages/Pelajaran'
import LatihanPage from './pages/Quiz'
import SifatPage from './pages/Sifat'
import TafkhimPage from './pages/Tafkhim'

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <IconContext.Provider value={{ size: 17, weight: 'regular' }}>
    <HashRouter>
      <ScrollTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="huruf" element={<LettersIndex />} />
          <Route path="huruf/:id" element={<LetterPage />} />
          <Route path="makhraj" element={<MakhrajPage />} />
          <Route path="makhraj/:id" element={<MakhrajPage />} />
          <Route path="sifat" element={<SifatPage />} />
          <Route path="sifat/:id" element={<SifatPage />} />
          <Route path="bandingkan" element={<ComparePage />} />
          <Route path="tafkhim" element={<TafkhimPage />} />
          <Route path="belajar" element={<BelajarPage />} />
          <Route path="belajar/tes/:tingkat" element={<TesTingkatPage />} />
          <Route path="belajar/:id" element={<PelajaranPage />} />
          <Route path="ayat" element={<AyatPage />} />
          <Route path="ayat/:surah/:ayat" element={<AyatPage />} />
          <Route path="hukum" element={<HukumPage />} />
          <Route path="hukum/:id" element={<HukumPage />} />
          <Route path="latihan" element={<LatihanPage />} />
          <Route path="kuis" element={<LatihanPage />} />
          <Route path="tentang" element={<AboutPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
    </IconContext.Provider>
  )
}
