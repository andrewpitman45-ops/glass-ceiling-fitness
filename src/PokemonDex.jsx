import { useState } from 'react'
import './PokemonDex.css'

const POKEMON = [
  { number: 1, name: 'Bulbasaur', types: ['Grass', 'Poison'] },
  { number: 2, name: 'Ivysaur', types: ['Grass', 'Poison'] },
  { number: 3, name: 'Venusaur', types: ['Grass', 'Poison'] },
  { number: 4, name: 'Charmander', types: ['Fire'] },
  { number: 5, name: 'Charmeleon', types: ['Fire'] },
  { number: 6, name: 'Charizard', types: ['Fire', 'Flying'] },
  { number: 7, name: 'Squirtle', types: ['Water'] },
  { number: 8, name: 'Wartortle', types: ['Water'] },
  { number: 9, name: 'Blastoise', types: ['Water'] },
  { number: 10, name: 'Caterpie', types: ['Bug'] },
  { number: 11, name: 'Metapod', types: ['Bug'] },
  { number: 12, name: 'Butterfree', types: ['Bug', 'Flying'] },
  { number: 13, name: 'Weedle', types: ['Bug', 'Poison'] },
  { number: 14, name: 'Kakuna', types: ['Bug', 'Poison'] },
  { number: 15, name: 'Beedrill', types: ['Bug', 'Poison'] },
  { number: 16, name: 'Pidgey', types: ['Normal', 'Flying'] },
  { number: 17, name: 'Pidgeotto', types: ['Normal', 'Flying'] },
  { number: 18, name: 'Pidgeot', types: ['Normal', 'Flying'] },
]

const TYPES = [...new Set(POKEMON.flatMap(pokemon => pokemon.types))].sort()

function pokemonImage(pokemon) {
  const number = String(pokemon.number).padStart(3, '0')
  return `/pokemon-dex/${number}-${pokemon.name.toLowerCase()}.png`
}

function PokemonTypes({ types }) {
  return (
    <span className="pokemon-types">
      {types.map(type => <span className={`pokemon-type type-${type.toLowerCase()}`} key={type}>{type}</span>)}
    </span>
  )
}

export default function PokemonDex() {
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [selectedNumber, setSelectedNumber] = useState(null)
  const selectedPokemon = POKEMON.find(pokemon => pokemon.number === selectedNumber)
  const normalizedSearch = search.trim().toLowerCase()
  const searchNumber = /^\d+$/.test(normalizedSearch) ? Number(normalizedSearch) : null
  const visiblePokemon = POKEMON.filter(pokemon =>
    (typeFilter === 'all' || pokemon.types.includes(typeFilter)) &&
    (!normalizedSearch || pokemon.name.toLowerCase().includes(normalizedSearch) ||
      pokemon.number === searchNumber)
  )

  if (selectedPokemon) {
    return (
      <section className="pokemon-dex">
        <button className="pokemon-back" type="button" onClick={() => setSelectedNumber(null)}>
          ← Back to Pokédex
        </button>
        <article className="pokemon-detail">
          <div className="pokemon-detail-art">
            <img src={pokemonImage(selectedPokemon)} alt={selectedPokemon.name} />
          </div>
          <div className="pokemon-detail-copy">
            <p className="pokemon-number">NO. {String(selectedPokemon.number).padStart(3, '0')}</p>
            <h2>{selectedPokemon.name}</h2>
            <PokemonTypes types={selectedPokemon.types} />
          </div>
        </article>
      </section>
    )
  }

  return (
    <section className="pokemon-dex">
      <header className="pokemon-dex-heading">
        <div>
          <p className="pokemon-dex-eyebrow">BRIAN’S TRAINER COLLECTION</p>
          <h1>Pokédex</h1>
          <p>Browse Pokémon by name, number, or type.</p>
        </div>
        <div className="pokemon-count" aria-label={`${POKEMON.length} Pokémon in the Pokédex`}>
          <strong>{POKEMON.length}</strong>
          <span>entries</span>
        </div>
      </header>

      <div className="pokemon-filters">
        <label>
          <span>Search</span>
          <input
            type="search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Name or Pokédex number"
          />
        </label>
        <label>
          <span>Type</span>
          <select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
            <option value="all">All types</option>
            {TYPES.map(type => <option value={type} key={type}>{type}</option>)}
          </select>
        </label>
      </div>

      <p className="pokemon-results" role="status">
        Showing {visiblePokemon.length} of {POKEMON.length} entries
      </p>
      {visiblePokemon.length ? (
        <div className="pokemon-grid">
          {visiblePokemon.map(pokemon => (
            <button
              className="pokemon-card"
              key={pokemon.number}
              type="button"
              onClick={() => setSelectedNumber(pokemon.number)}
              aria-label={`View ${pokemon.name}, number ${String(pokemon.number).padStart(3, '0')}`}
            >
              <span className="pokemon-card-number">NO. {String(pokemon.number).padStart(3, '0')}</span>
              <span className="pokemon-card-art">
                <img src={pokemonImage(pokemon)} alt="" loading="lazy" />
              </span>
              <strong>{pokemon.name}</strong>
              <PokemonTypes types={pokemon.types} />
              <span className="pokemon-card-action">View entry →</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="pokemon-empty">No Pokémon match your search. Try another name, number, or type.</p>
      )}
    </section>
  )
}
