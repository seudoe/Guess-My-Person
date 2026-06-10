import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DB_PATH = path.join(__dirname, 'db.json')

/**
 * Returns all entries from db.json that have a non-null image.
 * @returns {{ name: string, country: string, gender: string, born: number, knownFor: string, image: string }[]}
 */
export function getNotNulled() {
  try {
    const raw  = fs.readFileSync(DB_PATH, 'utf-8')
    const data = JSON.parse(raw)
    return data.filter(d => d.image != null)
  } catch (err) {
    console.error('[db] Failed to read db.json:', err)
    return []
  }
}

/**
 * Pick `n` random unique entries from the non-null pool.
 * Throws if the pool is smaller than n.
 * @param {number} n
 */
export function pickRandom(n) {
  const pool = getNotNulled()
  if (pool.length < n) {
    throw new Error(`Not enough entries with images: need ${n}, have ${pool.length}`)
  }
  // Fisher-Yates shuffle on a copy, then slice
  const arr = [...pool]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr.slice(0, n)
}
