const QUOTES = [
  ['What I cannot create, I do not understand.', 'Richard Feynman'],
  ['A journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['The best way out is always through.', 'Robert Frost'],
  ['No great thing is created suddenly.', 'Epictetus'],
  ['Fall seven times, stand up eight.', 'Japanese proverb'],
  ['If I have seen further, it is by standing on the shoulders of giants.', 'Isaac Newton'],
  ['Dripping water hollows out stone.', 'Ovid'],
  ['Well begun is half done.', 'Greek proverb'],
  ['What stands in the way becomes the way.', 'Marcus Aurelius'],
  ['Little by little, a little becomes a lot.', 'Tanzanian proverb'],
  ['Nothing in life is to be feared, it is only to be understood.', 'Marie Curie'],
  ['Begin at once to live.', 'Seneca'],
  ['Fortune favors the bold.', 'Latin proverb'],
] as const

/** A new quote every day, the same one all day. */
export function quoteOf(date: Date) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5)
  return QUOTES[day % QUOTES.length]!
}
