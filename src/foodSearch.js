export function normalizeSearch(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

export function searchFoods(products, query, limit = 12) {
  const term = normalizeSearch(query)
  if (!term) return []
  const singular = word => word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word
  const words = term.split(' ').map(singular)
  return products.map(product => {
    const name = normalizeSearch(product.product_name)
    const text = `${name} ${normalizeSearch(product.brands || '')}`.split(' ').map(singular).join(' ')
    if (!words.every(word => text.includes(word))) return null
    const tokens = name.split(' ').map(singular)
    const mainFood = normalizeSearch(product.product_name.split(',')[0]).split(' ').map(singular).join(' ')
    const primaryMatch = mainFood === words.join(' ') || (words.join(' ') === 'steak' && mainFood === 'beef steak')
    const score = (primaryMatch ? 40 : 0) + (name === term ? 100 : 0) + (name.startsWith(term) ? 20 : 0)
      + words.filter(word => tokens.includes(word)).length * 5
      + (product.dataType === 'foundation_food' ? 4 : 0)
      + (product.dataType === 'survey_fndds_food' ? 3 : 0)
    return { product, score }
  }).filter(Boolean).sort((a, b) => b.score - a.score
    || a.product.product_name.length - b.product.product_name.length
    || a.product.product_name.localeCompare(b.product.product_name)).slice(0, limit).map(item => item.product)
}

export function hasNutritionData(product) {
  const nutrients = product.nutriments || {}
  const isNonnegativeNumber = value => value !== null && value !== undefined
    && !(typeof value === 'string' && value.trim() === '')
    && Number.isFinite(Number(value)) && Number(value) >= 0
  const energyKcal = nutrients['energy-kcal_100g']
  const energyKj = nutrients.energy_100g
  const calories = isNonnegativeNumber(energyKcal) ? energyKcal
    : isNonnegativeNumber(energyKj) ? Number(energyKj) / 4.184
      : null
  return [calories, nutrients.proteins_100g, nutrients.carbohydrates_100g, nutrients.fat_100g]
    .every(isNonnegativeNumber)
}

export async function searchPackagedFoods(query, signal, fetcher = fetch) {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '12',
    fields: 'code,product_name,brands,nutriments,serving_quantity,serving_size',
  })
  let lastError

  for (const host of ['https://world.openfoodfacts.org', 'https://world.openfoodfacts.net']) {
    try {
      const response = await fetcher(`${host}/cgi/search.pl?${params}`, { signal })
      if (!response.ok) throw new Error(`Food search failed (${response.status})`)
      const result = await response.json()
      if (!Array.isArray(result.products)) throw new Error('Food search returned an invalid response')
      return result.products.filter(product => product.product_name && hasNutritionData(product))
        .map(product => ({ ...product, source: 'Open Food Facts' }))
    } catch (error) {
      if (signal?.aborted) throw error
      lastError = error
    }
  }

  throw new Error('Packaged food search unavailable on all Open Food Facts services', { cause: lastError })
}

export function decodeUsda(rows) {
  return rows.map(([id, name, calories, protein, carbs, fat, dataType, portions = []]) => ({
    code: `usda-${id}`, product_name: name, source: 'USDA FoodData Central', dataType,
    serving_quantity: 100, portions,
    nutriments: { 'energy-kcal_100g': calories, proteins_100g: protein, carbohydrates_100g: carbs, fat_100g: fat },
  }))
}

let catalogPromise
export function loadUsdaFoods() {
  if (!catalogPromise) {
    catalogPromise = fetch(`${import.meta.env.BASE_URL}data/usda-foods.json`)
      .then(response => {
        if (!response.ok) throw new Error('USDA catalog unavailable')
        return response.json()
      }).then(decodeUsda).catch(error => { catalogPromise = undefined; throw error })
  }
  return catalogPromise
}

export function servingOptions(product) {
  const portions = product.portions?.filter(portion => portion.label && Number.isFinite(Number(portion.grams)) && Number(portion.grams) > 0)
  if (portions?.length) return portions
  const quantity = Number.parseFloat(product.serving_quantity)
  const grams = Number.isFinite(quantity) && quantity > 0 ? quantity : 100
  const local = /^(dunkin|starbucks|creamer)-/.test(product.code || '')
  return [{ label: product.serving_size || (local ? '1 item / portion as named' : `${grams} g portion`), grams }]
}
