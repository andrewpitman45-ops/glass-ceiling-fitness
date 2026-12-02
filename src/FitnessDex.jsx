import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import './FitnessDex.css'

const TYPES = ['Flame', 'Tide', 'Grove', 'Spark', 'Stone', 'Gale']
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']

function requirementText(requirement) {
  const { metric, threshold } = requirement
  if (metric === 'workouts') return `Complete ${threshold} workout${threshold === 1 ? '' : 's'}`
  if (metric === 'nutrition_entries') return `Log ${threshold} nutrition entr${threshold === 1 ? 'y' : 'ies'}`
  if (metric === 'strength_max') return `Lift ${threshold} lb in a completed workout`
  if (metric === 'streak_days') return `Maintain a ${threshold}-day workout streak`
  if (metric === 'completed_weeks') return `Complete ${threshold} full workout week${threshold === 1 ? '' : 's'}`
  return 'Keep building your fitness journey'
}

function progressPercent(xp, threshold) {
  return Math.min(100, Math.max(0, Math.round((xp % threshold) / threshold * 100)))
}

function creatureArtwork(creature, stage, locked) {
  const stageId = String(creature.number).padStart(2, '0')
  const artwork = creature.artwork.replace(/#.*$/, '')
  return (
    <svg
      className={`dex-art${locked ? ' locked' : ''}${stage > 1 ? ` stage-${stage}` : ''}`}
      viewBox="0 0 120 120"
      role="img"
      aria-label={locked ? 'Undiscovered creature silhouette' : `${creature.name}, evolution stage ${stage}`}
    >
      <use href={`${artwork}#creature-${stageId}-stage-${locked ? 1 : stage}`} />
    </svg>
  )
}

export default function FitnessDex({ userId }) {
  const [creatures, setCreatures] = useState([])
  const [progress, setProgress] = useState({})
  const [typeFilter, setTypeFilter] = useState('all')
  const [rarityFilter, setRarityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [liveSyncNotice, setLiveSyncNotice] = useState('')
  const [deviceNotice, setDeviceNotice] = useState('')
  const [moment, setMoment] = useState('')
  const [animations, setAnimations] = useState({})
  const [retry, setRetry] = useState(0)
  const progressRef = useRef({})
  const animationTimers = useRef(new Set())
  const seenStagesRef = useRef({})
  const canCompareStagesRef = useRef(false)

  useEffect(() => {
    let active = true
    let channel
    const timers = animationTimers.current
    const seenStagesKey = `fitness-dex-seen:${userId}`
    seenStagesRef.current = {}
    canCompareStagesRef.current = false

    function restoreSeenStages() {
      try {
        const savedStages = window.localStorage.getItem(seenStagesKey)
        if (savedStages !== null) {
          const parsedStages = JSON.parse(savedStages)
          if (!parsedStages || typeof parsedStages !== 'object' || Array.isArray(parsedStages)) {
            throw new Error('Saved creature stages are invalid.')
          }
          seenStagesRef.current = Object.fromEntries(
            Object.entries(parsedStages).filter(([id, stage]) => /^\d+$/.test(id) && Number.isInteger(stage))
          )
          canCompareStagesRef.current = true
        }
      } catch (storageError) {
        setDeviceNotice(`Previous animation state could not be restored: ${storageError.message}`)
      }
    }
    restoreSeenStages()

    function saveSeenStages(stages) {
      seenStagesRef.current = stages
      try {
        window.localStorage.setItem(seenStagesKey, JSON.stringify(stages))
        canCompareStagesRef.current = true
      } catch (storageError) {
        setDeviceNotice(`Previous animation state could not be saved: ${storageError.message}`)
      }
    }

    function announceChange(creatureId, kind) {
      setMoment(kind === 'unlocked'
        ? 'A new companion joined your Dex!'
        : 'A companion evolved!')
      setAnimations(current => ({ ...current, [creatureId]: kind }))
      const timer = setTimeout(() => {
        setAnimations(current => {
          const next = { ...current }
          delete next[creatureId]
          return next
        })
        timers.delete(timer)
      }, 1800)
      timers.add(timer)
    }

    function commitProgress(rows) {
      const next = Object.fromEntries(rows.map(row => [row.creature_id, row]))
      if (canCompareStagesRef.current) {
        for (const [id, row] of Object.entries(next)) {
          const previousStage = seenStagesRef.current[id]
          if (!previousStage) announceChange(Number(id), 'unlocked')
          else if (row.evolution_stage > previousStage) announceChange(Number(id), 'evolved')
        }
      }
      progressRef.current = next
      setProgress(next)
      saveSeenStages(Object.fromEntries(rows.map(row => [row.creature_id, row.evolution_stage])))
    }

    async function refreshDex(showLoading = false) {
      if (!supabase) {
        if (active) {
          setError('Fitness Dex is unavailable because the account service is not configured.')
          setLoading(false)
        }
        return
      }

      if (showLoading && active) setLoading(true)
      try {
        const { error: syncError } = await supabase.rpc('sync_fitness_dex')
        if (syncError) throw syncError

        const [catalogResult, progressResult] = await Promise.all([
          supabase.from('fitness_dex_creatures')
            .select('id, number, name, element_type, rarity, description, artwork, unlock_requirements, xp_reward, xp_to_evolve, max_evolution_stage')
            .order('number'),
          supabase.from('fitness_dex_progress')
            .select('creature_id, experience_points, evolution_stage, unlocked_at')
            .eq('user_id', userId),
        ])

        if (catalogResult.error) throw catalogResult.error
        if (progressResult.error) throw progressResult.error
        if (!active) return

        setCreatures(catalogResult.data || [])
        commitProgress(progressResult.data || [])
        setError('')
      } catch (loadError) {
        if (active) setError(`Fitness Dex could not sync: ${loadError.message || 'Please try again.'}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    refreshDex(true)
    channel = supabase?.channel(`fitness-dex-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'fitness_dex_progress',
        filter: `user_id=eq.${userId}`,
      }, payload => {
        if (!active || payload.eventType === 'DELETE' || !payload.new?.creature_id) return
        const row = payload.new
        const previousStage = seenStagesRef.current[row.creature_id]
        if (canCompareStagesRef.current) {
          if (!previousStage) announceChange(row.creature_id, 'unlocked')
          else if (row.evolution_stage > previousStage) announceChange(row.creature_id, 'evolved')
        }
        const next = { ...progressRef.current, [row.creature_id]: row }
        progressRef.current = next
        setProgress(next)
        saveSeenStages({ ...seenStagesRef.current, [row.creature_id]: row.evolution_stage })
      })
      .subscribe(status => {
        if (!active) return
        if (status === 'SUBSCRIBED') setLiveSyncNotice('')
        else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          setLiveSyncNotice('Live updates are temporarily unavailable. Your Dex will sync when you return to this tab.')
        }
      })

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') refreshDex()
    }
    window.addEventListener('focus', refreshOnFocus)
    document.addEventListener('visibilitychange', refreshOnFocus)

    return () => {
      active = false
      window.removeEventListener('focus', refreshOnFocus)
      document.removeEventListener('visibilitychange', refreshOnFocus)
      if (channel) supabase.removeChannel(channel)
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
    }
  }, [userId, retry])

  const unlockedCount = Object.keys(progress).length
  const completion = creatures.length ? Math.round(unlockedCount / creatures.length * 100) : 0
  const visibleCreatures = creatures.filter(creature => {
    const unlocked = Boolean(progress[creature.id])
    return (typeFilter === 'all' || creature.element_type === typeFilter) &&
      (rarityFilter === 'all' || creature.rarity === rarityFilter) &&
      (statusFilter === 'all' || (statusFilter === 'unlocked' ? unlocked : !unlocked))
  })
  const selectedCreature = creatures.find(creature => creature.id === selectedId)
  const selectedProgress = selectedCreature ? progress[selectedCreature.id] : null
  const detailXp = selectedProgress?.experience_points || 0
  const detailStage = selectedProgress?.evolution_stage || 1
  const detailMaxStage = selectedCreature?.max_evolution_stage || 3
  const isFinalStage = detailStage >= detailMaxStage

  if (loading) {
    return <section className="fitness-dex"><p role="status">Syncing your Fitness Dex…</p></section>
  }

  if (error) {
    return (
      <section className="fitness-dex">
        <p role="alert">{error}</p>
        <button className="secondary-button" type="button" onClick={() => setRetry(value => value + 1)}>Retry sync</button>
      </section>
    )
  }

  if (selectedCreature) {
    const locked = !selectedProgress
    const detailProgress = isFinalStage ? 100 : progressPercent(detailXp, selectedCreature.xp_to_evolve)
    return (
      <section className="fitness-dex">
        <button className="dex-back" type="button" onClick={() => setSelectedId(null)}>← Back to collection</button>
        <article className={`dex-detail rarity-${selectedCreature.rarity.toLowerCase()}`}>
          <div className="dex-detail-art">
            {creatureArtwork(selectedCreature, detailStage, locked)}
            {locked && <span className="dex-lock-mark" aria-hidden="true">?</span>}
          </div>
          <div className="dex-detail-copy">
            <p className="dex-number">NO. {String(selectedCreature.number).padStart(3, '0')}</p>
            <h2>{locked ? 'Undiscovered Creature' : selectedCreature.name}</h2>
            <div className="dex-tags">
              <span className={`dex-type type-${selectedCreature.element_type.toLowerCase()}`}>{selectedCreature.element_type}</span>
              <span className={`dex-rarity rarity-${selectedCreature.rarity.toLowerCase()}`}>{selectedCreature.rarity}</span>
              <span className="dex-stage-label">{locked ? 'Locked' : `Stage ${detailStage} of ${detailMaxStage}`}</span>
            </div>
            <p>{locked ? 'This creature is waiting to meet you. Keep moving forward to discover it.' : selectedCreature.description}</p>
            <p className="dex-requirement">{locked ? 'Unlock requirement' : 'Discovered'}: {requirementText(selectedCreature.unlock_requirements)}</p>
            {!locked && (
              <div className="dex-evolution">
                <div className="dex-progress-label"><strong>{isFinalStage ? 'Final evolution reached' : `Evolution ${detailStage} → ${detailStage + 1}`}</strong><span>{detailXp} XP</span></div>
                <div className="dex-progress-track" role="progressbar" aria-label="Evolution progress" aria-valuenow={detailProgress} aria-valuemin={0} aria-valuemax={100}>
                  <div className="dex-progress-fill" style={{ width: `${detailProgress}%` }} />
                </div>
                {!isFinalStage && <p className="dex-progress-note">{detailXp % selectedCreature.xp_to_evolve} / {selectedCreature.xp_to_evolve} XP toward the next evolution</p>}
              </div>
            )}
          </div>
        </article>
      </section>
    )
  }

  return (
    <section className="fitness-dex">
      <header className="dex-heading">
        <div>
          <p className="dex-eyebrow">YOUR FITNESS ADVENTURE</p>
          <h1>Fitness Dex</h1>
          <p>Meet original companions, earn their trust, and help them evolve as you progress.</p>
        </div>
        <div className="dex-completion" aria-label={`${completion}% of creatures discovered`}>
          <strong>{completion}%</strong>
          <span>{unlockedCount} / {creatures.length} discovered</span>
        </div>
      </header>

      <div className="dex-collection-progress">
        <div className="dex-progress-track" role="progressbar" aria-label="Collection completion" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}>
          <div className="dex-progress-fill" style={{ width: `${completion}%` }} />
        </div>
      </div>

      {moment && <p className="dex-moment" role="status" aria-live="polite">{moment}</p>}
      {liveSyncNotice && <p className="dex-sync-status" role="status">{liveSyncNotice}</p>}
      {deviceNotice && <p className="dex-sync-status" role="status">{deviceNotice}</p>}

      <div className="dex-filters" aria-label="Filter creature collection">
        <label>Type
          <select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
            <option value="all">All types</option>
            {TYPES.map(type => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        <label>Rarity
          <select value={rarityFilter} onChange={event => setRarityFilter(event.target.value)}>
            <option value="all">All rarities</option>
            {RARITIES.map(rarity => <option key={rarity} value={rarity}>{rarity}</option>)}
          </select>
        </label>
        <label>Collection
          <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="all">All creatures</option>
            <option value="unlocked">Discovered</option>
            <option value="locked">Undiscovered</option>
          </select>
        </label>
      </div>

      {visibleCreatures.length ? (
        <div className="dex-grid">
          {visibleCreatures.map(creature => {
            const creatureProgress = progress[creature.id]
            const locked = !creatureProgress
            const stage = creatureProgress?.evolution_stage || 1
            const animation = animations[creature.id]
            return (
              <article
                className={`dex-card rarity-${creature.rarity.toLowerCase()}${animation ? ` dex-${animation}` : ''}`}
                key={creature.id}
              >
                <button className="dex-creature-button" type="button" onClick={() => setSelectedId(creature.id)} aria-label={`View ${locked ? 'undiscovered' : creature.name}, number ${String(creature.number).padStart(3, '0')}`}>
                  <div className="dex-card-top"><span>NO. {String(creature.number).padStart(3, '0')}</span><span className={`dex-rarity rarity-${creature.rarity.toLowerCase()}`}>{creature.rarity}</span></div>
                  <div className="dex-creature-art">
                    {creatureArtwork(creature, stage, locked)}
                    {locked && <span className="dex-lock-mark" aria-hidden="true">?</span>}
                  </div>
                  <h2>{locked ? 'Undiscovered' : creature.name}</h2>
                  <span className={`dex-type type-${creature.element_type.toLowerCase()}`}>{creature.element_type}</span>
                  {locked ? (
                    <p className="dex-card-requirement">{requirementText(creature.unlock_requirements)}</p>
                  ) : (
                    <div className="dex-card-progress">
                      <span>Stage {stage} · {creatureProgress.experience_points} XP</span>
                      <div className="dex-progress-track" role="progressbar" aria-label={`${creature.name} evolution progress`} aria-valuenow={stage >= creature.max_evolution_stage ? 100 : progressPercent(creatureProgress.experience_points, creature.xp_to_evolve)} aria-valuemin={0} aria-valuemax={100}>
                        <div className="dex-progress-fill" style={{ width: `${stage >= creature.max_evolution_stage ? 100 : progressPercent(creatureProgress.experience_points, creature.xp_to_evolve)}%` }} />
                      </div>
                    </div>
                  )}
                  <span className="dex-card-action">{locked ? 'View clue' : 'View details'} →</span>
                </button>
              </article>
            )
          })}
        </div>
      ) : (
        <p className="dex-empty">No creatures match these filters. Try another combination.</p>
      )}
    </section>
  )
}
