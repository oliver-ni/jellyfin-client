import * as stylex from '@stylexjs/stylex'
import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, createFileRoute, useLocation, useNavigate } from '@tanstack/react-router'
import { Devices, MagnifyingGlass, SignOut } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Menu, MenuItem, MenuTrigger, Popover, Button as AriaButton } from 'react-aria-components'
import { BrandMark } from '@/components/BrandMark'
import { DownloadsButton } from '@/components/Downloads'
import { QuickConnectDialog } from '@/components/QuickConnectDialog'
import { SearchPalette } from '@/components/SearchPalette'
import { useRouteGhost } from '@/hooks/useRouteGhost'
import { logout } from '@/lib/auth'
import { libraryLink } from '@/lib/item-link'
import { queries } from '@/lib/queries'
import { getSession, requireSession, useSession, type Session } from '@/lib/session'
import { signOut as seerrSignOut, useSeerr } from '@/seerr/queries'
import { glass, overlay } from '@/theme/glass'
import { menu } from '@/theme/menu'
import { focus } from '@/theme/focus'
import { pill } from '@/theme/pill'
import { colors, motion, radii, sizes, space } from '@/theme/tokens.stylex'

export const Route = createFileRoute('/_app')({
  beforeLoad: requireSession,
  // The nav's width depends on both, so painting it before they are in makes it jump. Neither is
  // worth an error page: the nav still works without them, so going offline mustn't pause the wait.
  loader: ({ context: { queryClient } }) => {
    const session = getSession()
    return Promise.allSettled([
      session &&
        queryClient.ensureQueryData({
          ...queries.views(session.userId),
          networkMode: 'always',
        }),
      document.fonts.load('500 14px "Inter Variable"'),
    ]).then(() => null)
  },
  component: AppLayout,
})

function AppLayout() {
  const session = useSession()
  const shell = useRef<HTMLDivElement>(null)
  useRouteGhost(shell, Route.id)
  if (!session) return null
  return (
    <div ref={shell} {...stylex.props(styles.shell)}>
      <TopNav session={session} />
      <main {...stylex.props(styles.main)}>
        <Outlet />
      </main>
    </div>
  )
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  )
}

function TopNav({ session }: { session: Session }) {
  const navigate = useNavigate()
  const reading = useLocation({ select: (l) => l.pathname.startsWith('/read') })
  const views = useQuery(queries.views(session.userId))
  const libraries = views.data?.Items?.filter((v) => v.CollectionType !== 'playlists') ?? []
  const [searchOpen, setSearchOpen] = useState(false)
  const [quickConnectOpen, setQuickConnectOpen] = useState(false)
  const seerr = useSeerr()

  useEffect(() => {
    if (searchOpen || reading) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (isTypingTarget(e.target)) return
      e.preventDefault()
      setSearchOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchOpen, reading])

  return (
    <header {...stylex.props(styles.nav)}>
      <SearchPalette userId={session.userId} isOpen={searchOpen} onOpenChange={setSearchOpen} />
      <QuickConnectDialog
        userName={session.userName}
        isOpen={quickConnectOpen}
        onOpenChange={setQuickConnectOpen}
      />
      <Link
        to="/"
        aria-label={session.serverName}
        {...stylex.props(focus.ring, glass.surface, styles.brand)}
      >
        <BrandMark />
      </Link>
      <nav aria-label="Libraries" {...stylex.props(glass.surface, pill.group, styles.links)}>
        {reading ? (
          <>
            <NavLink to="/read">Read</NavLink>
            <NavLink to="/read/manga">Library</NavLink>
            <NavLink to="/read/requests">Requests</NavLink>
            <NavLink to="/watch">Watch</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/watch">Home</NavLink>
            {libraries.map((lib) => (
              <NavLink key={lib.Id} {...libraryLink(lib)}>
                {lib.Name}
              </NavLink>
            ))}
            {seerr?.state !== 'unavailable' && <NavLink to="/watch/requests">Requests</NavLink>}
          </>
        )}
      </nav>
      <div {...stylex.props(styles.right)}>
        <DownloadsButton />
        <AriaButton
          aria-label="Search"
          onPress={() => (reading ? void navigate({ to: '/read/manga' }) : setSearchOpen(true))}
          {...stylex.props(focus.ring, glass.surface, styles.search)}
        >
          <MagnifyingGlass size={16} />
          <span {...stylex.props(styles.searchLabel)}>Search</span>
          {!reading && <kbd {...stylex.props(styles.kbd)}>/</kbd>}
        </AriaButton>
        <MenuTrigger>
          <AriaButton
            aria-label="Account"
            {...stylex.props(focus.ring, glass.surface, styles.avatar)}
          >
            {session.userName.slice(0, 1).toUpperCase()}
          </AriaButton>
          <Popover
            placement="bottom end"
            offset={8}
            maxHeight={360}
            {...stylex.props(glass.panel, overlay.popover, menu.popover)}
          >
            <div {...stylex.props(styles.menuHeader)}>
              <span {...stylex.props(styles.menuUser)}>{session.userName}</span>
              <span {...stylex.props(styles.menuServer)}>
                {session.serverName}
                {seerr?.state === 'signedIn' && ' · Seerr'}
              </span>
            </div>
            <div {...stylex.props(menu.separator)} />
            <Menu
              {...stylex.props(menu.list)}
              onAction={async (key) => {
                if (key === 'quick-connect') setQuickConnectOpen(true)
                if (key === 'logout') {
                  await Promise.all([logout(), seerrSignOut()])
                  await navigate({ to: '/login', replace: true })
                }
              }}
            >
              <MenuItem id="quick-connect" {...stylex.props(menu.item)}>
                <span {...stylex.props(menu.check)}>
                  <Devices size={14} />
                </span>
                Quick Connect
              </MenuItem>
              <MenuItem id="logout" {...stylex.props(menu.item)}>
                <span {...stylex.props(menu.check)}>
                  <SignOut size={14} />
                </span>
                Sign out
              </MenuItem>
            </Menu>
          </Popover>
        </MenuTrigger>
      </div>
    </header>
  )
}

type NavLinkProps = { children: ReactNode } & (
  | {
      to: '/watch' | '/watch/requests' | '/read' | '/read/manga' | '/read/requests'
      params?: undefined
    }
  | ReturnType<typeof libraryLink>
)

function NavLink({ children, ...target }: NavLinkProps) {
  const link = target.params
    ? target
    : ({ to: target.to, activeOptions: { exact: true, includeSearch: false } } as const)
  return (
    <Link
      {...link}
      activeProps={stylex.props(pill.selected)}
      {...stylex.props(focus.ring, styles.link)}
    >
      {children}
    </Link>
  )
}

/** The phone's bottom bar is taller than the top bar's controls, so its links are 44px touch targets. */
const BOTTOM_NAV_HEIGHT = '52px'

const styles = stylex.create({
  shell: {
    minHeight: '100dvh',
    display: 'flex',
    flexDirection: 'column',
    backgroundColor: colors.bg,
  },
  nav: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
    height: sizes.navHeight,
    paddingInline: sizes.pageGutter,
    pointerEvents: 'none',
  },
  brand: {
    pointerEvents: 'auto',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: sizes.navControl,
    height: sizes.navControl,
    fontSize: 18,
    lineHeight: 1,
    borderRadius: radii.full,
  },
  links: {
    pointerEvents: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: space.xxs,
    height: { default: sizes.navControl, '@media (max-width: 720px)': BOTTOM_NAV_HEIGHT },
    padding: space.xs,
    borderRadius: radii.full,
    position: {
      default: 'relative',
      '@media (max-width: 720px)': 'fixed',
    },
    bottom: {
      default: 'auto',
      '@media (max-width: 720px)': `calc(${space.lg} + env(safe-area-inset-bottom))`,
    },
    left: {
      default: 'auto',
      '@media (max-width: 720px)': '50%',
    },
    translate: {
      default: 'none',
      '@media (max-width: 720px)': '-50% 0',
    },
    maxWidth: {
      default: 'none',
      '@media (max-width: 720px)': `calc(100vw - 2 * ${sizes.pageGutter})`,
    },
    overflowX: 'auto',
    scrollbarWidth: 'none',
    '--pill-color': colors.surfaceHover,
    '::before': {
      boxShadow: `inset 0 1px 0 ${colors.glassHighlight}`,
    },
  },
  link: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    height: '100%',
    paddingInline: space.md,
    borderRadius: radii.full,
    whiteSpace: 'nowrap',
    outlineOffset: -2,
    fontSize: 14,
    fontWeight: 500,
    color: {
      default: colors.textMuted,
      ':hover': colors.text,
      '[data-status="active"]': colors.text,
    },
    transitionProperty: 'color',
    transitionDuration: motion.fast,
    transitionTimingFunction: motion.ease,
  },
  right: {
    pointerEvents: 'auto',
    marginLeft: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: space.sm,
  },
  search: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: space.sm,
    height: sizes.navControl,
    minWidth: {
      default: 220,
      '@media (max-width: 720px)': sizes.navControl,
    },
    paddingInline: {
      default: space.lg,
      '@media (max-width: 720px)': 0,
    },
    justifyContent: {
      default: 'flex-start',
      '@media (max-width: 720px)': 'center',
    },
    color: {
      default: colors.textMuted,
      '[data-hovered]': colors.text,
    },
    borderRadius: radii.full,
    fontSize: 14,
    transitionProperty: 'color',
    transitionDuration: motion.fast,
  },
  searchLabel: {
    flex: 1,
    textAlign: 'left',
    display: {
      default: 'inline',
      '@media (max-width: 720px)': 'none',
    },
  },
  kbd: {
    fontFamily: 'inherit',
    fontSize: 12,
    lineHeight: 1,
    color: colors.textMuted,
    minWidth: 20,
    paddingBlock: 3,
    textAlign: 'center',
    borderRadius: radii.xs,
    boxShadow: `inset 0 0 0 1px ${colors.glassRim}`,
    display: {
      default: 'inline-block',
      '@media (max-width: 720px)': 'none',
    },
  },
  avatar: {
    width: sizes.navControl,
    height: sizes.navControl,
    display: 'grid',
    placeItems: 'center',
    fontSize: 13,
    fontWeight: 600,
    color: colors.text,
    borderRadius: radii.full,
  },
  menuHeader: {
    display: 'flex',
    flexDirection: 'column',
    paddingInline: space.md,
    paddingBlock: space.sm,
  },
  menuUser: {
    fontSize: 14,
    fontWeight: 600,
    color: colors.text,
  },
  menuServer: {
    fontSize: 12,
    color: colors.textMuted,
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    paddingBottom: {
      default: 0,
      '@media (max-width: 720px)': `calc(${BOTTOM_NAV_HEIGHT} + 2 * ${space.lg})`,
    },
  },
})
