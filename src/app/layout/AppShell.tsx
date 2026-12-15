import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from '@tanstack/react-router'
import { TopBar } from './TopBar'
import { Drawer } from './Drawer'

export function AppShell() {
  const [open, setOpen] = useState(false)
  const path = useLocation().pathname
  const playing = /\/games\/(?!new$)[^/]+$/.test(path)
  const main = useRef<HTMLElement>(null)
  useEffect(() => {
    main.current?.scrollTo(0, 0)
  }, [path])
  return (
    <div className="flex flex-col h-dvh overflow-hidden">
      {!playing && <TopBar onMenuClick={() => setOpen(true)} />}
      {open && <Drawer close={() => setOpen(false)} />}
      <main className={'flex-1 min-h-0 overflow-y-auto ' + (playing ? '' : 'safe-bottom')} ref={main}>
        <Outlet />
      </main>
    </div>
  )
}
