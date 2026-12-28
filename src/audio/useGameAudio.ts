import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GamePresentation } from '../game/useGame'
import { TOSS } from '../village/play'
import { hushScape, setScapeMood, setScapeSound, startScape } from './scape'
import { diceSequence, placementSound, soundBank, type PlayOptions, type SoundId } from './soundbank'

const SETTLEMENT_ACTIONS = new Set(['place-settlement', 'build-settlement'])
const ROAD_ACTIONS = new Set(['place-road', 'build-road'])
const OFFER_ACTIONS = new Set(['offer-trade', 'counter-trade'])
const GIFT_ACTIONS = new Set(['choose-year-of-plenty', 'choose-monopoly'])
const TENSE_ACTIONS = new Set(['move-robber', 'discard'])
const CALM_ACTIONS = new Set(['steal-from', 'end-turn', 'roll-dice'])

export function useGameAudio(
  presentation: GamePresentation | undefined,
  victorious: boolean,
  stage: 'lobby' | 'play' | 'summary' = 'play',
  defeated = false,
) {
  const [muted, setMuted] = useState(false)
  const bank = useMemo(soundBank, [])
  const victoryPlayed = useRef(false)
  const defeatPlayed = useRef(false)
  const heard = useRef<number>(undefined)
  const [tense, setTense] = useState(false)

  useEffect(() => {
    void bank.preload()
    const unlock = () => {
      void bank.unlock().then((ready) => {
        if (!ready) return
        window.removeEventListener('pointerdown', unlock)
        window.removeEventListener('keydown', unlock)
        startScape()
      })
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [bank])

  useEffect(() => {
    bank.setMuted(muted)
    setScapeSound(!muted)
  }, [bank, muted])

  useEffect(() => {
    const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!query) return
    const sync = () => bank.setReducedMotion(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [bank])

  useEffect(() => { setScapeMood(tense && stage === 'play') }, [stage, tense])

  const play = useCallback((id: SoundId | 'trade-refuse' | 'set-down', delay = 0, options: PlayOptions = {}) => {
    bank.play(id, { ...options, delay })
  }, [bank])

  useEffect(() => {
    if (!presentation || heard.current === presentation.revision) return
    heard.current = presentation.revision
    const type = presentation.actionType
    const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let awardAt = 0.6

    if (type === 'roll-dice') {
      const dice = presentation.events.find((event) => event.type === 'dice')?.publicData
      const one = typeof dice?.one === 'number' ? dice.one : 1
      const two = typeof dice?.two === 'number' ? dice.two : 2
      const toss = calm ? 0 : TOSS
      diceSequence(bank, [one, two], toss)
      if (one + two === 7) {
        setTense(true)
        play('roll-seven', toss + 0.1)
      } else {
        setTense(false)
        const paid = Object.values(presentation.resourceDeltas).some((delta) => Object.values(delta).some((amount) => amount > 0))
        if (paid) play('resource-gain', toss + 0.35)
      }
    } else if (type === 'build-city') {
      play(placementSound('city', presentation.revision), 0.05)
    } else if (SETTLEMENT_ACTIONS.has(type)) {
      play(placementSound('settlement', presentation.revision), 0.05)
    } else if (ROAD_ACTIONS.has(type)) {
      if (calm) play('set-down')
      else play(placementSound('road', presentation.revision))
      awardAt = calm ? 0.6 : 2.3
    } else if (type === 'end-turn') {
      play('turn-start', 0.06)
    } else if (type === 'move-robber') {
      play('robber-move')
    } else if (type === 'steal-from') {
      play('robber-steal', 0.12)
    } else if (type === 'buy-development') {
      play('card-draw')
    } else if (type === 'play-development') {
      play('dev-card-play')
    } else if (GIFT_ACTIONS.has(type)) {
      play('resource-gain')
    } else if (type === 'maritime-trade') {
      play('trade-accept')
    } else if (type === 'respond-trade') {
      play(presentation.events.some((event) => event.type === 'trade-rejected') ? 'trade-refuse' : 'trade-accept')
    } else if (OFFER_ACTIONS.has(type)) {
      play('notify')
    }

    if (TENSE_ACTIONS.has(type)) setTense(true)
    else if (CALM_ACTIONS.has(type) && type !== 'roll-dice') setTense(false)

    if (presentation.awardChanges.some((change) => change.startsWith('Longest Road passes'))) play('longest-road', awardAt)
    if (presentation.awardChanges.some((change) => change.startsWith('Largest Army passes'))) play('largest-army', awardAt)
  }, [bank, play, presentation])

  useEffect(() => {
    if (!victorious) { victoryPlayed.current = false; return }
    if (muted || victoryPlayed.current) return
    victoryPlayed.current = true
    hushScape(9)
    play('victory')
    play('music-victory', 0.35)
  }, [muted, play, victorious])

  useEffect(() => {
    if (!defeated) { defeatPlayed.current = false; return }
    if (muted || defeatPlayed.current) return
    defeatPlayed.current = true
    hushScape(5)
    play('defeat', 0.2)
  }, [defeated, muted, play])

  return { muted, setMuted }
}
