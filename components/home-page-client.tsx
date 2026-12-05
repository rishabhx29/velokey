"use client"

import { useState, useCallback, useRef, useEffect } from "react"
import dynamic from "next/dynamic"
import { AnimatePresence, motion } from "motion/react"
import { useMountEffect } from "@/hooks/use-mount-effect"
import { cn } from "@/lib/utils"
import { useAppChrome } from "@/components/app-chrome"
import { TypingTest } from "@/components/typing-test"
import { useSettings, SOUND_PACKS } from "@/components/settings-context"
import { LANGUAGE_STORAGE_KEY_FALLBACK } from "@/lib/typing-landing"
import { Loading } from "@/components/ui/loader"
import { IconKeyboardShow, IconKeyboardHide } from "@tabler/icons-react"

// Skeleton mirroring the real keyboard's rendered footprint (the classic
// keyboard is ~306px tall before its responsive [zoom:*] classes — mirrored
// here — so the reserved height matches at every breakpoint). Without this,
// the footer collapses to 0 height until the dynamic chunk arrives, and the
// vertically-centered text visibly jumps up after a refresh.
function KeyboardSkeleton() {
  return (
    <div
      aria-hidden
      className="flex h-[306px] w-[980px] max-w-[90vw] [zoom:0.55] items-center justify-center rounded-[16px] border border-border/50 bg-muted/20 sm:[zoom:0.7] md:[zoom:0.65] lg:[zoom:0.85] xl:[zoom:1.15]"
    >
      <Loading className="h-5 w-5" />
    </div>
  )
}

const Keyboard = dynamic(
  () => import("@/components/ui/keyboard").then((module) => module.Keyboard),
  { ssr: false, loading: () => <KeyboardSkeleton /> }
)
const MagicKeyboard = dynamic(
  () =>
    import("@/components/ui/magic-keyboard").then((module) => module.Keyboard),
  { ssr: false, loading: () => <KeyboardSkeleton /> }
)
const RGBKeyboard = dynamic(
  () =>
    import("@/components/ui/rgb-keyboard").then((module) => module.RGBKeyboard),
  { ssr: false, loading: () => <KeyboardSkeleton /> }
)
const MechanicalKeyboard = dynamic(
  () =>
    import("@/components/ui/mechanical-keyboard").then(
      (module) => module.MechanicalKeyboard
    ),
  { ssr: false, loading: () => <KeyboardSkeleton /> }
)
const MinimalKeyboard = dynamic(
  () =>
    import("@/components/ui/minimal-keyboard").then(
      (module) => module.MinimalKeyboard
    ),
  { ssr: false, loading: () => <KeyboardSkeleton /> }
)

export default function Page() {
  const {
    settingsOpen,
    testSettingsOpen,
    setTypingActive,
    homeLogoHandlerRef,
    startPracticeRef,
  } = useAppChrome()
  const [isFinished, setIsFinished] = useState(false)
  const [typingFocused, setTypingFocused] = useState(true)
  const [restartKey, setRestartKey] = useState(0)
  const [mode, setMode] = useState<string>("time")
  const {
    showKeyboard,
    setShowKeyboard,
    keyboardStyle,
    keyboardTheme,
    soundEnabled,
    soundPack,
    language,
    setLanguage,
    setSoundPackLoading,
    settingsLoaded,
  } = useSettings()
  const soundPackOption = SOUND_PACKS.find((s) => s.id === soundPack)
  const soundUrl = soundPackOption?.url ?? "/sounds/sound.ogg"
  const soundConfigUrl = soundPackOption?.configUrl

  useMountEffect(() => {
    homeLogoHandlerRef.current = () => {
      setIsFinished(false)
      setRestartKey((k) => k + 1)
    }
    return () => {
      homeLogoHandlerRef.current = null
    }
  })

  // A lesson launched from /courses stashes its drill words here; consume it
  // once on mount and start the session (same pipeline as Practice Dashboard).
  useMountEffect(() => {
    try {
      // Language picked on a /typing/[language] SEO landing page
      const landingLang = sessionStorage.getItem(LANGUAGE_STORAGE_KEY_FALLBACK)
      if (landingLang) {
        sessionStorage.removeItem(LANGUAGE_STORAGE_KEY_FALLBACK)
        setLanguage(landingLang)
      }

      const raw = sessionStorage.getItem("vk-lesson-pending")
      if (!raw) return
      sessionStorage.removeItem("vk-lesson-pending")
      const parsed = JSON.parse(raw) as { words: string[] }
      if (Array.isArray(parsed?.words) && parsed.words.length > 0) {
        startPracticeRef.current?.(parsed.words)
      }
    } catch {
      sessionStorage.removeItem("vk-lesson-pending")
    }
  })

  const typingActiveRef = useRef(false)
  const handleTypingActiveChange = useCallback(
    (active: boolean) => {
      if (typingActiveRef.current === active) return
      typingActiveRef.current = active
      setTypingActive(active)
    },
    [setTypingActive]
  )

  const finishedRef = useRef(isFinished)

  useEffect(() => {
    finishedRef.current = isFinished
  }, [isFinished])

  const handleFinished = useCallback((finished: boolean) => {
    if (finishedRef.current === finished) return
    finishedRef.current = finished
    setIsFinished(finished)
  }, [])

  const focusedRef = useRef(typingFocused)
  const handleFocusChange = useCallback((focused: boolean) => {
    if (focusedRef.current === focused) return
    focusedRef.current = focused
    setTypingFocused(focused)
  }, [])

  const modeRef = useRef(mode)
  const handleModeChange = useCallback((m: string) => {
    if (modeRef.current === m) return
    modeRef.current = m
    setMode(m)
  }, [])

  const showFooter = !isFinished && showKeyboard

  // Scale the on-screen keyboard with the viewport height so it keeps the
  // same share of the page at every size. 1600x900 is the design reference
  // (zoom 0.85); on taller screens the keys grow instead of leaving a dead
  // band between the typing test and the keyboard.
  const [keyboardZoom, setKeyboardZoom] = useState<number | null>(null)
  useEffect(() => {
    const updateZoom = () => {
      const zoom = Math.min(2, Math.max(0.5, (window.innerHeight / 900) * 0.85))
      setKeyboardZoom(zoom)
    }
    updateZoom()
    window.addEventListener("resize", updateZoom)
    return () => window.removeEventListener("resize", updateZoom)
  }, [])

  let mainLayoutClass = "flex-1 items-center"
  if (isFinished) {
    mainLayoutClass = "flex-1 justify-center px-10 py-2"
  } else if (showFooter) {
    // Keep the test vertically centered in the space above the keyboard.
    // Anchoring it to the bottom (the old lg:justify-end) left a large empty
    // band under the header on tall screens and squeezed the toolbar against
    // the header on shorter laptops.
    mainLayoutClass = "flex-1 items-center justify-center"
  }

  return (
    <>
      {/* Full-screen settings-hydration loader */}
      <AnimatePresence>
        {!settingsLoaded && (
          <motion.div
            key="settings-loader"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="pointer-events-none fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-background"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="flex flex-col items-center gap-5"
            >
              <Loading className="h-6 w-6" />
              <span className="font-mono text-[11px] tracking-[0.2em] text-muted-foreground uppercase select-none">
                Loading Your Settings <span className="animate-pulse">...</span>
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Hardware-accelerated ambient radial glow reflecting theme accent */}
        <div className="pointer-events-none absolute inset-0 -z-10 flex items-center justify-center overflow-hidden">
          <div className="h-[550px] w-[900px] rounded-full bg-gradient-to-tr from-primary/10 via-primary/5 to-transparent opacity-75 blur-3xl transition-opacity duration-1000" />
        </div>
        <main
          className={cn("relative z-10 flex flex-col px-6", mainLayoutClass)}
        >
          <TypingTest
            key={restartKey}
            onFinished={handleFinished}
            onTypingActiveChange={handleTypingActiveChange}
            onFocusChange={handleFocusChange}
            onModeChange={handleModeChange}
            pauseTypingInputRefocus={settingsOpen || testSettingsOpen}
          />
        </main>

        {!isFinished && (
          <footer
            className={cn(
              "relative hidden shrink-0 items-end justify-center transition-all duration-300 md:flex",
              showKeyboard && "pb-4"
            )}
            style={{ height: showKeyboard ? "auto" : 0, overflow: "visible" }}
          >
            <div
              className={cn(
                // Use zoom (not transform scale) so the footer reserves only
                // the keyboard's *visual* height. A transform scale shrinks
                // the keys but leaves their full layout box in flow, adding a
                // dead band above the keyboard that pushed the test upward.
                // The inline zoom below overrides these breakpoint fallbacks
                // once the viewport height is known.
                "flex w-full origin-bottom [zoom:0.68] justify-center transition-all duration-300 lg:[zoom:0.8] xl:[zoom:0.85]",
                !showKeyboard && "pointer-events-none scale-y-0 opacity-0"
              )}
              style={keyboardZoom ? { zoom: keyboardZoom } : undefined}
            >
              {keyboardStyle === "magic" && (
                <MagicKeyboard
                  enableHaptics
                  enableSound={soundEnabled}
                  soundUrl={soundUrl}
                  soundConfigUrl={soundConfigUrl}
                  forceActive={soundEnabled && !showKeyboard}
                  physicalKeysEnabled={typingFocused}
                  language={language}
                  onAudioLoadingChange={setSoundPackLoading}
                />
              )}
              {keyboardStyle === "rgb" && (
                <RGBKeyboard
                  enableHaptics
                  enableSound={soundEnabled}
                  soundUrl={soundUrl}
                  soundConfigUrl={soundConfigUrl}
                  forceActive={soundEnabled && !showKeyboard}
                  physicalKeysEnabled={typingFocused}
                  language={language}
                  onAudioLoadingChange={setSoundPackLoading}
                />
              )}
              {keyboardStyle === "mechanical" && (
                <MechanicalKeyboard
                  enableHaptics
                  enableSound={soundEnabled}
                  soundUrl={soundUrl}
                  soundConfigUrl={soundConfigUrl}
                  forceActive={soundEnabled && !showKeyboard}
                  physicalKeysEnabled={typingFocused}
                  language={language}
                  onAudioLoadingChange={setSoundPackLoading}
                />
              )}
              {keyboardStyle === "minimal" && (
                <MinimalKeyboard
                  enableHaptics
                  enableSound={soundEnabled}
                  soundUrl={soundUrl}
                  soundConfigUrl={soundConfigUrl}
                  forceActive={soundEnabled && !showKeyboard}
                  physicalKeysEnabled={typingFocused}
                  language={language}
                  onAudioLoadingChange={setSoundPackLoading}
                />
              )}
              {["normal", "split", "ortho", "compact"].includes(
                keyboardStyle
              ) && (
                <Keyboard
                  theme={keyboardTheme}
                  enableHaptics
                  enableSound={soundEnabled}
                  soundUrl={soundUrl}
                  soundConfigUrl={soundConfigUrl}
                  forceActive={soundEnabled && !showKeyboard}
                  physicalKeysEnabled={typingFocused}
                  language={language}
                  onAudioLoadingChange={setSoundPackLoading}
                />
              )}
            </div>

            {/* Keyboard Toggle Button */}
            <div className="fixed right-6 bottom-6 z-50 flex items-center justify-center lg:right-10">
              <button
                onClick={() => setShowKeyboard(!showKeyboard)}
                className="rounded-full border border-transparent bg-background/50 p-2 text-muted-foreground backdrop-blur-sm transition-colors hover:border-border hover:bg-muted hover:text-foreground"
                title={showKeyboard ? "Hide keyboard" : "Show keyboard"}
              >
                {showKeyboard ? (
                  <IconKeyboardHide size={20} />
                ) : (
                  <IconKeyboardShow size={20} />
                )}
              </button>
            </div>
          </footer>
        )}
      </div>
    </>
  )
}
