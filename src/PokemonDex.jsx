import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import './PokemonDex.css'

function pokemonImage(number, name) {
  return `/pokemon-dex/${String(number).padStart(3, '0')}-${name.toLowerCase()}.png`
}

function PokemonTypes({ types }) {
  return (
    <span className="pokemon-types">
      {types.map(type => <span className={`pokemon-type type-${type.toLowerCase()}`} key={type}>{type}</span>)}
    </span>
  )
}

function activityValue(pokemon, progress) {
  if (pokemon.unlock_metric === 'workouts') return progress.workouts
  if (pokemon.unlock_metric === 'nutrition_entries') return progress.nutritionEntries
  if (pokemon.unlock_metric === 'strength_max') return progress.strengthMax
  return progress.completedWeeks
}

function progressLabel(pokemon, current) {
  if (pokemon.unlock_metric === 'strength_max') return `${current} / ${pokemon.unlock_threshold} lb`
  return `${current} / ${pokemon.unlock_threshold}`
}

function activitySummary(data) {
  const workouts = Number.isInteger(data.sessions) && data.sessions > 0 ? data.sessions : 0
  const nutritionEntries = Array.isArray(data.nutritionEntries) ? data.nutritionEntries.length : 0
  const completedWeeks = Array.isArray(data.completedWeeks) ? data.completedWeeks.length : 0
  const strengthMax = Array.isArray(data.workoutHistory)
    ? data.workoutHistory.reduce((max, workout) => {
        const exerciseMax = Array.isArray(workout.exercises)
          ? workout.exercises.reduce((weightMax, exercise) => {
              const weight = Number(exercise.weight)
              return Number.isFinite(weight) && weight > weightMax ? weight : weightMax
            }, 0)
          : 0
        return Math.max(max, exerciseMax)
      }, 0)
    : 0
  return { workouts, nutritionEntries, completedWeeks, strengthMax }
}

export default function PokemonDex({ userId }) {
  const [catalog, setCatalog] = useState([])
  const [unlocked, setUnlocked] = useState({})
  const [activity, setActivity] = useState({ workouts: 0, nutritionEntries: 0, completedWeeks: 0, strengthMax: 0 })
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [collectionFilter, setCollectionFilter] = useState('all')
  const [selectedNumber, setSelectedNumber] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    let channel

    async function loadDex() {
      if (!supabase) {
        setError('The Pokédex is unavailable because the account service is not configured.')
        setLoading(false)
        return
      }

      try {
        const { data: syncData, error: syncError } = await supabase.rpc('sync_pokemon_dex')
        if (syncError) throw syncError

        const [catalogResult, progressResult, profileResult] = await Promise.all([
          supabase.from('pokemon_dex_catalog')
            .select('number, name, types, unlock_metric, unlock_threshold, unlock_hint')
            .order('number'),
          supabase.from('pokemon_dex_progress')
            .select('pokemon_number, unlocked_at')
            .eq('user_id', userId),
          supabase.from('member_profiles')
            .select('data')
            .eq('user_id', userId)
            .single(),
        ])

        if (catalogResult.error) throw catalogResult.error
        if (progressResult.error) throw progressResult.error
        if (profileResult.error) throw profileResult.error
        if (!active) return

        setCatalog(catalogResult.data || [])
        setUnlocked(Object.fromEntries((progressResult.data || []).map(row => [row.pokemon_number, row])))
        setActivity(activitySummary(profileResult.data?.data || {}))
        setAnnouncement(syncData?.unlocked_count > 0
          ? `${syncData.unlocked_count} Pokémon earned. Keep going to add more.`
          : 'Complete workouts and related activities in the app to earn Pokémon.')
        setError('')
      } catch (loadError) {
        if (active) setError(`Your Pokédex could not sync: ${loadError.message || 'Please try again.'}`)
      } finally {
        if (active) setLoading(false)
      }
    }

    loadDex()

    channel = supabase?.channel(`pokemon-dex-${userId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'pokemon_dex_progress',
        filter: `user_id=eq.${userId}`,
      }, payload => {
        if (!active || !payload.new?.pokemon_number) return
        const number = payload.new.pokemon_number
        setUnlocked(current => ({ ...current, [number]: payload.new }))
        setAnnouncement(`Pokémon No. ${String(number).padStart(3, '0')} was added to your Pokédex!`)
      })
      .subscribe()

    return () => {
      active = false
      if (channel) supabase.removeChannel(channel)
    }
  }, [userId, retry])

  const unlockedCount = Object.keys(unlocked).length
  const normalizedSearch = search.trim().toLowerCase()
  const searchNumber = /^\d+$/.test(normalizedSearch) ? Number(normalizedSearch) : null
  const visiblePokemon = catalog.filter(pokemon => {
    const isUnlocked = Boolean(unlocked[pokemon.number])
    const matchesCollection = collectionFilter === 'all' ||
      (collectionFilter === 'earned' ? isUnlocked : !isUnlocked)
    const matchesType = typeFilter === 'all' || (isUnlocked && pokemon.types.includes(typeFilter))
    const matchesSearch = !normalizedSearch ||
      (isUnlocked && pokemon.name.toLowerCase().includes(normalizedSearch)) ||
      pokemon.number === searchNumber
    return matchesCollection && matchesType && matchesSearch
  })
  const selectedPokemon = catalog.find(pokemon => pokemon.number === selectedNumber)
  const selectedUnlocked = selectedPokemon ? Boolean(unlocked[selectedPokemon.number]) : false

  if (loading) {
    return <section className="pokemon-dex"><p role="status">Syncing Pokémon and activity…</p></section>
  }

  if (error) {
    return (
      <section className="pokemon-dex">
        <p role="alert">{error}</p>
        <button className="pokemon-back" type="button" onClick={() => {
          setLoading(true)
          setRetry(value => value + 1)
        }}>Retry sync</button>
      </section>
    )
  }

  if (selectedPokemon) {
    const currentActivity = activityValue(selectedPokemon, activity)
    const progressPercent = Math.min(100, Math.round(currentActivity / selectedPokemon.unlock_threshold * 100))
    return (
      <section className="pokemon-dex">
        <button className="pokemon-back" type="button" onClick={() => setSelectedNumber(null)}>
          ← Back to Pokédex
        </button>
        <article className={`pokemon-detail${selectedUnlocked ? ' is-unlocked' : ' is-locked'}`}>
          <div className="pokemon-detail-art">
            <img
              src={pokemonImage(selectedPokemon.number, selectedPokemon.name)}
              alt={selectedUnlocked ? selectedPokemon.name : 'Undiscovered Pokémon silhouette'}
            />
          </div>
          <div className="pokemon-detail-copy">
            <p className="pokemon-number">NO. {String(selectedPokemon.number).padStart(3, '0')}</p>
            <h2>{selectedUnlocked ? selectedPokemon.name : 'Undiscovered Pokémon'}</h2>
            {selectedUnlocked ? (
              <>
                <PokemonTypes types={selectedPokemon.types} />
                <p className="pokemon-earned-note">Earned and added to your Pokédex.</p>
              </>
            ) : (
              <div className="pokemon-unlock">
                <p><strong>How to earn:</strong> {selectedPokemon.unlock_hint}</p>
                <p className="pokemon-progress-label">
                  Your progress <span>{progressLabel(selectedPokemon, currentActivity)}</span>
                </p>
                <div className="pokemon-progress-track" role="progressbar" aria-label="Progress toward earning this Pokémon" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
                  <div className="pokemon-progress-fill" style={{ width: `${progressPercent}%` }} />
                </div>
              </div>
            )}
          </div>
        </article>
      </section>
    )
  }

  return (
    <section className="pokemon-dex">
      <header className="pokemon-dex-heading">
        <div>
          <p className="pokemon-dex-eyebrow">YOUR TRAINER COLLECTION</p>
          <h1>Pokédex</h1>
          <p>Complete workouts and related activities to earn Pokémon.</p>
        </div>
        <div className="pokemon-count" aria-label={`${unlockedCount} of ${catalog.length} Pokémon earned`}>
          <strong>{unlockedCount} / {catalog.length}</strong>
          <span>earned</span>
        </div>
      </header>

      <div className="pokemon-collection-progress">
        <div className="pokemon-progress-track" role="progressbar" aria-label="Pokédex completion" aria-valuenow={catalog.length ? Math.round(unlockedCount / catalog.length * 100) : 0} aria-valuemin={0} aria-valuemax={100}>
          <div className="pokemon-progress-fill" style={{ width: `${catalog.length ? unlockedCount / catalog.length * 100 : 0}%` }} />
        </div>
        <p>Pokémon are added automatically when you reach an activity goal.</p>
      </div>

      {announcement && <p className="pokemon-announcement" role="status" aria-live="polite">{announcement}</p>}

      <div className="pokemon-filters">
        <label>
          <span>Search earned Pokémon or number</span>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search by name or number"
          />
        </label>
        <label>
          <span>Type</span>
          <select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
            <option value="all">All types</option>
            {[...new Set(catalog.filter(pokemon => unlocked[pokemon.number]).flatMap(pokemon => pokemon.types))].sort().map(type =>
              <option value={type} key={type}>{type}</option>
            )}
          </select>
        </label>
        <label>
          <span>Collection</span>
          <select value={collectionFilter} onChange={event => setCollectionFilter(event.target.value)}>
            <option value="all">All Pokémon</option>
            <option value="earned">Earned</option>
            <option value="locked">Not yet earned</option>
          </select>
        </label>
      </div>

      <p className="pokemon-results" role="status">
        Showing {visiblePokemon.length} of {catalog.length} Pokémon · {unlockedCount} earned
      </p>
      {visiblePokemon.length ? (
        <div className="pokemon-grid">
          {visiblePokemon.map(pokemon => {
            const isUnlocked = Boolean(unlocked[pokemon.number])
            return (
              <button
                className={`pokemon-card${isUnlocked ? ' is-unlocked' : ' is-locked'}`}
                key={pokemon.number}
                type="button"
                onClick={() => setSelectedNumber(pokemon.number)}
                aria-label={isUnlocked
                  ? `View ${pokemon.name}, number ${String(pokemon.number).padStart(3, '0')}`
                  : `View undiscovered Pokémon number ${String(pokemon.number).padStart(3, '0')} and its earning goal`}
              >
                <span className="pokemon-card-number">NO. {String(pokemon.number).padStart(3, '0')}</span>
                <span className="pokemon-card-art">
                  <img
                    src={pokemonImage(pokemon.number, pokemon.name)}
                    alt={isUnlocked ? '' : 'Undiscovered Pokémon silhouette'}
                    loading="lazy"
                  />
                </span>
                <strong>{isUnlocked ? pokemon.name : 'Undiscovered Pokémon'}</strong>
                {isUnlocked ? <PokemonTypes types={pokemon.types} /> : <span className="pokemon-card-hint">{pokemon.unlock_hint}</span>}
                <span className="pokemon-card-action">{isUnlocked ? 'View entry' : 'View earning goal'} →</span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="pokemon-empty">No Pokémon match those filters. Try another search or collection option.</p>
      )}
    </section>
  )
}
