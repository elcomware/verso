// Only the inputs to the diagram travel with the project. Text remains
// editable in the ordinary layer stack and the clock comes from the scene.
export type Lesson = {
  topic: 'fractions' | 'pendulum' | 'market' | 'tissue'
  step: 'ask' | 'show' | 'check'
  value: number
  total: number
}

const fields = ['topic', 'step', 'value', 'total'] as const
export function validLesson(input: unknown): input is Lesson {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false
  if (Object.keys(input).length !== fields.length || !fields.every(k => Object.hasOwn(input, k))) return false
  const {topic, step, value, total} = input as Lesson
  if (step !== 'ask' && step !== 'show' && step !== 'check') return false
  if (!Number.isInteger(value) || !Number.isInteger(total)) return false
  switch (topic) {
    case 'fractions': return total >= 2 && total <= 10 && value >= 1 && value <= total
    case 'pendulum': return total === 0 && value >= 20 && value <= 180
    case 'market': return total === 10 && value >= 1 && value <= 9
    case 'tissue': return total === 0 && value >= 3 && value <= 8
    default: return false
  }
}
